window.BENCHMARK_DATA = {
  "lastUpdate": 1798129021442,
  "repoUrl": "https://github.com/xqlsystems/duckdb-zarr",
  "entries": {
    "duckdb-zarr native release": [
      {
        "commit": {
          "author": {
            "email": "dave.bunten@cuanschutz.edu",
            "name": "Dave Bunten",
            "username": "d33bs"
          },
          "committer": {
            "email": "noreply@github.com",
            "name": "GitHub",
            "username": "web-flow"
          },
          "distinct": true,
          "id": "425160886bb513094e3e37b91de5a1cf9b4104ca",
          "message": "Add an initial native benchmark and CI history (#80)\n\nAdd an opt-in native benchmark that checks its results against NumPy. Save raw CI reports and record benchmark history on trusted main runs.",
          "timestamp": "2026-12-06T13:21:37-06:00",
          "tree_id": "e28987e345a673365bb04c50884fe9f2d55e5375",
          "url": "https://github.com/xqlsystems/duckdb-zarr/commit/425160886bb513094e3e37b91de5a1cf9b4104ca"
        },
        "date": 1796585118450,
        "tool": "pytest",
        "benches": [
          {
            "name": "test/test_benchmarks.py::test_groupby_mean_over_time",
            "value": 32.13360814938005,
            "unit": "iter/sec",
            "range": "stddev: 0.000847708731112546",
            "extra": "mean: 31.120065799996155 msec\nrounds: 10"
          }
        ]
      },
      {
        "commit": {
          "author": {
            "email": "92426950+DonvanGrobler@users.noreply.github.com",
            "name": "Donvan Grobler",
            "username": "DonvanGrobler"
          },
          "committer": {
            "email": "noreply@github.com",
            "name": "GitHub",
            "username": "web-flow"
          },
          "distinct": true,
          "id": "f1436aaa443d2c09d3353aead7a8f38d0b078be8",
          "message": "Speed up aligned fixed-width dense Zarr scans (#85)\n\n<p style=\"margin: 0.0px 0.0px 14.9px 0.0px; font: 24.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family:\n'TimesNewRomanPS-BoldMT'; font-weight: bold; font-style: normal;\nfont-size: 24.00px; font-kerning: none\">What</span></p>\n<p style=\"margin: 0.0px 0.0px 12.0px 0.0px; font: 20.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family: 'Times\nNew Roman'; font-weight: normal; font-style: normal; font-size: 20.00px;\nfont-kerning: none\">For projected dense value columns with no index\nmasks, a complete logical chunk and a padded fixed-width reader buffer,\nthe logical flat row is already the physical element index.</span></p>\n<p style=\"margin: 0.0px 0.0px 12.0px 0.0px; font: 20.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family: 'Times\nNew Roman'; font-weight: normal; font-style: normal; font-size: 20.00px;\nfont-kerning: none\">This change uses that index directly when writing\nthe output vector, avoiding unnecessary multidimensional index\ncalculations. The existing typed writer is retained.</span></p>\n<p style=\"margin: 0.0px 0.0px 12.0px 0.0px; font: 20.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family: 'Times\nNew Roman'; font-weight: normal; font-style: normal; font-size: 20.00px;\nfont-kerning: none\">Coordinate columns, bounded scans, clipped chunks,\nmisaligned subsets, sparse scans and masked buffers retain their\nexisting paths.</span></p>\n<p style=\"margin: 0.0px 0.0px 14.9px 0.0px; font: 24.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family:\n'TimesNewRomanPS-BoldMT'; font-weight: bold; font-style: normal;\nfont-size: 24.00px; font-kerning: none\">Performance</span></p>\n<p style=\"margin: 0.0px 0.0px 12.0px 0.0px; font: 20.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family: 'Times\nNew Roman'; font-weight: normal; font-style: normal; font-size: 20.00px;\nfont-kerning: none\">Matched release builds on stock DuckDB 2.0.1, using\nthe default v1 registration. Median of nine matched pairs, one\nthread.</span></p>\n\nWorkload | Upstream | Optimised | Speedup\n-- | -- | -- | --\nUncompressed SUM | 221.69 ms | 59.80 ms | 3.71×\nUncompressed AVG | 235.59 ms | 64.13 ms | 3.67×\nZstd SUM | 253.95 ms | 66.32 ms | 3.83×\nZstd AVG | 253.69 ms | 75.31 ms | 3.37×\n\n\n<p style=\"margin: 0.0px 0.0px 12.0px 0.0px; font: 20.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family: 'Times\nNew Roman'; font-weight: normal; font-style: normal; font-size: 20.00px;\nfont-kerning: none\">Across one- and two-thread experiments, the tested\nSUM/AVG workloads took 65–74% less time.</span></p>\n<p style=\"margin: 0.0px 0.0px 12.0px 0.0px; font: 20.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family: 'Times\nNew Roman'; font-weight: normal; font-style: normal; font-size: 20.00px;\nfont-kerning: none\">COUNT, coordinate-only, mixed-projection and\nexplicit-bounds workloads were also tested. Two initial slowdown flags\ndid not repeat at the 10% screening threshold in targeted\nrechecks.</span></p>\n<p style=\"margin: 0.0px 0.0px 14.9px 0.0px; font: 24.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family:\n'TimesNewRomanPS-BoldMT'; font-weight: bold; font-style: normal;\nfont-size: 24.00px; font-kerning: none\">Validation</span></p>\n<ul style=\"list-style-type: disc\">\n<li style=\"margin: 0.0px 0.0px 0.0px 0.0px; font: 20.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family: 'Times\nNew Roman'; font-weight: normal; font-style: normal; font-size: 20.00px;\nfont-kerning: none\">504/504 exact scored executions and 52/52 exact\nregression rechecks.</span></li>\n<li style=\"margin: 0.0px 0.0px 0.0px 0.0px; font: 20.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family: 'Times\nNew Roman'; font-weight: normal; font-style: normal; font-size: 20.00px;\nfont-kerning: none\">Identical physical HTTP retrieval fingerprints\nacross all 30 comparisons.</span></li>\n<li style=\"margin: 0.0px 0.0px 0.0px 0.0px; font: 20.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family: 'Times\nNew Roman'; font-weight: normal; font-style: normal; font-size: 20.00px;\nfont-kerning: none\">Focused regression covering aligned and ragged\nchunks, multiple value columns, vector boundaries and explicit\nbounds.</span></li>\n<li style=\"margin: 0.0px 0.0px 0.0px 0.0px; font: 20.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family: 'Times\nNew Roman'; font-weight: normal; font-style: normal; font-size: 20.00px;\nfont-kerning: none\">Separate instrumentation confirming fast-path and\nfallback execution.</span></li>\n<li style=\"margin: 0.0px 0.0px 0.0px 0.0px; font: 20.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family: 'Times\nNew Roman'; font-weight: normal; font-style: normal; font-size: 20.00px;\nfont-kerning: none\">192 Python tests passed, with existing expected\nfailures and unavailable remote-store skips.</span></li>\n<li style=\"margin: 0.0px 0.0px 0.0px 0.0px; font: 20.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family: 'Times\nNew Roman'; font-weight: normal; font-style: normal; font-size: 20.00px;\nfont-kerning: none\">58 Rust workspace tests and all 13 SQL logic test\nfiles passed.</span></li>\n<li style=\"margin: 0.0px 0.0px 0.0px 0.0px; font: 20.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family: 'Times\nNew Roman'; font-weight: normal; font-style: normal; font-size: 20.00px;\nfont-kerning: none\">DuckDB 1.5.6 compatibility retained.</span></li>\n<li style=\"margin: 0.0px 0.0px 0.0px 0.0px; font: 20.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family: 'Times\nNew Roman'; font-weight: normal; font-style: normal; font-size: 20.00px;\nfont-kerning: none\">Rustfmt, Clippy, pre-commit and release readiness\nchecks passed.</span></li>\n</ul>\n<p style=\"margin: 0.0px 0.0px 14.9px 0.0px; font: 24.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family:\n'TimesNewRomanPS-BoldMT'; font-weight: bold; font-style: normal;\nfont-size: 24.00px; font-kerning: none\">Relationship to #83</span></p>\n<p style=\"margin: 0.0px 0.0px 12.0px 0.0px; font: 20.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family: 'Times\nNew Roman'; font-weight: normal; font-style: normal; font-size: 20.00px;\nfont-kerning: none\">PR #83 optimises which bytes a bounded scan\nretrieves; this change optimises the indexing of values already\nretrieved.</span></p>\n<p style=\"margin: 0.0px 0.0px 12.0px 0.0px; font: 20.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family: 'Times\nNew Roman'; font-weight: normal; font-style: normal; font-size: 20.00px;\nfont-kerning: none\">The patch series applies cleanly to the tested #83\nrevision, although the combined implementation has not been\nbenchmarked.</span></p>\n<p style=\"margin: 0.0px 0.0px 12.0px 0.0px; font: 20.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family: 'Times\nNew Roman'; font-weight: normal; font-style: normal; font-size: 20.00px;\nfont-kerning: none\">This contribution is independent of #84, the C v2\nmigration and the ongoing predicate pushdown investigation.</span></p>\n<p style=\"margin: 0.0px 0.0px 12.0px 0.0px; font: 20.0px 'Times New\nRoman'; -webkit-text-stroke: #000000\"><span style=\"font-family: 'Times\nNew Roman'; font-weight: normal; font-style: normal; font-size: 20.00px;\nfont-kerning: none\"></span></p>\n<br class=\"Apple-interchange-newline\">\n\n<!-- This is an auto-generated comment: release notes by coderabbit.ai\n-->\n<!-- coderabbit-ai-generated:v1 -->\n\n## Summary by CodeRabbit\n\n* **Performance**\n* Improved reading performance for certain dense, fixed-width arrays\nwithout masks when their logical and stored chunk shapes match.\n* Added coverage for full-scan averages over data variables that do not\ninclude coordinate columns.\n\n* **Bug Fixes**\n* Preserved correct coordinate and value results for bounded selections\nacross regular and ragged array shapes, including when using different\nthread counts.\n<!-- end of auto-generated comment: release notes by coderabbit.ai -->\n\n---------\n\nCo-authored-by: d33bs <ekgto445@gmail.com>",
          "timestamp": "2026-12-24T09:11:18-07:00",
          "tree_id": "bdb23c314843faf566fc0af8d0982ee5aa90aa3a",
          "url": "https://github.com/xqlsystems/duckdb-zarr/commit/f1436aaa443d2c09d3353aead7a8f38d0b078be8"
        },
        "date": 1798129020749,
        "tool": "pytest",
        "benches": [
          {
            "name": "test/test_benchmarks.py::test_groupby_mean_over_time",
            "value": 21.32757877720956,
            "unit": "iter/sec",
            "range": "stddev: 0.0011534038250990142",
            "extra": "mean: 46.88764770000944 msec\nrounds: 10"
          },
          {
            "name": "test/test_benchmarks.py::test_mean_of_data_variable",
            "value": 91.74339786296751,
            "unit": "iter/sec",
            "range": "stddev: 0.0009371349376962283",
            "extra": "mean: 10.899966900001345 msec\nrounds: 10"
          }
        ]
      }
    ]
  }
}