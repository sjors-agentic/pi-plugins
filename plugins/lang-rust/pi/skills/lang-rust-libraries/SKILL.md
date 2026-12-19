---
name: lang-rust-libraries
description: Compare Rust libraries before writing code for web, data, messaging, AWS, MCP, telemetry, CLI, testing or security.
---

# Rust libraries

## How to use

- The project's existing choice wins unless the task is a migration. Prefer repository code, the standard library, framework features, then a listed crate.
- Otherwise use the default in [defaults.md](references/defaults.md). An alternative needs its listed condition. A departure from both needs a named gap; report the departure and reason.
- A dependency the request did not name needs approval, even when listed. Add only what the concern needs, not the whole stack. Pin additions and check features, target support and MSRV.
- Load `toolchain-api` for API style and contract tooling, `quality-code-design`'s `middleware.md` and `telemetry.md` for shared design rules, and `aws-guidance` for Lambda architecture.
- Crate layout and shared-helper rules are in `lang-rust-packaging`; the lint baseline is in `lang-rust-quality`; commands are in `lang-rust-quality` and `lang-rust-testing`; desktop details are in `lang-rust-tauri`.

## Core defaults

| Concern | Default |
| --- | --- |
| Toolchain | Stable Rust, edition `2024`; state the pin and MSRV policy in `docs/engineering.md` |
| Async I/O | `tokio` (`rayon` for CPU work) |
| HTTP | `axum` with `tower`/`tower-http`; client `reqwest` |
| SQL | `sqlx` |
| Logging and telemetry | `tracing` with one binary-owned subscriber; OpenTelemetry to a Collector |
| Errors | `thiserror` in libraries, `anyhow` in binaries |
| CLI | `clap` |
| Tests | `cargo-nextest`, `proptest`, `insta`; keep standard doctests |
| Rules or expressions | `cel-core` `= 0.5.1`: runs rules the reference checker approved; its own checker only diagnoses; the `cel` crate has no checker (see `business-rules-guide`) |
| Dependencies | `cargo-deny`, `cargo-shear` |

## References

| File | Covers |
| --- | --- |
| [defaults.md](references/defaults.md) | Defaults by topic: runtime, services, data, messaging, observability, security, CLI, AI/MCP, AWS |
| [testing.md](references/testing.md) | Test runner, property, fuzz, mutation, coverage, integration, load and benchmark tools |
| [quality.md](references/quality.md) | Lint, format, memory safety, dependency audit, API breaks and docs |
| [standards.md](references/standards.md) | Checkable rules: errors, logging, clap, Rust version line |
