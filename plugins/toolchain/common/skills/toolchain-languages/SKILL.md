---
name: toolchain-languages
description: Use when choosing a language, picking a library or tool, or before writing your own code for a common concern.
metadata:
  opencode/autoinvoke: false
---

# Library and tool standards

Before you design or write code for a common concern (an HTTP service, middleware, validation, persistence, a cache, a queue consumer, telemetry, a CLI, an API client, an AWS integration), compare the plan with the standards below and report each departure.

## Where the standards live

| Need | Load |
| --- | --- |
| Library, framework and tool defaults for one language | `lang-python-libraries`, `lang-typescript-libraries`, `lang-go-libraries`, `lang-rust-libraries` |
| API style, spec versions, design rules, API test tools | `toolchain-api` |
| AWS Lambda structure, Powertools, AWS service clients versus the raw SDK | `aws-guidance` |
| Middleware and telemetry rules for every language | `quality-code-design`: `middleware.md`, `telemetry.md` |
| Scanners, dead-code tools, CI gates | `lang-<language>-quality`, `toolchain-quality-observability`, `ci-github-actions` |
| Testing and quality concerns of every language; read before you choose or report a check | [references/concerns.md](references/concerns.md) |
| Checks by product surface (web, mobile, desktop, HTTP API, CLI): e2e, visual, accessibility, journeys | [references/surfaces.md](references/surfaces.md) |
| Tools shared by every language (Testcontainers, Pact, Schemathesis, oasdiff, k6, Semgrep, CodeQL and more) | [references/shared-tools.md](references/shared-tools.md) |
| Shell, Terraform/OpenTofu, AWS CDK | `shell-language`, `terraform-language`, `aws-guidance` (`references/cdk.md`) |

## Choosing a language

An existing codebase's language wins for code inside it. Record a new choice in a decision record (`quality-code-design`'s `lifecycle.md`).

- TypeScript: web backends, full-stack apps, browser or shared client/server types, AWS-heavy Lambda APIs (Hono with Powertools).
- Python: data, ML, scripting, Lambda glue (Powertools).
- Go: network services, infrastructure tooling, static-binary CLIs.
- Rust: performance- or safety-critical components, WASM, Tauri apps (Rust core, TypeScript UI).
- Choose Go or Rust over the team's usual language only for a measured or clearly stated need (CPU-bound work, memory ceiling, tail latency, binary size).
- Powertools exists for Python, TypeScript, Java and .NET only; Go and Rust Lambdas use the OS-only runtime.
- One language per deployable unit; across units agree on the wire contract (`toolchain-api`) instead of sharing code.

## How to choose a library

1. Keep the project's existing choice unless the task is a migration.
2. Research before you build: current docs (context7, the project site, the registry), then the standard library and the framework's own features (middleware, validation, Powertools, OpenTelemetry instrumentation).
3. Use the listed default, or a listed alternative whose condition holds.
4. Write your own only for a named gap (a contract, deployment or licence constraint, a measured performance need, a simpler complete solution), and report it.
5. Check health before you add a dependency: latest release and date, maintenance notices, archived status, advisories (RustSec, GHSA, OSV), licence, runtime compatibility (Bun versus Node, CGO, musl, Lambda architecture).
6. Pin what you add; never take a registry `latest` tag that points to a prerelease. A dependency the request did not name needs approval.

## Defaults that hold in every language

| Concern | Default |
| --- | --- |
| Cross-cutting concerns | The framework's middleware, interceptors or decorators; one middleware model per surface |
| Telemetry | OpenTelemetry SDK, OTLP over `http/protobuf` to a Collector; structured JSON logs carrying `trace_id` and `span_id` |
| AWS Lambda (Python, TypeScript, Java, .NET) | Powertools utilities over hand-rolled code; ADOT/Application Signals layer for traces; Powertools Logger and Metrics without its X-Ray Tracer |
| AWS Lambda (Go, Rust) | The official runtime crate or module, the language's structured logger, the OTel SDK with the Collector extension |
| Configuration | Typed settings parsed and validated once at startup; secrets from a secret store |
| Validation | Schema validation at every trust boundary |
| A serialized or published contract | TypeSpec source, committed generated output; routes and gates in `toolchain-api`, pattern rules in `quality-code-design`'s `contracts.md` |
| Outbound HTTP | A reused client with explicit timeouts and cancellation; bounded retries with jitter, idempotent operations only |
| Errors | Typed domain errors inside; one mapping at the boundary (RFC 9457 for HTTP) |
| Persistence | SQL-first access with reviewed, committed migrations; a pool per process; real-database integration tests |
| Background work | A durable queue or workflow engine with idempotent handlers |
| Service clients | The SDK for control-plane calls and simple exact requests; a maintained higher-level library when it removes a concrete burden |
| IDs and time | UUIDv7 for sortable ids (v4 when creation time must stay private); timezone-aware UTC instants |
| Feature flags | Apps, services and CLIs: OpenFeature with one provider (flags.yaml, SSM or AppConfig); ask before writing a missing provider. See `quality-code-design`'s `feature-flags.md` |
| MCP | The official SDK for the language; stdio locally, Streamable HTTP remotely |
| Tests and quality checks | Fill the concerns in [references/concerns.md](references/concerns.md); report a concern you could not run as not run |
