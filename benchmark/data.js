window.BENCHMARK_DATA = {
  "lastUpdate": 1796585119284,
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
      }
    ]
  }
}