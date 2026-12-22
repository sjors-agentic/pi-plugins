# lang-rust

Rust guidance as skills: the format, lint and test commands, testing
idioms, crate and workspace layout, CI, sqlx persistence and Tauri defaults, and
profiling. Language-neutral design (error enums and newtypes, generated bindings and
wire casing, plan/approve/apply flows) is in the `quality` plugin's `quality-code-design`
skill and its `rust.md`, `contracts.md` and `safe-mutation.md` references.
The plugin ships no hooks.

`lang-rust-quality` lists the `cargo fmt`, `cargo clippy` and configured test-runner checks;
when the project adopts nextest, it also runs `cargo test --doc` separately. The `cargo install`
and `RUSTFLAGS` linker advice is in `lang-rust-ci`. The `ops-no-global-cargo-target` skill (in the
`toolchain` plugin) covers a global target directory.

## Install

Install the pi package from npm:

```sh
pi install npm:@srobroek/pi-lang-rust
```

## Skills

Each skill is listed to the model and loads from its own description; there is no router skill.
The profiling skill is also reached through the `quality` plugin's `quality-profiling` skill.

The plugin ships these skills:

- `lang-rust-libraries`: compare preferred libraries before writing code for common concerns; versioned picks and sources.
- `lang-rust-quality`: format, lint and test commands.
- `lang-rust-testing`: unit and integration layout, configured test runner (nextest when adopted), doc tests, proptest, insta, tokio paused time; `references/practice.md` has tool choices, bad tests with fixes, and defaults by use case.
- `lang-rust-packaging`: crate splits, `lib.rs` facades, workspace manifest, lints and
  dependencies, feature-gated dev code.
- `lang-rust-ci`: rust-cache, `CARGO_INCREMENTAL`, linker placement, prebuilt tools,
  sccache or mold. Workflow structure is the `toolchain` plugin's `ci-github-actions`.
- `lang-rust-persistence`: persistence crate, `migrate!` and `build.rs` reruns, offline
  `.sqlx` data, `rows_affected` CAS, `#[sqlx::test]`.
- `lang-rust-profiling`: samply, cargo flamegraph, perf and criterion baselines; the
  method is the `quality` plugin's `quality-profiling` skill.
- `lang-rust-tauri`: Tauri v2 bundles, updater, WebDriver, and the MCP bridge reference.
