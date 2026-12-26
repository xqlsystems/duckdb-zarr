"""Exercise coordinate bounds through the real DuckDB extension and Zarr writers."""

import anndata as ad
import duckdb
import numpy as np
import pytest
import xarray as xr


@pytest.mark.parametrize("zarr_format", [2, 3], ids=["zarr-v2", "zarr-v3"])
@pytest.mark.parametrize("threads", [1, 4])
def test_bounds_on_nested_table_with_ragged_mismatched_chunks(
    tmp_path, extension_path, zarr_format, threads,
):
    # The first plan chunk and selected result both exceed one DuckDB vector.
    x = np.arange(87, dtype=np.int64)
    y = np.arange(93, dtype=np.int64)[::-1]
    a = x[:, None] * 1000 + y[None, :]
    b = a + 100_000
    store = tmp_path / "nested.zarr"
    xr.Dataset(coords={"x": x, "y": y}).to_zarr(
        store, zarr_format=zarr_format, consolidated=False,
    )
    xr.Dataset(
        {"a": (("x", "y"), a), "b": (("x", "y"), b)},
    ).to_zarr(
        store, group="simulation/fine", mode="a", zarr_format=zarr_format,
        consolidated=False,
        encoding={"a": {"chunks": (55, 59)}, "b": {"chunks": (17, 23)}},
    )
    bounds = [["x", "10", "75"], ["y", "20", "80"]]
    expected = [
        (int(i), int(j), int(a[i, k]), int(b[i, k]))
        for i in range(len(x)) if 10 <= x[i] <= 75
        for k, j in enumerate(y) if 20 <= j <= 80
    ]
    expected.sort()
    with duckdb.connect(config={"allow_unsigned_extensions": True}) as con:
        con.load_extension(str(extension_path))
        con.execute(f"SET threads = {threads}")
        query = (
            "FROM read_zarr(?, group_path := 'simulation/fine', "
            "table_name := 'x_y', bounds := ?)"
        )
        assert con.execute(
            "SELECT x, y, a, b " + query + " ORDER BY x, y", [str(store), bounds],
        ).fetchall() == expected
        assert con.execute(
            "SELECT count(*) " + query, [str(store), bounds],
        ).fetchone() == (len(expected),)
        assert con.execute(
            "SELECT b " + query + " ORDER BY x, y", [str(store), bounds],
        ).fetchall() == [(row[3],) for row in expected]
        assert con.execute(
            "SELECT count(*) " + query, [str(store), [["x", "200", None]]],
        ).fetchone() == (0,)


@pytest.mark.parametrize("threads", [1, 4])
@pytest.mark.parametrize(
    "bounds",
    [
        [["t", "1", "1"], ["y", "5", "30"], ["x", "10", "20"]],
        [["y", "33", "36"]],
        [["t", "2", None], ["x", None, "0"]],
        [["x", "31", "32"]],
    ],
    ids=["box", "one-axis", "open-ended", "across-shards"],
)
def test_bounds_inside_a_shard(tmp_path, extension_path, threads, bounds):
    # A shard is one plan chunk with many inner chunks. Bounds that keep part of
    # it read that part only, and the rows must match a read of the whole shard.
    t = np.arange(3, dtype=np.int64)
    y = np.arange(40, dtype=np.int64)[::-1]
    x = np.arange(48, dtype=np.int64)
    v = (
        t[:, None, None] * 10_000 + y[None, :, None] * 100 + x[None, None, :]
    ).astype(np.uint16)
    store = tmp_path / "sharded.zarr"
    xr.Dataset(
        {"v": (("t", "y", "x"), v)}, coords={"t": t, "y": y, "x": x},
    ).to_zarr(
        store, zarr_format=3, consolidated=False,
        encoding={"v": {"chunks": (1, 8, 8), "shards": (1, 32, 32)}},
    )
    kept = {"t": t, "y": y, "x": x}
    for dim, lo, hi in bounds:
        c = kept[dim]
        kept[dim] = c[(c >= int(lo or c.min())) & (c <= int(hi or c.max()))]
    expected = sorted(
        (int(i), int(j), int(k), int(i * 10_000 + j * 100 + k))
        for i in kept["t"] for j in kept["y"] for k in kept["x"]
    )
    with duckdb.connect(config={"allow_unsigned_extensions": True}) as con:
        con.load_extension(str(extension_path))
        con.execute(f"SET threads = {threads}")
        assert con.execute(
            "SELECT t, y, x, v FROM read_zarr(?, bounds := ?) ORDER BY t, y, x",
            [str(store), bounds],
        ).fetchall() == expected


@pytest.mark.parametrize("zarr_format", [2, 3], ids=["zarr-v2", "zarr-v3"])
def test_numeric_bounds_reject_string_coordinates(tmp_path, extension_path, zarr_format):
    store = tmp_path / "strings.zarr"
    xr.Dataset(
        {"signal": ("sample", [1, 2, 3])},
        coords={"sample": np.array(["a", "b", "c"], dtype=object)},
    ).to_zarr(store, zarr_format=zarr_format, consolidated=False)
    with duckdb.connect(config={"allow_unsigned_extensions": True}) as con:
        con.load_extension(str(extension_path))
        assert con.execute(
            "SELECT sample, signal FROM read_zarr(?) ORDER BY sample", [str(store)],
        ).fetchall() == [("a", 1), ("b", 2), ("c", 3)]
        with pytest.raises(duckdb.Error, match="numeric|not supported"):
            con.execute(
                "SELECT * FROM read_zarr(?, bounds := [['sample', '0', '99']])",
                [str(store)],
            ).fetchall()


@pytest.mark.parametrize("dtype", ["int64", "uint64"])
@pytest.mark.parametrize("large", ["coordinate", "endpoint"])
def test_bounds_reject_lossy_integer_comparisons(tmp_path, extension_path, dtype, large):
    # f64 rounds 2**53 + 1 down to 2**53, which can include the wrong row.
    edge = 2**53
    coordinates = [edge + 1] if large == "coordinate" else [0]
    store = tmp_path / "integers.zarr"
    xr.Dataset(
        {"signal": ("sample", [7])},
        coords={"sample": np.array(coordinates, dtype=dtype)},
    ).to_zarr(store, zarr_format=3, consolidated=False)
    bounds = [["sample", str(edge), str(edge)]] if large == "coordinate" else [
        ["sample", str(edge + 1), str(edge + 1)]
    ]
    with duckdb.connect(config={"allow_unsigned_extensions": True}) as con:
        con.load_extension(str(extension_path))
        assert con.execute(
            "SELECT sample FROM read_zarr(?)", [str(store)],
        ).fetchall() == [(coordinates[0],)]
        with pytest.raises(duckdb.Error, match="exact|precision"):
            con.execute(
                "SELECT * FROM read_zarr(?, bounds := ?)", [str(store), bounds],
            ).fetchall()


@pytest.mark.parametrize("bound_kind", ["endpoint", "coordinate"])
def test_timestamp_bounds_reject_microsecond_rounding(tmp_path, extension_path, bound_kind):
    edge = 2**53
    store = tmp_path / "time.zarr"
    xr.Dataset(
        {"signal": ("time", [6, 7, 8])},
        coords={"time": (
            "time", np.array([edge - 1, edge, edge + 1], dtype="int64"),
            {"units": "microseconds since 1970-01-01 00:00:00",
             "calendar": "proleptic_gregorian"},
        )},
    ).to_zarr(store, zarr_format=3, consolidated=False)
    stamp = "2255-06-05 23:47:34.740992"
    bounds = [["time", stamp, stamp]] if bound_kind == "endpoint" else [
        ["time", "2255-06-05 23:47:34.740991", None]
    ]
    with duckdb.connect(config={"allow_unsigned_extensions": True}) as con:
        con.load_extension(str(extension_path))
        assert con.execute(
            "SELECT signal FROM read_zarr(?) WHERE time = ?::TIMESTAMP",
            [str(store), stamp],
        ).fetchall() == [(7,)]
        with pytest.raises(duckdb.Error, match="precision"):
            con.execute(
                "SELECT signal FROM read_zarr(?, bounds := ?)", [str(store), bounds],
            ).fetchall()


@pytest.mark.parametrize("storage", ["dense", "sparse"])
def test_numeric_bounds_reject_anndata_names(tmp_path, extension_path, storage):
    # AnnData row names are labels, not numeric positions or sortable numeric axes.
    import scipy.sparse as sp

    values = np.array([[0, 2], [3, 0]], dtype=np.float32)
    adata = ad.AnnData(sp.csr_matrix(values) if storage == "sparse" else values)
    adata.obs_names = ["cell_a", "cell_b"]
    adata.var_names = ["gene_a", "gene_b"]
    store = tmp_path / "anndata.zarr"
    adata.write_zarr(store)
    with duckdb.connect(config={"allow_unsigned_extensions": True}) as con:
        con.load_extension(str(extension_path))
        with pytest.raises(duckdb.Error, match="numeric|not supported"):
            con.execute(
                "SELECT * FROM read_zarr(?, table_name := 'obs_var', "
                "bounds := [['obs', '0', '99']])", [str(store)],
            ).fetchall()


@pytest.mark.parametrize("ragged", [False, True])
@pytest.mark.parametrize("threads", [1, 4])
def test_dense_value_fast_path_and_bounds_fallback(tmp_path, extension_path, ragged, threads):
    """Check exact value indexing through vector boundaries and clipped chunks."""
    import zarr

    shape = (3, 67, 69) if ragged else (4, 64, 64)
    dims = ("t", "y", "x")
    axes = (
        np.arange(shape[0], dtype=np.int32),
        np.arange(shape[1] - 1, -1, -1, dtype=np.int32),
        np.arange(shape[2], dtype=np.int32),
    )
    value = (np.arange(np.prod(shape)).reshape(shape) % 73).astype(np.int16)
    aux = value.astype(np.float32) * np.float32(0.125)
    store = tmp_path / "dense_scan.zarr"
    group = zarr.open_group(store, mode="w", zarr_format=3)
    for dim, axis in zip(dims, axes):
        group.create_array(dim, data=axis, chunks=axis.shape,
                           dimension_names=(dim,), compressors=None)
    for name, data in (("value", value), ("aux", aux)):
        group.create_array(name, data=data, chunks=(2, 32, 64),
                           dimension_names=dims, compressors=None)
    zarr.consolidate_metadata(store)
    expected = [
        (int(t), int(y), int(x), int(value[i, j, k]), float(aux[i, j, k]))
        for i, t in enumerate(axes[0])
        for j, y in enumerate(axes[1])
        for k, x in enumerate(axes[2])
    ]
    source = "read_zarr(?, dims := ['t','y','x'])"
    with duckdb.connect(config={"allow_unsigned_extensions": True}) as con:
        con.load_extension(str(extension_path))
        con.execute(f"SET threads = {threads}")
        result = con.execute(
            f"SELECT t,y,x,value,aux FROM {source} ORDER BY t,y DESC,x", [str(store)]
        )
        assert [str(col[1]) for col in result.description] == [
            "INTEGER", "INTEGER", "INTEGER", "SMALLINT", "FLOAT"
        ]
        assert result.fetchall() == expected
        assert con.execute(
            f"SELECT SUM(value), SUM(aux), COUNT(*) FROM {source}", [str(store)]
        ).fetchone() == (int(value.sum()), float(aux.sum(dtype=np.float64)), value.size)
        bounds = [["t", "1", "2"], ["y", "7", "40"], ["x", "9", "65"]]
        kept = [row for row in expected
                if 1 <= row[0] <= 2 and 7 <= row[1] <= 40 and 9 <= row[2] <= 65]
        assert con.execute(
            "SELECT t,y,x,value,aux FROM read_zarr(?, dims := ['t','y','x'], "
            "bounds := ?) ORDER BY t,y DESC,x", [str(store), bounds]
        ).fetchall() == kept
