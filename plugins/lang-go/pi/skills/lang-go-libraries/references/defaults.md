# Go library defaults by topic

The owner's default per concern and the condition for departing from it. Standard library is the default wherever it is not named otherwise. Quality and testing tools are in [quality.md](quality.md) and [testing.md](testing.md).

## Services

| Concern | Default | Use instead when |
| --- | --- | --- |
| Server, routing | `net/http`, `http.ServeMux` | `go-chi/chi/v5` for groups, mounting, route-local middleware |
| Framework | none beyond `net/http` | `echo/v5` or `gin` for an existing team convention |
| Middleware | `func(http.Handler) http.Handler`; client side `http.RoundTripper` | framework hooks inside an existing framework |
| CORS | none (same origin) | `rs/cors` for cross-origin browser clients |
| Rate limits | `http.Server` deadlines, `golang.org/x/time/rate` | shared-store limiter for multiple replicas |
| Validation | explicit checks | `go-playground/validator/v10` with `WithRequiredStructEnabled` for shared struct-tag rules |
| Owned HTTP contract | `ogen-go/ogen` from the TypeSpec OpenAPI, pinned as in `toolchain-api` | `oapi-codegen/oapi-codegen/v2` only for a vendored third-party spec |
| OpenAPI runtime adapter | none | `danielgtaylor/huma/v2` for runtime schema validation, checked against the TypeSpec output; never a second source |
| RPC | `connectrpc.com/connect/v2` | `google.golang.org/grpc` for native gRPC infrastructure |
| Protobuf | `google.golang.org/protobuf` | none |
| GraphQL | `99designs/gqlgen` | only when graph-shaped clients justify it |
| WebSockets | `coder/websocket` | `gorilla/websocket` for existing integrations |
| SSE | `net/http` with flushing | a replay layer when resumable delivery is required |
| JWT | `golang-jwt/jwt/v5` | `lestrrat-go/jwx/v3` for JWK/JWE/JWS |
| OAuth/OIDC | `golang.org/x/oauth2`, `coreos/go-oidc/v3` | provider SDK that supplies the needed behavior |
| HTML | `html/template` | `a-h/templ` for typed components |
| HTML sanitization | escape; no rich HTML | `microcosm-cc/bluemonday` for an allowlisted policy |
| Markdown | `yuin/goldmark` | none |
| Email | `wneessen/go-mail` | provider SDK for managed delivery |

- Keep one framework per HTTP surface. Reuse the same `net/http` handler on Lambda through Web Adapter or an `aws-lambda-go` HTTP adapter.
- Put telemetry and retries in shared client transports, not in each handler.
- Pin the Protobuf compiler and plugins together; use Buf's `v2` config. Workflow is in `toolchain-api`.

## Data

| Concern | Default | Use instead when |
| --- | --- | --- |
| JSON | `encoding/json` | `encoding/json/v2` for new contracts (rejects duplicate names and invalid UTF-8 by default) |
| YAML | `go.yaml.in/yaml/v3` | `goccy/go-yaml` for parser/error tooling |
| TOML | `pelletier/go-toml/v2` | `BurntSushi/toml` for existing code |
| CSV | `encoding/csv` | none |
| PostgreSQL | `jackc/pgx/v5` (`pgxpool`) plus `sqlc-dev/sqlc` | `database/sql` for a portable driver API |
| ORM | none; SQL and generated queries | `gorm`, `ent` or `uptrace/bun` for a named capability |
| Migrations | `pressly/goose/v3` | `golang-migrate/migrate/v4` for its drivers; `ariga.io/atlas` for declarative planning |
| Valkey | `valkey-io/valkey-go` | `redis/go-redis/v9` for Redis; GLIDE for cross-language AWS behavior |
| In-process cache | map plus mutex, or `sync.Map` | `maypok86/otter/v2` for eviction |
| Search | SQL search | `opensearch-go/v4` or `go-elasticsearch` matched to the server |
| Vectors | `pgvector/pgvector-go` | dedicated vector service for measured scale |
| Object storage | AWS SDK v2 S3 client | `feature/s3/transfermanager` for multipart; `gocloud.dev/blob` for real provider portability |

- Bound decode size, depth, record count and decompression. Validate external data before domain construction.
- Keep transactions and conditional writes explicit. Test rollback, pagination and pool exhaustion against real infrastructure.

## Messaging

| Concern | Default | Use instead when |
| --- | --- | --- |
| In-process work | `context`, channels, bounded goroutines | a durable queue when accepted work must survive termination |
| PostgreSQL jobs | `riverqueue/river` | `hibiken/asynq` for Redis queues |
| Durable workflows | `go.temporal.io/sdk` | `aws-durable-execution-sdk-go` for Lambda replay; Step Functions across services |
| Periodic work | `time.Ticker` | `robfig/cron/v3` for cron expressions; a managed scheduler invoking an idempotent worker for durable schedules |
| Kafka | `twmb/franz-go` | `IBM/sarama` for existing systems; `confluent-kafka-go/v2` for librdkafka |
| NATS | `nats.go` with the `jetstream` API for durable consumers | core NATS for transient pub/sub |
| AWS publishing | SDK v2 SQS, SNS, EventBridge clients | existing framework adapter |
| SQS worker | SDK polling with cancellation and visibility renewal | Lambda event-source mapping for managed polling |
| Idempotency | database unique keys, or DynamoDB conditional writes | downstream idempotency token |

- Scope deduplication to principal and operation with expiry. TTL is cleanup, not exclusive ownership.
- Acknowledge after the durable effect succeeds. Test poison records, redelivery, shutdown and FIFO ordering.
- Extract trace context on consume, inject on publish. Use an outbox when a database write and an event must agree.
- Bound retries with jitter and a dead-letter path.

## Observability

| Concern | Default | Use instead when |
| --- | --- | --- |
| Logging | `log/slog` with `JSONHandler` | existing `zap` or `zerolog`; `lmittmann/tint` for development |
| Log/trace correlation | context-aware slog calls and a handler adding `trace_id`/`span_id` | `contrib/bridges/otelslog` to export OTel logs |
| SDK | `go.opentelemetry.io/otel`, providers initialized once at process entry | existing approved bootstrap package |
| Export | `otlptracehttp` and `otlpmetrichttp`, explicit `http/protobuf` to a Collector | OTLP gRPC for deployment constraints; `contrib/exporters/autoexport` for environment-selected exporters |
| HTTP | `contrib/instrumentation/net/http/otelhttp` on handler and shared client transport | framework instrumentation with equivalent coverage |
| Metrics | OTel metrics | `prometheus/client_golang` for Prometheus-native scrape services |
| Telemetry tests | `otel/sdk/trace/tracetest` with isolated providers | none |

- Set `service.name`, `service.version` and `deployment.environment.name`; configure sampling and propagation explicitly.
- Batch in production; flush and shut down with a bounded context at service or CLI exit. Lambda flushes at invocation end, no provider shutdown.
- Name spans by route or operation, bound metric dimensions, record errors once.
- Structured stdout plus platform collection suffices when OTLP logs are not required. Do not ship logs twice.
- Shared checklist: `quality-code-design` (`telemetry.md`, `middleware.md`).

## Runtime

| Concern | Default | Use instead when |
| --- | --- | --- |
| Go version | Go `1.27` | a supported older line when the project requires it |
| Build | Go modules and native tools | project build orchestration for real multi-step needs |
| Container | `CGO_ENABLED=0` binary on a digest-pinned nonroot distroless/static image | a compatible base image for CGO workloads |
| CPU and memory | container-aware runtime plus explicit `GOMEMLIMIT` | `uber-go/automaxprocs` for older runtimes |
| Shutdown | `signal.NotifyContext`, then `http.Server.Shutdown` on a new bounded context | worker/connection drain hooks |
| Binary releases | `goreleaser/goreleaser/v2` | `google/ko` for plain Go container builds |
| HTTP client | shared `net/http.Client`, explicit deadlines, closed bodies | `hashicorp/go-retryablehttp` for needed retries |
| Retry | SDK-native retries or a bounded explicit policy | `cenkalti/backoff/v5` for reusable backoff |
| Concurrency | `context`, channels, `sync`, `sync.WaitGroup.Go` | `golang.org/x/sync/errgroup` for cancellation and errors |
| Errors | `fmt` wrapping, `errors.Is`, `As`, `AsType`, `Join` | `cockroachdb/errors` for stack/redaction needs |
| IDs | `uuid` (v4/v7) | `google/uuid` on older toolchains; `oklog/ulid/v2` for ULID contracts |
| Feature flags | `open-feature/go-sdk`; flags.yaml via contrib `providers/flagd` | SSM: contrib `providers/aws-ssm`; AppConfig: `Arthur1/openfeature-provider-go-aws-appconfig`, Agent only. Ask before writing a missing provider; see `quality-code-design` (`feature-flags.md`) |
| Dependency injection | manual constructor wiring | `go.uber.org/fx` for lifecycle/container |
| Formatting | native formatter plus configured `golangci-lint` | `gofumpt` for a stricter team style |

- Pin toolchains, native dependencies and build inputs. Test the actual deployment architecture and image.
- Commands: `lang-go-packaging`, `lang-go-quality`, `lang-go-testing`, `lang-go-profiling`.

## Security

| Concern | Default | Use instead when |
| --- | --- | --- |
| Crypto, randomness, TLS | `crypto`, `crypto/rand`, `crypto/tls` | `golang.org/x/crypto` for an approved algorithm the standard library lacks |
| Passwords | `golang.org/x/crypto/argon2` (Argon2id) | `bcrypt` for compatibility (72-byte input limit) |
| JWT, OAuth/OIDC | as in Services | none |
| Filesystem containment | `os.Root` | process isolation for stronger threat models |
| SSRF | restricted `net/http.Transport`/dialer plus a destination policy on the dialed IP | an egress proxy |
| CSRF | `net/http.CrossOriginProtection` | `gorilla/csrf` for synchronizer tokens |
| Security headers | explicit `net/http` headers | `unrolled/secure` for shared middleware |
| Secret scanning | offline `Betterleaks` or `Gitleaks` on changed content | `TruffleHog` for history and verification scans |
| SBOM | `CycloneDX/cyclonedx-gomod` | `Syft` for images and artifacts |
| Container scan | `Grype` plus `Syft` when images ship | `Trivy` only with artifact and action review |
| Workflow security | `actionlint`, `zizmor`, `pinact` | Scorecard for repository posture |
| Dependency updater | one tool, `Renovate` | none |

- Authorize tenant, object, action and field in the domain boundary, not only at the gateway. Bound bodies, queries, concurrency and outbound waits.
- Pin scanner artifacts in CI. Suppressions carry an owner, a rationale and an expiry.
- SAST, dependency audit, dead code and duplication: [quality.md](quality.md). Commands: `lang-go-quality`.

## AI

| Concern | Default | Use instead when |
| --- | --- | --- |
| MCP | `modelcontextprotocol/go-sdk`; stdio locally, Streamable HTTP remotely | `mark3labs/mcp-go` for an existing integration |
| OpenAI | `openai/openai-go/v3` | existing framework integration |
| Anthropic | `anthropics/anthropic-sdk-go/v2` | none |
| Bedrock | SDK v2 `service/bedrockruntime` Converse | none |
| Orchestration | direct SDK calls and explicit application workflow | `firebase/genkit/go` or `cloudwego/eino` for a flow or graph requirement |

- Keep prompts and completions out of logs and traces unless approved.
- Treat tool arguments and results as untrusted. Authorize each operation; set deadlines, concurrency and output-size limits.
- On stdio, stdout is the protocol channel: log to stderr.

## CLI

| Concern | Default | Use instead when |
| --- | --- | --- |
| Small CLI | `flag`, `fmt`, `os` | `spf13/cobra` for command trees and completions |
| Struct-based flags | none | `alecthomas/kong` or `urfave/cli/v3` |
| Prompts, TUI | noninteractive flags | `charm.land/huh/v2` for forms; `charm.land/bubbletea/v2` for a stateful TUI |
| Output | `fmt`, `encoding/json`, `text/tabwriter`; JSON on stdout, diagnostics on stderr | `charm.land/lipgloss/v2` for styling |
| Config | `os.LookupEnv` into typed immutable structs | `knadh/koanf/v2` for layered files/env/flags; `spf13/viper` for existing Cobra code |

- Define and test config precedence; parse once, validate, freeze. Keep secrets out of diagnostics.
- Support noninteractive runs, cancellation and sensible exit status. Flush telemetry on exit.

## AWS

Service-client choices, Lambda patterns and deployment constraints are in the `aws-guidance` skill (`service-clients.md`, `lambda.md`). Go-specific choices:

- SDK: `aws-sdk-go-v2`; service modules are pinned independently of the root module.
- Lambda: `aws-lambda-go` as a thin adapter on `provided.al2023`. Parse, call a business function, serialize; initialize clients outside the handler.
- HTTP on Lambda: the same `net/http` handler through `aws-lambda-go-api-proxy/httpadapter` or Web Adapter.
- Tracing: OTel SDK, contrib `otellambda`, collector extension pinned in IaC. No new X-Ray SDK dependency.
- Powertools: no official Go distribution; use slog, OTel and the SDK.
- Enable `ReportBatchItemFailures` in IaC; test poison records and FIFO ordering.
- DynamoDB: SDK `attributevalue` and `expression`; `guregu/dynamo/v2` for fluent queries.
- Postgres on RDS: `pgxpool` with SDK `feature/rds/auth` for IAM. OpenSearch: `opensearch-go/v4` with the AWS signer. MSK: `franz-go` with `aws-msk-iam-sasl-signer-go`.
