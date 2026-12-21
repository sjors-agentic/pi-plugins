---
name: lang-rust-testing
description: Use to write or fix Rust tests (unit and integration layout, cargo nextest, doc tests, proptest, insta snapshots, tokio).
---

# Rust Testing

Read [practice.md](references/practice.md) for Rust gotchas and tool choices. Use `quality-testing` for what to test, budgets and review rules. Run the suite as in `lang-rust-quality`.

## Layout

- Unit tests sit in the file they test, in `#[cfg(test)] mod tests { use super::*; … }`.
- Integration tests in `tests/` use only the public API. Each `tests/*.rs` file is a separate crate; past a few files, use one `tests/it/main.rs` with `mod` files so the suite links once. Shared helpers go in `tests/common/mod.rs`, not a top-level `tests/common.rs`, which cargo would run as a test crate.
- Doc tests: use `no_run` for compile-only examples and `compile_fail` or `should_panic` for real API contracts. Do not use `ignore` to hide broken examples; hide setup lines with a leading `# `.
- Test at owned boundaries with handwritten fakes. Use `mockall` only when interaction expectations at a real boundary are the contract.

## Running

```sh
<configured test runner>                          # usually cargo test
cargo nextest run                                 # when the project adopts nextest
cargo test --doc                                  # nextest does not run doc tests
cargo nextest run -p billing refund               # one crate, tests whose name matches
cargo nextest run --no-capture                    # show output; runs tests one at a time
cargo nextest run --no-fail-fast                  # report every failure, not the first
```

CI settings (`fail-fast = false`, JUnit output) go in a `[profile.ci]` section of `.config/nextest.toml`, selected with `--profile ci`. Do not add `retries` to hide a flaky test.

## Tool gotchas

- proptest: use `prop_assert!` / `prop_assert_eq!` inside `proptest!` for shrunk failures.
- Case count: set `ProptestConfig::with_cases(32)` in the `proptest!` block as the PR fallback, and keep each test at 10 ms or less. `PROPTEST_CASES` overrides `with_cases` (proptest 1.12 reapplies the environment), so the nightly job raises the count with `PROPTEST_CASES=2000`.
- New property tests over bytes or parsers use bolero: one `bolero::check!()` harness runs as a bounded test under `cargo test` on PRs and as a libFuzzer target nightly (`cargo bolero test`). Rich structured strategies, and existing proptest suites, stay on proptest; do not migrate a working suite just to switch.
- Convert a legacy cargo-fuzz target to bolero so its seeds replay on PRs. Delete a fuzz target only when a property test has equivalent input coverage (an unbounded generator over the same input space), the same checks (every call the target makes, for example `deserialize`) and corpus replay; otherwise convert it to bolero.
- Commit the `proptest-regressions/` files and the bolero corpus seeds so CI replays them.
- insta: review with `cargo insta review` and commit accepted `.snap` files. Never auto-accept snapshots in CI. `cargo insta test --unreferenced=reject` also fails on stale snapshot files. Redactions need the `redactions` feature. Replace a hand-rolled `UPDATE_GOLDEN` / `BLESS` flag with insta and `cargo insta review`. A test that silently creates a missing golden file is a finding.
- tokio: `#[tokio::test(start_paused = true)]` needs tokio's `test-util` feature. `#[tokio::test]` is current-thread; use `flavor = "multi_thread"` only when the code needs real parallelism.
- Database tests: `lang-rust-persistence` (`#[sqlx::test]`).

Before writing or judging tests, read the repository's `THREAT_MODEL.md` (fallbacks and baseline: the `quality-code-design` skill's `references/threat-model.md`); write tamper or attacker tests only for attackers it puts in scope. Assert on structured output (`--json`) or snapshots rather than parsed stdout, and use the golden-path defaults in [practice.md](references/practice.md).
