---
name: lang-rust-quality
description: Use to run Rust format, lint, and test checks with the project toolchain.
---

# Rust Quality

Run the checks through the shell tool from the crate or workspace root (the directory with `Cargo.toml`):

| Step | Command |
| --- | --- |
| Format check | `cargo fmt --check` |
| Lint | `cargo clippy --all-targets --all-features -- -D warnings` |
| Test | The repository's configured runner (usually `cargo test`); `cargo nextest run` and `cargo test --doc` when the project adopts nextest |
| Docs | `RUSTDOCFLAGS="-D warnings" cargo doc --no-deps --all-features` |
| Dependencies | Configured `cargo deny check` and an unused-dependency check (`cargo shear` or `cargo machete`), preferably through the project's `just` tasks |
| API break (published libraries) | `cargo semver-checks` (the gate; `cargo-public-api` only for a committed API snapshot) |
| Mutation (changed code; report-only) | `cargo mutants --in-place --no-shuffle --in-diff git.diff`, built from `git diff -U0 origin/$BASE...HEAD` |
| Undefined behaviour (unsafe code) | `cargo +nightly miri nextest run` or `cargo +nightly careful test` |
| Format fix | `cargo fmt` |

Run them in that order and stop at the first failure you need to fix. In a workspace, add `--workspace` to clippy and test, or `-p <crate>` to narrow them. Agents may run `cargo test`, and `cargo build` when needed; `cargo check` is enough for quick feedback. Those builds must use `line-tables-only` debug info, never full debug info. The workspace `[profile.dev] debug = "line-tables-only"` covers it (test inherits dev). When the `Cargo.toml` lacks it, or the effective dev or test setting is anything else (an inherited `CARGO_PROFILE_*_DEBUG` variable, a `[profile.test]` table), prefix the command with `CARGO_PROFILE_DEV_DEBUG=line-tables-only CARGO_PROFILE_TEST_DEBUG=line-tables-only` and suggest the profile to the repository owner. Before Cargo 1.71, which lacks `line-tables-only`, use `1` (limited debug info).

After an edit that spans files or changes a signature, run `cargo check --all-targets` (add `--workspace` in a workspace), or the project's own script or `just`/`make` target, once before handing back. Skip it when you ran `cargo test` or `cargo build` after the edit.

- Use `cargo-nextest` only when the repository is configured for it, and always run `cargo test --doc` separately because nextest does not run doc tests. Keep retries off by default.
- Unused dependencies use one tool as the gate, never both: `cargo-shear` by default, `cargo-machete` for a quick local pass (expect false positives), nightly `cargo-udeps` for accuracy. They do not replace rustc `dead_code` warnings. Check supported feature and target combinations before deleting findings. `cargo-shear` does not evaluate `cfg` and can miss macro-generated references.
- Keep the scaffold's deny gate: advisories, licences, bans and sources.
- Run mutation under the default `cargo test` so doctests count; `--test-tool=nextest` skips them. A test-only diff selects no mutants through `--in-diff`: also run `--file <source>` for the source the changed or deleted tests covered.
- Run Miri or `cargo careful` on a schedule for crates with unsafe code. Skip them only under `#![forbid(unsafe_code)]` with no unsafe dependency in scope.
- For cognitive complexity, run Lizard (`lizard -Ecognitive --CogC 15 src`) after checking its scores on a few representative files, or SonarQube Cloud or Server. Do not gate on Clippy `cognitive_complexity`, which is not Sonar-equivalent and skips tests and macros.
- Tool choices per concern are in `lang-rust-libraries`' `references/testing.md` and `references/quality.md`. Detect a missing tool, recommend the install command (`cargo binstall`, `cargo install --locked`, `rustup component add`), ask before installing, and report a declined or missing tool as not run.
- A missing `Cargo.toml` or `cargo` means the check did not run: report it as not run, never as a pass. Do not invent extra linters.
- CI runs the same steps with `--locked`; the workflow settings are in `lang-rust-ci`.

## Lint baseline

- In `[workspace.lints.clippy]` set `pedantic = { level = "warn", priority = -1 }` and add restriction lints deliberately: `unwrap_used`, `expect_used`, `panic`, `clippy::todo`, `unimplemented`, `dbg_macro`, `print_stdout` and `print_stderr` (libraries), `allow_attributes_without_reason`, `undocumented_unsafe_blocks`, `clone_on_ref_ptr`, and `indexing_slicing` and `string_slice` in code that parses untrusted text. Enable `nursery` lints one by one, never as a group. CI runs clippy with `-D warnings`.
- `#[allow]` and `#[expect]` need `reason = "..."`, and only where the lint blocks. Prefer `#[expect]`, which warns when it is no longer needed. Never allow a lint crate-wide to silence new code.
- Exempt tests in `clippy.toml` (`allow-unwrap-in-tests`, `allow-expect-in-tests`, `allow-panic-in-tests`, `allow-indexing-slicing-in-tests`, `allow-dbg-in-tests`, `allow-print-in-tests`), not with attributes.
- A rollout with a large backlog may use crate-level allows marked `TEMPORARY`, each with a `reason` naming a tracked task. New code never grows them and the count only falls.
- `missing_docs_in_private_items` is usually too noisy; use `missing_docs` for published libraries (see `lang-rust-libraries`' `references/quality.md`).

Error, logging and command-line rules: `lang-rust-libraries`' `references/standards.md`. Crate layout rules: `lang-rust-packaging`.

## Results, errors and numeric conversions

- Never discard a `#[must_use]` value or a `Result` with `.ok()`, `let _ =` or an unused binding just to satisfy a lint; handle it or propagate it. Where ignoring is right, write `let _ = ...` with a comment, or `#[expect(..., reason = "...")]`, that names why the failure is harmless. Writes, flushes and filesystem or cache operations are never silently ignored.
- `map_err` keeps the source error: wrap it (`#[source]`, `#[from]`, or a field holding the cause). A variant that carries no cause (`.map_err(|_| Error::Io)`) is a defect.
- Lossless widening uses `From`/`into`. Narrowing uses `try_from` and returns an error. A saturating or truncating `as` cast is acceptable only where saturation or truncation is the specified behaviour, never as a lint workaround.
- Lints: `let_underscore_must_use`, `let_underscore_untyped` and `map_err_ignore` (restriction), `unused_io_amount` (correctness), and `cast_lossless`, `cast_possible_truncation`, `cast_possible_wrap`, `cast_sign_loss`, `cast_precision_loss` (pedantic). Enable the restriction lints deliberately, as in the baseline.
