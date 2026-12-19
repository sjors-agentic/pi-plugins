---
name: lang-rust-packaging
description: Use for Rust crate splits and Cargo workspaces (lib.rs facades, workspace lints and dependencies, feature-gated dev code).
---

# Rust Packaging

Keep existing project choices unless the task is about setup, refactor, or standardization. Error enums, newtypes and serde wrappers are `quality-code-design`'s `rust.md`.

## Crate boundaries

- Each crate MUST compile without forcing an IO, DB, or UI rebuild. That constraint, not file count, decides where a split goes.
- When IO or network creeps into a domain crate, extract it into a sibling adapter crate instead of feature-gating it in place.
- `lib.rs` is a thin facade: module declarations and curated re-exports. Logic in `lib.rs` leaked out of the module owning it. Top-level legacy aliases are a migration smell.
- Keep items `pub(crate)` unless another crate uses them.

## Workspace manifest

- Virtual workspace root: set `resolver = "3"` explicitly (no package edition implies it). Share `edition = "2024"` and `rust-version` through `[workspace.package]`.
- Set `[profile.dev] debug = "line-tables-only"` in the workspace root. Full debug info made one project's test binaries about 450 MB each and a CI job wrote 64-80 GB of `target/debug`; line tables cut test binaries 3-5x and keep file:line in backtraces. A developer who needs locals in a debugger sets `CARGO_PROFILE_DEV_DEBUG=true` or overrides the profile in their own `.cargo/config.toml`. Leave `[profile.release]` alone.
- Workspace lints belong in `[workspace.lints]`; members inherit them with `[lints] workspace = true`. A lint group needs `priority = -1` so individual lints can override it.
- Keep semver ranges in `[workspace.dependencies]`; members use `{ workspace = true }`. Do not pin patch-level without a known breakage; document the reason.
- Keep dev dependencies in the crate that uses them. Add a shared `tests-common` library only when several crates share elaborate fixtures. Keep automation dependencies in CI/toolchain files, not `[dev-dependencies]`.
- Use targeted package tests (`-p <crate>`) while unrelated packages are red.

## Feature-gated dev surface

- Dev, testing and debug surface is a default-off Cargo feature (`#[cfg(feature = "…")]`), not a runtime flag.
- The gate propagates: the edge binary declares it, the app crate enables it, leaf crates compile the code only when enabled (`[features] debug-api = ["billing-domain/debug-api"]`).
- Features are additive and unified across the workspace build. Confirm the gate is off with `cargo build -p app --release`, and run `cargo clippy --all-features` so gated code keeps compiling.

## Shared helpers

- A helper that two or more crates use lives in one themed shared library crate, never copied. Line/column indexing, output escaping, path handling and similar each get exactly one home.
- A shared crate holds leaf helpers only: no domain types, no upward dependency on a crate that uses it, dependencies limited to `std` and vetted crates.
- A published crate cannot depend on an unpublished one. It keeps its own copy (named in `docs/engineering.md`), or the shared crate is published too.
- Review check: the same helper in two crates; a shared crate that names a domain type or depends on a user of it; a published crate depending on an unpublished one.

## One theme per crate

- A crate has one theme, stated in one sentence in the `//!` doc at the top of `lib.rs`. Name a crate by its theme. `util`, `utils`, `common`, `misc`, `helpers` and `shared` are banned names.
- A helper with one user stays in that user's crate. Create a shared crate only for a second dependant. Split a crate when its dependants use disjoint parts of it or its themes are unrelated. Put heavy or optional dependencies behind features or in their own crate.
- Review check: no one-sentence theme, a banned name, a helper outside the stated theme, a shared crate with one dependant, a heavy dependency enabled for all users.

More rules: `lang-rust-libraries`' `references/standards.md` (errors, logging, command line, version line) and `lang-rust-quality` (lint baseline).
