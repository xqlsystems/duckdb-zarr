.PHONY: benchmark check_anndata clean clean_all clippy fmt fmt-check generate_fixtures lint release-check render-community-descriptor test_http test_http_debug test_http_release test_http_real test-rust wasm_toolchain test_duckdb_v1

PROJ_DIR := $(dir $(abspath $(lastword $(MAKEFILE_LIST))))

EXTENSION_NAME=zarr

# DuckDB 1.5.6 froze the v1 C API, including the filesystem functions this
# adapter uses. Keep the v1 entrypoint on DuckDB 2.0 instead of advertising
# C_STRUCT_UNSTABLE, which would select the incompatible v2 entrypoint.
USE_UNSTABLE_C_API=0
DUCKDB_CAPI_VERSION=v1.5.6

# Engine used by CI and Python tests; distinct from the frozen C API version.
TARGET_DUCKDB_VERSION=v2.0.1

# extension-ci-tools reads this before creating configure/venv. Keep Python
# tests on the target engine even though the binary advertises the v1 C API.
# Drift is surfaced daily by .github/workflows/duckdb-version-drift.yml.
export DUCKDB_TEST_VERSION := $(TARGET_DUCKDB_VERSION:v%=%)

all: configure debug

# Include makefiles from DuckDB
include extension-ci-tools/makefiles/c_api_extensions/base.Makefile
include extension-ci-tools/makefiles/c_api_extensions/rust.Makefile

# The shared metadata recipes use TARGET_DUCKDB_VERSION for both ABI modes.
# Scope their version to the C API floor, leaving the engine/test pin above
# unchanged. Prerequisite cargo recipes inherit the same API floor.
build_extension_with_metadata_debug build_extension_with_metadata_release: TARGET_DUCKDB_VERSION=$(DUCKDB_CAPI_VERSION)

# Use stable Rust with the emscripten target for wasm builds. The v2 CI tools
# install it already; local builds may still need the toolchain or target.
# rustup is a no-op when the requested components are present.
ifneq ($(filter wasm_%,$(DUCKDB_PLATFORM)),)
WASM_RUST_TOOLCHAIN := stable
# Defer the toolchain install check to a build prerequisite (not parse time):
# otherwise `make clean` on a wasm platform would fail when rustup or the
# network is unavailable, and cleanup must not need a Rust toolchain.
WASM_RUST_TOOLCHAIN_INSTALL := rustup toolchain install $(WASM_RUST_TOOLCHAIN) --profile minimal --target wasm32-unknown-emscripten
wasm_toolchain:
	@$(WASM_RUST_TOOLCHAIN_INSTALL) 1>&2
export RUSTUP_TOOLCHAIN := $(WASM_RUST_TOOLCHAIN)
# emsdk 3.1.71's emcc turns every entry in the linked wasm's target_features section
# into a `wasm-opt --enable-*` flag, and its binaryen rejects the newer features
# (bulk-memory-opt, call-indirect-overlong) that recent rustc/LLVM objects carry.
# Pin the output feature set at link time (and skip wasm-ld's check that every
# object stays inside it: the extra features are subsets of those listed) instead of bumping emsdk, which must
# match the emscripten version duckdb-wasm itself was built with.
WASM_LD_FEATURES := bulk-memory,exception-handling,multivalue,mutable-globals,nontrapping-fptoint,reference-types,sign-ext

# extension-ci-tools' `wasm_threads` target (duckdb/extension-ci-tools#391) never
# passes -DUSE_WASM_THREADS=1 through to emcc's post-build link, so the side
# module gets non-shared memory and fails to load in duckdb-wasm's threaded
# runtime. emcc reads EMCC_CFLAGS at link time too, so for wasm_threads declare
# shared memory here: the base.Makefile `emcc ... -sSIDE_MODULE=2` link line
# picks it up without forking the toolchain. `atomics` (binaryen's name for the
# threads feature) must join the pinned feature list as well — emscripten asserts
# `--enable-threads` is present in BINARYEN_FEATURES when SHARED_MEMORY is set,
# and that list is derived from the wasm-ld features section pinned above. The
# wasm_mvp/wasm_eh builds are unaffected (they target the non-threaded runtimes).
ifeq ($(DUCKDB_PLATFORM),wasm_threads)
WASM_LD_FEATURES := $(WASM_LD_FEATURES),atomics
export EMCC_CFLAGS := $(EMCC_CFLAGS) -pthread -sSHARED_MEMORY=1
endif
export EMCC_CFLAGS := $(EMCC_CFLAGS) -Xlinker --no-check-features -Xlinker --features=$(WASM_LD_FEATURES)
else
# No toolchain step is needed off wasm; stub the prerequisite so `configure`
# still parses on native platforms.
wasm_toolchain:
endif

# The wasm build goals (`wasm_mvp` etc. from base.Makefile) always run
# `configure` first via their recursive make, so hooking the deferred
# toolchain install there reaches every wasm build without touching
# parse-time evaluation.
configure: venv platform extension_version wasm_toolchain

# DuckDB CI sets CC=gcc/CXX=g++ for windows_amd64_mingw but the Rust default
# target on Windows is x86_64-pc-windows-msvc (MSVC linker).  cc-rs picks up
# the ambient CC=gcc and emits GCC COMDAT sections that link.exe rejects (LNK1143).
# Fix: build for the GNU Windows target instead — same GCC toolchain end-to-end.
# The CI already installs x86_64-pc-windows-gnu via dtolnay/rust-toolchain@stable.
# GNU Make expands recipe variables at execution time, so these post-include
# assignments override the values set in rust.Makefile's else branch.
ifeq ($(DUCKDB_PLATFORM),windows_amd64_mingw)
TARGET := x86_64-pc-windows-gnu
TARGET_INFO := --target $(TARGET)
TARGET_PATH := ./target/$(TARGET)
endif

debug: build_extension_library_debug build_extension_with_metadata_debug
release: build_extension_library_release build_extension_with_metadata_release

test: test_debug
test_debug: generate_fixtures test_extension_debug
test_release: generate_fixtures test_extension_release

# Keep measurements opt-in, on the release binary and the canonical engine pin.
# Configure before the recursive build, including when make runs with -j.
BENCHMARK_OUTPUT ?= benchmark/results/latest.json
benchmark: configure
	$(MAKE) release
	@mkdir -p "$(dir $(BENCHMARK_OUTPUT))"
	DUCKDB_ZARR_BENCHMARK_PROFILE=release uv run --locked --group benchmark \
		--with "duckdb==$(DUCKDB_TEST_VERSION)" python -m pytest test/test_benchmarks.py \
		-m benchmark --benchmark-only --extension build/release/$(EXTENSION_FILENAME) \
		--benchmark-json="$(BENCHMARK_OUTPUT)"

# Run AnnData and DataTree regressions in the normal test targets (including CI).
# Honor the shared runner's skip flag: PyPI DuckDB cannot load every build ABI
# (notably MinGW), and some Linux builds are tested separately inside Docker.
# Use the configured Python environment when uv is unavailable, as for fixtures.
ifneq ($(SKIP_TESTS),1)
test_debug test_release:
	@if command -v uv >/dev/null 2>&1; then \
		uv run --with pytest --with 'duckdb==$(TARGET_DUCKDB_VERSION:v%=%)' \
			pytest test/test_anndata_edge_cases.py test/test_datatree_compatibility.py test/test_unnamed_dimensions.py test/test_bounds_integration.py test/test_duckdb_compatibility.py \
			--extension build/$(patsubst test_%,%,$@)/$(EXTENSION_NAME).duckdb_extension -v; \
	else \
		$(PYTHON_VENV_BIN) -m pip install --quiet pytest 'duckdb==$(TARGET_DUCKDB_VERSION:v%=%)' && \
		$(PYTHON_VENV_BIN) -m pytest test/test_anndata_edge_cases.py test/test_datatree_compatibility.py test/test_unnamed_dimensions.py test/test_bounds_integration.py test/test_duckdb_compatibility.py \
			--extension build/$(patsubst test_%,%,$@)/$(EXTENSION_NAME).duckdb_extension -v; \
	fi
endif

# Test the already-built binary with the oldest supported runtime. Do not rebuild
# here: CI uses the release artifact produced by the DuckDB 2.0 build matrix.
# Override COMPAT_EXTENSION to test a downloaded or release binary.
COMPAT_EXTENSION ?= build/debug/$(EXTENSION_NAME).duckdb_extension
test_duckdb_v1:
	uv run --no-project --with pytest --with 'duckdb==$(DUCKDB_CAPI_VERSION:v%=%)' \
		python -m pytest test/test_duckdb_compatibility.py -k extension_uses_v1 \
		--extension "$(COMPAT_EXTENSION)" -v

# HTTP integration tests. Build the extension first (make debug / make release).
# pytest runs via uv, so no venv setup is needed; duckdb is pinned to the target
# DuckDB version. Both files run together as one suite:
#   test_http_integration.py      — loopback http.server + synthetic fixtures
#                                   (deterministic; v2 .zmetadata + v3 consolidated_metadata)
#   test_http_integration_real.py — reads a real public v2 store over the internet
#                                   (network-marked; skips when the store is unreachable)
# test_http_real runs only the real-data file.
test_http: test_http_debug
test_http_debug: generate_fixtures
	uv run --with pytest --with 'duckdb==$(TARGET_DUCKDB_VERSION:v%=%)' \
		pytest test/test_http_integration.py test/test_http_integration_real.py \
		--extension build/debug/$(EXTENSION_NAME).duckdb_extension -v
test_http_release: generate_fixtures
	uv run --with pytest --with 'duckdb==$(TARGET_DUCKDB_VERSION:v%=%)' \
		pytest test/test_http_integration.py test/test_http_integration_real.py \
		--extension build/release/$(EXTENSION_NAME).duckdb_extension -v
test_http_real:
	uv run --with pytest --with 'duckdb==$(TARGET_DUCKDB_VERSION:v%=%)' \
		pytest test/test_http_integration_real.py \
		--extension build/debug/$(EXTENSION_NAME).duckdb_extension -v

fmt:
	cargo fmt --all

fmt-check:
	cargo fmt --all -- --check

clippy:
	cargo clippy --workspace --lib --all-features -- -D warnings

test-rust:
	cargo test --workspace

lint: fmt-check clippy

release-check:
	python3 scripts/check_release_ready.py

# Optional REF_NEXT= pins the commit built for the upcoming DuckDB version
# (emitted as repo.ref_next). Usage: make render-community-descriptor REF=v0.1.1 [REF_NEXT=<sha>]
render-community-descriptor:
	@test -n "$(REF)" || (echo "Usage: make render-community-descriptor REF=v0.1.1 [REF_NEXT=<commit>]" >&2; exit 1)
	python3 scripts/render_community_descriptor.py --ref "$(REF)" $(if $(REF_NEXT),--ref-next "$(REF_NEXT)",) --out build/community-extensions/extensions/zarr/description.yml
	python3 scripts/check_release_ready.py --description-path build/community-extensions/extensions/zarr/description.yml --strict-community-ref

# Compare the extension's AnnData tables with anndata.read_zarr (design decision 9).
# Build the extension and the fixtures first (make debug generate_fixtures).
check_anndata:
	uv run --with 'duckdb==$(TARGET_DUCKDB_VERSION:v%=%)' scripts/check_anndata_tables.py build/debug/$(EXTENSION_NAME).duckdb_extension

generate_fixtures:
	@if command -v uv >/dev/null 2>&1; then \
		uv run scripts/generate_fixtures.py; \
	elif [ -f "$(PYTHON_VENV_BIN)" ]; then \
		$(PYTHON_VENV_BIN) -m pip install --quiet "xarray" "zarr>=3.0.0" numpy scipy h5netcdf h5py pooch anndata; \
		$(PYTHON_VENV_BIN) scripts/generate_fixtures.py; \
	else \
		echo "Error: neither uv nor configure/venv found. Run 'make configure' or install uv." >&2; \
		exit 1; \
	fi

clean: clean_build clean_rust
clean_all: clean_configure clean
