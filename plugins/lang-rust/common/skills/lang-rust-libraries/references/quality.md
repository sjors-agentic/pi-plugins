# Quality tooling

Lint, format, safety, dependency, API and docs checks for Rust. Testing tools are in [testing.md](testing.md); crypto, secrets and scanners for supply chain are in [defaults.md](defaults.md); commands are in `lang-rust-quality` and `lang-rust-ci`. Follow the install policy in `toolchain-languages`' `concerns.md`: detect a tool, recommend the install command and ask before you install it. Maintenance cells give a minimum version; use the latest release the manager offers.

Checked 2026-11-16.

## Concerns

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `lint` | Built-in: clippy (`cargo clippy --all-targets --all-features -- -D warnings`) | `cargo clippy --version` · `rustup component add clippy` | every-pr |
| `format` | Built-in: rustfmt (`cargo fmt --check`) | `cargo fmt --version` · `rustup component add rustfmt` | every-pr |
| `types` | Built-in: `cargo check --all-targets` | Built-in | every-pr |
| `memory-safety` | Built-in: Miri (nightly component) | `cargo +nightly miri --version` · `rustup +nightly component add miri` | scheduled |
| `dep-audit` | `cargo-deny` | `cargo deny --version` · `cargo binstall cargo-deny` | every-pr + scheduled |
| `dead-code` | Built-in: rustc `dead_code` lint | Built-in | every-pr |
| `unused-deps` | `cargo-shear` | `cargo shear --version` · `cargo binstall cargo-shear` | every-pr |
| `api-break` | `cargo-semver-checks` | `cargo semver-checks --version` · `cargo binstall cargo-semver-checks` | every-pr |
| `docs` | Built-in: rustdoc (`RUSTDOCFLAGS="-D warnings" cargo doc --no-deps --all-features`) | Built-in | every-pr |

## Language-specific

| Concern | Default | Use instead when | Avoid (why) |
| --- | --- | --- | --- |
| Unsafe inventory | `cargo-geiger` `>= 0.14` for review targeting | Direct unsafe-boundary audit | Unsafe count as risk score or safety proof. |
| Dependency review | `cargo-vet` `>= 0.10` | Existing equivalent reviewed trust policy | Provenance mistaken for harmless code. |
| Library docs lint | `missing_docs` for published libraries; docs.rs metadata | Private crates | `#![deny(missing_docs)]` on binaries. |
| Unsafe policy | `#![forbid(unsafe_code)]` where no unsafe is needed | Audited unsafe modules with Miri coverage | Blanket `allow(unsafe_code)`. |

## Rules

- Skip memory-safety tooling for a crate with `#![forbid(unsafe_code)]` and no unsafe dependency in scope; report it as not applicable.
- Review the full target and feature matrix and the lockfile, not only direct dependencies. Check supported feature and target combinations before deleting an unused-dependency finding.
- Assign owners and expiry to suppressions, and schedule rescans.

- Lint baseline rules and `clippy.toml` test exemptions are in `lang-rust-quality`; `cargo-shear` is the gate, `cargo-machete` the quick local pass (never both as gates).

- Use `obi1kenobi/cargo-semver-checks-action@v2` for semver checks in CI.

## Sources

- [Clippy](https://doc.rust-lang.org/clippy/), [rustdoc lints](https://doc.rust-lang.org/rustdoc/lints.html), [docs.rs metadata](https://docs.rs/about/metadata), [mdBook](https://github.com/rust-lang/mdBook).
- [Miri](https://github.com/rust-lang/miri), [cargo-careful](https://github.com/RalfJung/cargo-careful), [Kani](https://github.com/model-checking/kani).
- [cargo-deny](https://github.com/EmbarkStudios/cargo-deny), [cargo-audit](https://github.com/rustsec/rustsec), [cargo-shear](https://github.com/Boshen/cargo-shear), [cargo-machete](https://github.com/bnjbvr/cargo-machete), [cargo-udeps](https://github.com/est31/cargo-udeps).
- [cargo-semver-checks](https://github.com/obi1kenobi/cargo-semver-checks), [cargo-public-api](https://github.com/cargo-public-api/cargo-public-api), [cargo-rdme](https://github.com/orium/cargo-rdme).
