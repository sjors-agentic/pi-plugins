# Rust library defaults

One section per topic. The project's existing choice wins unless the task is a migration. Test, quality and standards rules: [testing.md](testing.md), [quality.md](quality.md), [standards.md](standards.md).

## Runtime and build

| Concern | Default | Use instead when |
| --- | --- | --- |
| Toolchain | Stable Rust, edition `2024`, a stated MSRV policy | Edition `2021` if the MSRV is below `1.85`. |
| Async I/O | `tokio` | Plain synchronous code for sequential tools. |
| CPU work | `rayon` (bounded pool, not async workers) | `spawn_blocking` for occasional blocking calls. |
| Errors | `thiserror` in libraries, `anyhow` in binaries | `miette` for source-located diagnostics; `snafu` or `eyre` only for an existing convention. |
| Shutdown | `tokio` signals, bounded drain, flush telemetry | Plain sync lifecycle for sync apps. |
| Retry | `backon`, bounded and jittered | `reqwest-retry` for client middleware; an existing `tokio-retry`. |
| Rate limiting | `governor`, `tower_governor` for HTTP | A shared gateway or store for replica-wide quotas. |
| Time and IDs | `jiff`, `uuid` | `chrono` or `time` for ecosystem fit. |
| Cross builds | `cargo-zigbuild` | `cross` for a container workflow. |
| Build caching | `cargo-chef` for container dependency layers; `sccache` or `mold` only when measurements show compile or link dominates (see `lang-rust-ci`) | An existing CI cache recipe. |
| Releases | `release-plz` | `cargo-release` for an operator workflow; `cargo-dist` for binaries. |
| Desktop | `tauri` (load `lang-rust-tauri`) | `egui`, `iced` or `dioxus` for a named reason. |

Use standard collections, `LazyLock`/`OnceLock`/`Mutex`, explicit constructors and enums before adding a crate for maps, locks, builders, derives, hashing, allocators, DI or state machines.

## Services

| Concern | Default | Use instead when |
| --- | --- | --- |
| HTTP service | `axum` with `tower` and `tower-http` | An existing Actix team. |
| Quotas | `tower_governor` | A gateway for global quotas. |
| HTTP client | `reqwest` | `ureq` for blocking CLIs. |
| gRPC | `tonic`, `prost` | `connectrpc` when browsers or HTTP/1.1 proxies must reach a Rust RPC server. |
| OpenAPI | `utoipa` as a drift check against the TypeSpec output; `progenitor` for clients | Another generator through `toolchain-api`. |
| TypeSpec-sourced types | `cargo-typify` plus the `jsonschema` crate on the raw `serde_json::Value` before deserializing (pins and route in `toolchain-api`) | Never a hand-written serde struct for a contract type. |
| GraphQL | `async-graphql`, only for graph-shaped queries | Existing `juniper`. |
| WebSockets and SSE | `axum` built-ins | `tokio-tungstenite` standalone. |
| Validation | `validator`, `schemars` (a schema is not domain validation) | `garde` for nested or contextual validation. |
| JWT | `jsonwebtoken` (check algorithm, issuer, audience, expiry) | `josekit` for JWE. |
| OAuth/OIDC | The existing identity-provider integration | A reviewed client; ask before adding one. |
| Templates and HTML | `askama`, `ammonia` for sanitizing | `minijinja` for runtime templates. |

Keep one framework per HTTP surface, keep object and tenant authorization in the domain layer, and run the same `axum` router through `lambda_http` on Lambda.

## Data

| Concern | Default | Use instead when |
| --- | --- | --- |
| JSON | `serde`, `serde_json` | Profile before any SIMD substitute. |
| SQL | `sqlx` with its built-in pool and migrations (see `lang-rust-persistence`) | `diesel` or `sea-orm` for an existing convention; `tokio-postgres` for PostgreSQL-specific control. |
| TOML | `toml` | `toml_edit` to preserve user formatting. |
| YAML | `serde-saphyr` | The project's existing parser. `serde_yaml` and `serde_yml` are deprecated. |
| CSV | `csv`, streamed | n/a |
| Protobuf | `prost` | `buffa` for editions or borrowed views. |
| Redis or Valkey | `redis` | `fred` for pipelining or replica routing. |
| Local cache | `moka`, bounded TTL and capacity | A standard map when no policy is needed. |
| Object storage | `object_store` | `aws-sdk-s3` for AWS-specific operations; `opendal` for more backends. |
| Search | `tantivy` for embedded indexing | The hosted service's own client. |
| DataFrames | `polars` | `datafusion` for SQL; `duckdb` for embedded SQL. |

`bincode` is unmaintained: do not add it.

## Messaging

| Concern | Default | Use instead when |
| --- | --- | --- |
| Jobs | `apalis` | The existing broker's worker conventions. |
| Durable workflows | `temporalio-sdk` | `apalis` for independent jobs. |
| Scheduling | `tokio-cron-scheduler` in-process | A platform scheduler across replicas. |
| Kafka | `rdkafka` | n/a |
| AMQP | `lapin` | The existing broker. |
| NATS | `async-nats` | The existing broker. |
| Idempotency | A database unique key in a transaction; DynamoDB conditional writes | n/a |

Commit business changes before acknowledging. Bound concurrency and retries and route poison records to a dead-letter queue.

## Observability

| Concern | Default | Use instead when |
| --- | --- | --- |
| Logging | `tracing`, one binary-owned `tracing-subscriber` JSON registry | `log` for small sync libraries. |
| Telemetry | `opentelemetry`, `opentelemetry_sdk`, `opentelemetry-otlp`, OTLP to a Collector | n/a |
| Trace bridge | `tracing-opentelemetry` | Manual SDK spans where no tracing integration exists. |
| Log export | `opentelemetry-appender-tracing` when OTLP logs are needed | JSON stdout collected by the platform, with `trace_id` and `span_id` added. |
| Metrics | OTel metrics over OTLP | `metrics` with a Prometheus exporter for scrape-only platforms. |
| Telemetry tests | In-memory SDK exporters | A Collector test for transport behaviour. |

OTel traces are beta in Rust; metrics and logs are stable. Pin compatible SDK and bridge versions together. Initialize providers once in the binary and flush at exit. See `quality-code-design`'s `telemetry.md`.

## Security

| Concern | Default | Use instead when |
| --- | --- | --- |
| TLS | `rustls` | `ring` or platform TLS for a target constraint. |
| Passwords | `argon2` | An existing audited scheme with a migration plan. |
| Secret values | `secrecy`, `zeroize` | A deployment secret manager. |
| SSRF | `reqwest` with an explicit destination and redirect policy | An existing outbound gateway. |
| Secret scanning | Offline `Betterleaks` or `Gitleaks` in hooks | `TruffleHog` for separate history scans. |
| Dependency review | `cargo-deny`, `cargo-vet` | An equivalent reviewed policy. |
| SBOM | `cargo-cyclonedx` | `Syft` for images and artifacts. |
| Container scan | `Grype` with `Syft` | `Docker Scout` in an integrated workflow. |
| Workflow lint | `zizmor`, `actionlint`, `Hadolint` | n/a |

Lint, audit and unused-dependency rows are in [quality.md](quality.md). Commands are in `lang-rust-quality`.

## CLI and configuration

| Concern | Default | Use instead when |
| --- | --- | --- |
| Arguments | `clap` (builder or derive, chosen once; see [standards.md](standards.md)) | `argh` for tiny parsers. |
| Prompts | `dialoguer`, with a noninteractive option for every prompt | `inquire`. |
| TUI | `ratatui` | Plain output for scripts. |
| Progress | `indicatif`, `console`; never in machine-readable stdout | n/a |
| Settings | `config`, with documented precedence and secrets redacted | `figment` for profiles and provenance. |
| Local env files | `dotenvy`, development and tests only | Injected env or a secret manager in production. |

stdout carries results, stderr diagnostics.

## AI and MCP

| Concern | Default | Use instead when |
| --- | --- | --- |
| MCP | Official `rmcp` (stdio or Streamable HTTP) | A named unsupported requirement. |
| OpenAI | `async-openai` | `reqwest` for unsupported endpoints. |
| Multi-provider | `rig-core` | Thin SDK adapters for a fixed workflow. |
| Anthropic | A reviewed `reqwest` adapter | n/a |
| Bedrock | `aws-sdk-bedrockruntime` | `rig-core` if its provider covers the operations. |

Enforce tool authorization outside model output. Bound tool calls, retries, payloads and cost. Never log to stdout on a stdio MCP server. Exclude prompt and completion content from telemetry unless approved.

## AWS

Use `aws-guidance` for architecture, service clients and Lambda. Rust-specific choices:

- SDK: `aws-config` plus one `aws-sdk-*` crate per service.
- Event Lambda: `lambda_runtime` on `provided.al2023`. HTTP Lambda: the same `axum` router through `lambda_http`. Build and local invoke with `cargo-lambda`.
- There is no official Rust Powertools. Use `tracing` JSON logs, OTel metrics and traces, and `serde` plus `validator` for parsing.
- Idempotency: `aws-sdk-dynamodb` conditional writes. Batch failures: return the partial-response contract (`ReportBatchItemFailures`).
- DynamoDB mapping: `serde_dynamo`. RDS: `sqlx` pool. Cognito and JWT verification: `jsonwebtoken` with issuer, client, audience and token-use checks.
- Keep handlers thin and reuse SDK clients outside the handler.
