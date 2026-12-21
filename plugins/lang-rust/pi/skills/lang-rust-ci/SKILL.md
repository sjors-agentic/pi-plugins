---
name: lang-rust-ci
description: Use when authoring Rust GitHub Actions CI (rust-cache keys, linker placement, prebuilt cargo tools, sccache or mold).
---

# Rust CI Defaults (GitHub Actions)

Workflow structure (the single required `ci-gate` job, path filters, matrices, concurrency, SHA-pinned actions, attestation) is `ci-github-actions`. The check steps and their order are `lang-rust-quality`. This skill is what is specific to Rust.

## Caching and speed

- Cache with `Swatinem/rust-cache@v2`: per-OS `shared-key`, `cache-on-failure`. Set `CARGO_INCREMENTAL: 0`.
- Build dev and test with no debug info in CI: set `CARGO_PROFILE_DEV_DEBUG=0` and `CARGO_PROFILE_TEST_DEBUG=0` in the workflow `env:`. Binaries are smaller and links faster than with line tables. A panic message still names its file and line, because that comes from the panic location; only backtrace frames lose them. A job that needs a symbolised backtrace (crash triage) overrides both with `line-tables-only` (Cargo 1.71 or newer; on an older pinned Cargo use `1`). The gh-runner-pool runners already default both to `0`; set them in the workflow anyway, so hosted runners match. The workspace `[profile.dev] debug = "line-tables-only"` (`lang-rust-packaging`) stays the local default, and the env vars override it in CI.
- Use the toolchain declared by `rust-toolchain.toml` or the package `rust-version`. Set `linker = "rust-lld.exe"` for Windows in `.cargo/config.toml`.
- Never select a linker through `RUSTFLAGS` (workflow or job `env:`): rust-cache hashes it into the cache key, so every job inheriting it misses the cache. Use per-target tables in `.cargo/config.toml`, for example `[target.x86_64-unknown-linux-gnu] rustflags = ["-C", "link-arg=-fuse-ld=mold"]`.
- Never `cargo install` in a workflow `run:` step: it compiles from source on every run, outside rust-cache. Use `taiki-e/install-action` for common tools (`cargo-nextest`, `cargo-llvm-cov`, `cargo-deny`, `cargo-shear`, `cargo-machete`, `cargo-audit`, `cargo-mutants`) and `cargo binstall` for the rest. Locally, try `cargo binstall <tool>` first, then `cargo install --locked <tool>`.
- Add `mold` (Linux) or `sccache` only when measurements show compile/link still dominates. With `sccache`, use an S3/GCS backend: the GitHub Actions cache backend fights `rust-cache` for the 10 GB limit.

## Steps

- Build and test with `--locked`, so a stale `Cargo.lock` fails instead of being rewritten on the runner.
- With nextest, run `cargo test --doc` as its own step; nextest skips doc tests.
- sqlx offline builds: `cargo sqlx prepare --check` (see `lang-rust-persistence`).
- `fail-fast: false` on the OS matrix, so a Windows-only failure stays visible.
- Mutation on pull requests is report-only, with no gate: check out with `fetch-depth: 0`, then `git diff -U0 origin/$BASE...HEAD > git.diff` and `cargo mutants --in-place --no-shuffle -vV --in-diff git.diff`, plus `cargo mutants --file <source>` for the source that changed or deleted tests covered (`lang-rust-testing`'s `references/practice.md`). The full run, sharded with `--shard k/n` in a matrix using identical arguments, runs in the release-candidate gate only, never nightly. Upload `mutants.out` with `if: always()`.
- Miri or `cargo +nightly careful test` on a schedule for crates with unsafe code.
- `cargo semver-checks` (`obi1kenobi/cargo-semver-checks-action@v2`) for published libraries.
- Docs: `RUSTDOCFLAGS="-D warnings" cargo doc --no-deps --all-features`.
- A tool the project lacks is detected, recommended and installed only after the user agrees; tool choices are in `lang-rust-libraries`.
