# Rust testing practice

Rust-specific gotchas and tool choices. Use `quality-testing` for what to test, the behavior budget, maintenance and review rules, and its `references/bad-tests.md` and `doubles.md`. Follow existing repository conventions before adding dependencies.

## Layout

- Local tests live in `#[cfg(test)] mod tests` with `use super::*`. Access to private items is not a reason to test every helper.
- Each top-level file in `tests/` is its own integration crate. Shared support goes in `tests/common/mod.rs` (`mod common`), not `tests/common.rs`. Larger suites use `tests/it/main.rs` with submodules so the suite links once.
- Doc tests: hidden `# ` lines supply setup, `no_run` compiles without executing, `compile_fail` only for deliberate API safety contracts. Never use `ignore` to conceal a broken example.
- Use contextual `expect` for fallible setup, or return a test `Result` and use `?`. Do not chain unexplained `unwrap` calls.
- `rstest` for named cases when repetition appears (`#[case::name(...)]`); `test-case` is a lighter alternative. Keep one, not both. Do not generate `#[values]` Cartesian products without distinct risks.
- Prefer fresh `rstest` fixtures over `#[once]` fixtures holding mutable state. Give each test its own directory, ephemeral port and database namespace.
- Add `pretty_assertions` only when its diffs improve compound or textual failures.

## Doubles

- Real deterministic implementations first, then small handwritten fakes at owned boundaries. Use `mockall` only when arguments, counts or order are contractual; do not add a trait just to mock an internal step.
- `wiremock` for outbound HTTP adapter tests (`httpmock` if already used). Neither proves compatibility with the provider's real API. Exercise the actual router for handler contracts.
- `testcontainers` only in an explicit integration run, with pinned images and readiness checks.

## Async and concurrency

- `#[tokio::test(start_paused = true)]` needs tokio's `test-util` feature and a current-thread runtime. Use `tokio::time::advance` instead of real sleeps. Paused time does not simulate external I/O or OS threads.
- Join spawned work before the test ends. Use channels or completion signals, not wall-clock sleeps.
- `loom` for small synchronization models, `shuttle` for randomized schedule exploration. Both need instrumented primitives. Bounded exploration is not proof of race freedom.

## Property tests and snapshots

- `proptest`: `prop_assert!` / `prop_assert_eq!` for shrunk failures; commit `proptest-regressions/`; also keep important minimized failures as readable examples, since strategy changes can change how a seed is read. `quickcheck` and `bolero` are alternatives; do not add all three.
- `insta`: small, stable outputs only. Inline snapshots (`@"..."`) for tiny expectations. Redact nondeterministic IDs or times, never fields under test. Review with `cargo insta review`; do not auto-accept in CI.

## Fuzzing, mutation, coverage

- `bolero` is the harness for fuzz and property targets: `cargo add --dev bolero`, a `[profile.fuzz]` in `Cargo.toml`, `cargo install cargo-bolero -f`, then `cargo bolero test <target> -T 60s`. `cargo test` replays the corpus. `cargo-fuzz` is the legacy engine: convert an existing target to bolero and keep its seeds as the corpus; add no new one. Delete a target only when a property test has equivalent input coverage, the same checks and corpus replay. Use `afl` only where the infrastructure needs it. Keep minimized crash inputs as regressions. A no-panic target is not a semantic oracle.
- `cargo-mutants` runs under the default `cargo test`, which includes doctests. `--test-tool=nextest` skips doctests, so doctest-only coverage shows as missed. On a pull request it is report-only, with no gate (a gate is a future owner decision, not enabled). Scope it with `fetch-depth: 0` and a three-dot diff: `git diff -U0 origin/$BASE...HEAD > git.diff`, then `cargo mutants --in-place --no-shuffle -vV --in-diff git.diff`. A test-only diff selects no mutants that way, so also take the source that changed or deleted tests covered: take the mapped sources of the combined impact targets (`ci-github-actions` skill, `references/tests-in-ci.md`, "Impact targets") and run `cargo mutants --file <source>` for each source file that still exists at HEAD. The full run (`--shard k/n`) happens in the release-candidate gate only, never nightly. Exit codes: 0 all caught, 2 missed, 3 timeouts, 4 baseline failing. Inspect surviving mutants before adding tests; equivalent mutants do not justify brittle assertions.
- `cargo llvm-cov nextest` for coverage. Read changed-line and branch gaps as prompts, not correctness scores.
- Unsafe code: Miri (`cargo +nightly miri nextest run`, `MIRIFLAGS=-Zmiri-many-seeds` for schedules; no FFI) on a schedule, optionally `cargo +nightly careful test`. Use AddressSanitizer, ThreadSanitizer (`-Zsanitizer=address|thread` with `-Zbuild-std`) or Valgrind for FFI. Skip these only under `#![forbid(unsafe_code)]` with no unsafe dependency in scope.
- Tool choices are in `lang-rust-libraries`' `references/testing.md` and `references/quality.md`. Detect a tool, recommend the install, ask before installing.

## Runner and flaky tests

- With nextest, run `cargo test --doc` too. Process isolation does not isolate files, ports, databases or external services.
- Diagnose intermittent failures with `--stress-count N` or `--stress-duration` and `--no-fail-fast`; preserve output and initial failures.
- Nextest has no shuffle. For order dependence run `cargo +nightly test -- -Z unstable-options --shuffle --shuffle-seed N` and keep the seed.
- Retries stay off by default. With `--retries`, an eventual success is marked flaky (`--flaky-result fail` makes it fail); never report it as a clean pass. Quarantine only with an owner, issue and expiry, and keep running it.
- `test-log` for logging and tracing setup, not assertions on incidental log lines.
- `serial_test` is a last resort for unavoidable shared resources. Its locks are process-local and do not coordinate nextest processes; use file locks or runner-level resource scheduling for the real sharing scope.

## Do not write

- `trybuild` or compile-fail tests only to prove a removed item is gone.
- Tests re-checking type-system guarantees, trivial getters, private helper details or export absence.

## Golden-path defaults

- **Runner:** cargo-nextest, with `cargo test --doc` for doctests. Hang guard in the
  profile, not in tests: `slow-timeout = { period = "30s", terminate-after = 4 }`. A
  change to a shared crate runs its reverse dependencies too:
  `cargo nextest run -E 'rdeps(<crate>)'`.
- **Flake hunts:** `cargo nextest run --stress-count 100 -E 'test(=name)'`, nightly on
  changed and quarantined tests; never a pull-request gate.
- **Build size:** `[profile.dev] debug = "line-tables-only"` keeps file and line in
  backtraces and shrinks test binaries and links.
- **Expectations:** insta (`assert_json_snapshot!`, redactions, `cargo insta review`)
  for output instead of field-by-field JSON asserts. Never a snapshot or literal of a
  whole registry; derive it (the `quality-testing` skill's `references/bad-tests.md`,
  "A list of everything").
- **CLI output:** assert_cmd with predicates, snapbox (`stdout_eq(file![..])`, `str![]`,
  `SNAPSHOTS=overwrite`) and trycmd case files for flag matrices. Prefer the binary's
  `--format json` output with an insta JSON snapshot to decoding stdout with
  `String::from_utf8` and string searches.
- **Time and readiness:** `tokio::time::pause()` or an injected clock; channels or
  condvars instead of `thread::sleep`.

## Challenger patterns

Don't write the slow, wasteful, vacuous and unproven tests C1 to C27 (the
`quality-testing` skill's `references/bad-tests.md`). The Rust form of each fix:

- **C1 resource per test:** nextest runs each test in its own process, so a `LazyLock` or `OnceLock` shares a value only within one process. Build the expensive resource once before the run (a CI step, or a nextest `[scripts.setup]` script), pass its path in an environment variable, and `std::fs::copy` a template database into each test's temp dir. Integration tests reach a binary target through `env!("CARGO_BIN_EXE_<name>")`; pass an example's path explicitly.
- **C2 real-size limit:** pass a lower cap, `Limits { max_parts: 8, ..Limits::default() }`, or use a `#[cfg(test)] const MAX_PARTS: usize = 8;` in unit tests.
- **C3 generator per test:** in CI, `cargo run -p xtask -- codegen && git diff --exit-code -- src/generated`, and `git status --porcelain -- src/generated` prints nothing; no test calls the generator.
- **C4 hand-rolled schema checks:** `jsonschema validate schemas/config.json fixtures/*.json` in CI, not serde key checks per file.
- **C5 engines cross-checked:** no test that runs two schema or regex crates over every fixture and compares them.
- **C6 wall clock:** `slow-timeout = { period = "30s", terminate-after = 4 }` in `.config/nextest.toml`; no `Instant::now()` asserts; speed goes to a `codspeed-criterion-compat` benchmark.
- **C7 build in a test:** `cargo build --examples --locked` or `cargo nextest archive` as a CI step; the test reads the path and panics without it.
- **C8 parametrize explosion:** one `#[case]` per class; the rest in `heavy_` tests excluded by `default-filter = "not test(/heavy_/)"`, run nightly with `cargo nextest run --ignore-default-filter`.
- **C9 kill at every boundary:** one `#[case]` per boundary class on PRs; the full matrix in `heavy_` tests.
- **C10 silent skip:** no early `return` on a missing input: `std::env::var("BASE_REF").expect("BASE_REF: CI sets it, with fetch-depth 0")`.
- **C11 vacuous after a flip:** start from `Config { spelling: true, ..Config::default() }`; `cargo mutants --file src/rules.rs` shows the tests fail with the mapping broken.
- **C12 copied pin:** read `env!("CARGO_PKG_VERSION")` or the manifest, never a literal.
- **C13 static proofs:** no test that runs a pure function twice or scans `src/`: `clippy.toml` `disallowed-methods`, `cargo deny check`.
- **C14 empty selection:** `cargo nextest run -E '<filter>' --no-tests=fail` in every gated step.
- **C15 subject never runs:** in a `bolero::check!()` target, generate inputs the subject accepts (`with_generator`) and assert on the subject's result inside each case.
- **C16 subprocess per test:** call `run(args)` from the library; keep one `assert_cmd` wiring test of the binary.
- **C17 config diverges:** run the tests with the release features and engine settings (`cargo nextest run --features "$RELEASE_FEATURES"`, the regex JIT on), or name the reason in the test.
- **C18 duplicate golden tiers:** keep one golden tier (insta or the CI script); compare their catches with `cargo mutants --file`.
- **C19 coverage as a test:** `cargo llvm-cov nextest --summary-only` in a report job, not a `#[test]`.
- **C20 profile first:** `samply record cargo nextest run <name>` before you change the test.
- **C21 uncaught mutation:** each line of `mutants.out/missed.txt` is a coverage gap: add one minimal case.
- **C22 never seen failing:** run the new test before the code exists (`cargo nextest run <name>`) and paste the assertion failure into the PR.
- **C23 passes without the fix:** the `test-challenger` revert check reverses only the target fix's hunks in a disposable worktree and runs `cargo nextest run <name>`: it fails on its assertion. Or `cargo mutants --file <fixed file>`.
- **C24 stale marker:** `#[should_panic(expected = "...")]` only for an intended panic; `#[ignore = "<bead>: <reason>"]` only with an open bead. Remove the marker when the bead closes.
- **C25 optimisation by the clock:** count the work (`let calls = AtomicUsize::new(0)` in a test double, then `assert_eq!(calls.load(Relaxed), 33)`) at a fixed limit.
- **C26 wrong rule passes:** pick inputs the rules split on; flip the comparison once and see the test fail.
- **C27 stale derived artefact:** a pre-commit hook runs `cargo run -p xtask -- codegen && git diff --exit-code -- <generated paths>`, then requires an empty `git status --porcelain -- <generated paths>`.
