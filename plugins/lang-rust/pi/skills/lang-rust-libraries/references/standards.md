# Engineering standards

Checkable Rust rules for errors, logging, the command line and the Rust version line. Crate layout rules are in `lang-rust-packaging`; lint settings and the unused-dependency tools are in `lang-rust-quality`. A departure needs a stated reason in the PR body or the repo's `docs/engineering.md`; an unexplained one is a review finding.

## Errors

- **Rule:** a library crate returns a typed error built with `thiserror`. A binary reports errors with `anyhow` or one typed CLI error at its edge. A public error or other contract enum or struct (error, config, event, wire type) carries `#[non_exhaustive]`, so adding a variant or field is not a breaking change.
- **Rule:** never `unwrap()` or `expect()` a value that comes from untrusted input (arguments, files, network, environment, user text); return a typed error. `expect("...")` stays acceptable for an invariant the same function just established.
- **Hand-written error type:** acceptable for a tiny closed set (up to about three variants), for `no_std`, when stable error codes must be the type's identity, or when the derive's dependency is not worth it. The type still implements `std::error::Error` and `Display` and keeps `source()`.
- **Rule:** `map_err` keeps the source error (`#[source]`, `#[from]` or a wrapping field); the full rule, with ignored-`Result` and numeric-conversion rules, is in `lang-rust-quality`.
- **Review check:** any of these: a library returns `anyhow` or a string error, a `map_err` drops its source, a public contract type lacks `#[non_exhaustive]`, `unwrap`/`expect` on untrusted input, a hand-written error with no stated reason.

## Logging

- **Rule:** libraries never print (`println!`, `eprintln!`, `dbg!`) and never install a subscriber; they emit `tracing` events and spans. The binary owns exactly one `tracing-subscriber` registry, configured from an environment variable through `EnvFilter` (for example `RUST_LOG`), and flushes at exit. stdout carries results, stderr diagnostics. The `print_stdout`, `print_stderr` and `dbg_macro` lints enforce it.
- **Review check:** a print macro in a library; a subscriber or `init()` outside the binary; a log level hard-coded instead of read from the environment.

## Command line

- **Rule:** choose clap's builder or derive API once per project and record the choice in `docs/engineering.md`. Do not enable the `derive` feature unless code uses it. A library that owns a subcommand may expose `command()` (the `clap::Command`) and `run()` for the binary to wire; the binary owns parsing, exit codes and the subscriber.
- **Review check:** both builder and derive in one project with no recorded reason; a `derive` feature with no derive in the crate; a library that parses `std::env::args`.

## Rust version line

- **Rule:** state the Rust version policy in `docs/engineering.md` instead of a fixed "latest": the toolchain pin (`rust-toolchain.toml`), the declared MSRV in `rust-version`, and how each moves (for example "MSRV is the stable release from six months ago; raising it is a minor version for libraries"). CI tests the MSRV on that toolchain (`cargo-msrv` finds it). Binaries may track the pin; published libraries move MSRV deliberately.
- **Review check:** a `rust-version` bump without the policy or a CI job; a fixed "latest Rust" claim in a doc.

## Related

`lang-rust-packaging` for shared crates and one theme per crate, `lang-rust-quality` for the lint baseline and unused-dependency tools, `quality-code-design`'s `rust.md` for error enums and newtypes.
