# Ecosystem License Norms

Validate a recommendation against these conventions.

## Rust (crates.io)

- Dominant: MIT OR Apache-2.0 (the `cargo new` default). Accepted: MPL-2.0.
- LGPL is effectively avoided: Rust links statically, so the relink requirement is impractical, and generics inlined across crates blur the library boundary. MPL's file boundary is unaffected.
- GPL and AGPL are fine for applications, avoided for dependencies.
- `cargo-deny` has no built-in allowlist. MPL hits the same "not in my list" error as any unlisted license; the fix is one config line.

## Python (PyPI)

- Dominant: MIT, BSD-3-Clause, Apache-2.0. LGPL and MPL both work (no static/dynamic linking split).

## TypeScript / JavaScript (npm)

- Dominant: MIT, by a wide margin. Accepted: Apache-2.0, ISC, BSD. Any non-MIT license is friction.

## Go

- Dominant: BSD-3-Clause, MIT, Apache-2.0. Accepted: MPL-2.0. Static linking, so the Rust LGPL concerns apply.

## C / Embedded

- Dominant: MIT, BSD, Apache-2.0 for libraries; GPL for applications.
- Most MCUs (ESP32, STM32, nRF) have no dynamic linker. LGPL compliance then means shipping the application's object code or source so users can relink (LGPL-3.0 §4(d)(0)), plus installation information for consumer devices (§4(e)). Commercial firmware rarely accepts that.
- MPL works (file boundary). Commercial embedded shops usually refuse GPL and AGPL and accept MPL after legal review.

## Tooling

- cargo-deny, license-checker, FOSSA and Snyk work from SPDX allowlists; no license is pre-approved. The friction of non-MIT/Apache licenses is policy review, not tooling.
