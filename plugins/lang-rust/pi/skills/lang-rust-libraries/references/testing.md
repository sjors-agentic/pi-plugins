# Testing tools

Choose Rust test tools by the failure they reveal. See [Rust testing practice](../../lang-rust-testing/references/practice.md) for idioms, [quality.md](quality.md) for lint, safety and docs checks, and `lang-rust-quality` for commands. The framework is `toolchain-languages`' `concerns.md`: detect a tool, recommend the install command and ask before you install it. Maintenance cells give a minimum version; use the latest release the manager offers.

Checked 2026-11-16.

## Concerns

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `test-runner` | `cargo test`; `cargo-nextest` plus `cargo test --doc` when the project adopts nextest | `cargo nextest --version` · `cargo binstall cargo-nextest` | every-pr |
| `assertions` | Built-in: `assert!`, `assert_eq!`, `matches!` plus `pretty_assertions` as the diff helper | `grep -rlE --include=Cargo.toml --exclude-dir=target '^pretty_assertions\b' .` · `cargo add --dev pretty_assertions` | every-pr |
| `watch` | `bacon` with its nextest job | `bacon --version` · `cargo binstall bacon` | on-demand |
| `property` | `proptest` | `grep -rlE --include=Cargo.toml --exclude-dir=target '^proptest\b' .` · `cargo add --dev proptest` | on-demand |
| `fuzz` | `bolero`; `cargo-fuzz` only as the legacy engine for an existing target | `cargo bolero --version` · `cargo add --dev bolero` and `cargo install -f cargo-bolero` | bounded-pr |
| `mutation` | `cargo-mutants` under its default `cargo test` | `cargo mutants --version` · `cargo binstall cargo-mutants` | diff-pr + scheduled |
| `snapshot` | `insta` | `cargo insta --version` · `cargo binstall cargo-insta` | every-pr |
| `concurrency` | `loom` | `grep -rlE --include=Cargo.toml --exclude-dir=target '^loom\b' .` · `cargo add --dev loom` | on-demand |
| `coverage` | `cargo-llvm-cov` with `cargo llvm-cov nextest` | `cargo llvm-cov --version` · `cargo binstall cargo-llvm-cov` | every-pr |
| `benchmark` | `criterion` | `grep -rlE --include=Cargo.toml --exclude-dir=target '^criterion\b' .` · `cargo add --dev criterion` | on-demand |
| `flaky-order` | `cargo-nextest` retries and `--stress-count` | `cargo nextest --version` · `cargo binstall cargo-nextest` | scheduled |

## Language-specific

| Concern | Default | Use instead when | Avoid (why) |
| --- | --- | --- | --- |
| Async | `tokio` test facilities (`#[tokio::test]`, paused time) | Sync test for pure logic | Real sleeps and arbitrary delays; unjoined tasks. |
| Parameterization | `rstest` | Ordinary table loops for simple cases | Fixture frameworks for one value. |
| Trait doubles | Real implementations or handwritten fakes at owned boundaries | `mockall` when boundary interactions are contractual | Mocking internal call order or third-party types throughout business code. |
| HTTP mocking | `wiremock` | `httpmock` for its API | Mocks mistaken for provider compatibility evidence. |
| HTTP recording | Reviewed redacted fixtures with `wiremock` | Approved recording tool when a named gap requires it | Unverified recorder recommendation; recording tokens or personal data. |
| Factories | Small Rust builders and functions | `fake` for seeded broad fixture generation | Random default data making failures irreproducible. |
| Integration crate | `testcontainers` crate for the shared testcontainers row | Existing isolated provisioned infrastructure | Pinless images; no readiness checks. |
| Test diagnostics | `test-log` | `serial_test` only for unavoidable shared state | Serializing tests instead of isolating resources. |

## Rules

- Golden-path defaults: cargo-nextest (`--stress-count` for nightly flake hunts, `slow-timeout` with `terminate-after` as the hang guard), insta, snapbox and trycmd for CLI output, and `[profile.dev] debug = "line-tables-only"`. Assert on structured output (`--json`) or snapshots, not parsed stdout. Details: [practice.md](../../lang-rust-testing/references/practice.md), "Golden-path defaults"; where each runs in CI: the `ci-github-actions` skill's `references/tests-in-ci.md`.
- Test pure logic directly and adapters against real semantics. Keep contracts for fakes and real implementations aligned.
- Preserve failing seeds and corpora, isolate ports, databases and files, inject clocks, and await conditions. Review snapshot changes manually.
- Run benchmarks on pinned configurations. Use telemetry test exporters from `defaults.md`, not network backends for ordinary tests.
- Run cargo-mutants under the default `cargo test`, which includes doctests. `--test-tool=nextest` (or `test_tool = "nextest"` in `.cargo/mutants.toml`) skips doctests, so doctest-only coverage shows as missed; use it only where a suite needs process isolation or runs measurably faster, and accept those misses.

- Install in CI with `taiki-e/install-action` for nextest, cargo-mutants, cargo-llvm-cov and cargo-deny where it offers them; cargo-bolero needs `binutils-dev` and `libunwind-dev` on Debian or Ubuntu (or `--no-default-features`), and a legacy cargo-fuzz target needs a nightly toolchain; cargo-llvm-cov needs `rustup component add llvm-tools-preview`; the insta library is added with `cargo add --dev insta`.

## Sources

- [Nextest](https://nexte.st/), [Proptest](https://crates.io/crates/proptest), [Insta](https://crates.io/crates/insta), [Wiremock](https://docs.rs/wiremock/latest/wiremock/), [Testcontainers](https://docs.rs/testcontainers/latest/testcontainers/).
- [cargo-mutants](https://mutants.rs/), [bolero](https://camshaft.github.io/bolero/), [cargo-fuzz](https://github.com/rust-fuzz/cargo-fuzz) (legacy), [cargo-llvm-cov](https://crates.io/crates/cargo-llvm-cov), [Crate registry](https://crates.io/).
- [Oha](https://github.com/hatoo/oha), [Loom](https://docs.rs/loom/latest/loom/), [Shuttle](https://docs.rs/shuttle/latest/shuttle/).
