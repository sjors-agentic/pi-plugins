---
name: toolchain-quality-observability
description: Use when adding logging, tracing, metrics, or quality and security scanners to a service, worker or CI.
---

# Quality and observability defaults

## Observability

OpenTelemetry is the default for new services, workers, network-calling CLIs and Lambda functions: traces and metrics through the OTel SDK, OTLP to a Collector, structured JSON logs carrying `trace_id` and `span_id`. Existing projects keep their stack unless the task is a migration.

- Setup, export, sampling, naming, cardinality, privacy, telemetry tests: `quality-code-design`'s `telemetry.md`. SDK packages and bootstrap per language: `lang-<language>-libraries`, `references/observability.md`.
- Lambda: see `toolchain-languages` and `aws-guidance`.

## Quality and security scanners

One tool per gate, run locally and in CI where the project can.

| Gate | Default |
| --- | --- |
| Secrets | Offline Betterleaks or Gitleaks on changed content in pre-commit; TruffleHog over history in CI; GitHub push protection. Review unverified findings |
| Dependency vulnerabilities | The ecosystem's audit (`uv audit` or `pip-audit`, `bun audit`/`npm audit`, pinned `govulncheck`, `cargo-deny`); OSV-Scanner only where it adds coverage. One updater (Renovate or Dependabot) with a cooldown |
| Static analysis | The language's security lint (Ruff `S`, `gosec`, Clippy) and ast-grep project rules, in pre-commit and on every pull request; Semgrep CE or Opengrep for deep scans, nightly or pre-release only; CodeQL nightly and on main releases, never per pull request or in the merge queue |
| Dead code | Vulture, Knip, Go `deadcode`, `cargo-machete`; start at high confidence |
| Cognitive complexity | 15 per function, gating new code against a baseline: `complexipy`, Biome `noExcessiveCognitiveComplexity` (error), `gocognit`, Lizard `-Ecognitive` for Rust. Not Clippy `cognitive_complexity` |
| Duplication, cyclomatic complexity | `jscpd` as a report; the linter's own check (Ruff `C901`, `gocyclo`) at 10-12. Ratchet exceptions; exclude generated code |
| Containers and IaC | Scan every built image on release and on a schedule: Grype with a Syft SBOM, or Trivy only from artifacts pinned by digest with signatures verified. Hadolint with one baseline `.hadolint.yaml` per repository; one IaC scanner (Checkov or KICS) and TFLint |
| CI workflows | `actionlint` plus `zizmor` (auditor or pedantic persona), `pinact` (see `ci-github-actions`) |
| Licence compliance | REUSE: [references/reuse.md](references/reuse.md) |
| SBOM, provenance | Syft or cdxgen; trusted publishing with npm provenance or PyPI attestations. Pair an SBOM with a vulnerability scan |

The golden path per check, and where each runs, is in the `quality-testing` skill's `references/standard-tools.md`; prefer those tools to a hand-rolled checker. Every suppression names an owner and an expiry. Rescan on a schedule as well as on pull requests. Concerns per language: `toolchain-languages`' [concerns.md](../toolchain-languages/references/concerns.md); shared scanners: [shared-tools.md](../toolchain-languages/references/shared-tools.md); commands: `lang-<language>-quality`; repository wiring: `project-scaffold`'s `ci-hooks.md`.
