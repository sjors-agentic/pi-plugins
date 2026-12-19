---
name: lang-go-libraries
description: Compare Go libraries before writing code for web, data, AWS, messaging, telemetry, CLI, testing or security.
---

# Go libraries

## How to use

- Keep the project's existing choice unless the task is a migration. Reuse order: existing code, standard library, framework features, listed dependency.
- Otherwise use the default below. An alternative needs its listed condition; a departure from both needs a named gap. Report the choice and reason.
- Read the relevant section of [defaults.md](references/defaults.md) before designing or writing code.
- A dependency the request did not name needs approval, even when listed here.
- Use `toolchain-api` for API style, contracts and API test tools. Use `aws-guidance` for Lambda and AWS decisions. Use `lang-go-quality` and `lang-go-testing` for commands.
- Go design (consumer-owned interfaces, no `utils` package) is the `quality-code-design` skill's `go.md` reference.

## Default stack

| Concern | Default | Notes |
| --- | --- | --- |
| Runtime | Go `1.27` | A supported older line when the project requires it. |
| HTTP | `net/http`, `http.ServeMux` | `chi` only for groups and route-local middleware. |
| Validation | Explicit domain checks | `go-playground/validator/v10` for shared struct tags. |
| Owned HTTP contract | `ogen-go/ogen` from the TypeSpec OpenAPI, pinned as in `toolchain-api` | Never a hand-written contract struct. `oapi-codegen/v2` only for a vendored third-party spec; `huma/v2` is a runtime adapter, never a source. |
| RPC | `connectrpc.com/connect/v2` | `google.golang.org/grpc` for established gRPC infrastructure. |
| GraphQL | `99designs/gqlgen` | Only when graph-shaped clients justify it. |
| PostgreSQL | `jackc/pgx/v5` plus `sqlc-dev/sqlc` | Keep SQL explicit. |
| Migrations | `pressly/goose/v3` | SQL migrations; never migrate per request. |
| Valkey | `valkey-io/valkey-go` | `redis/go-redis/v9` for existing Redis code. |
| Background jobs | `riverqueue/river` | PostgreSQL-backed durable jobs. |
| Workflows | `go.temporal.io/sdk` | Only for durable orchestration. |
| Kafka | `twmb/franz-go` | AWS IAM signer for MSK. |
| Logging | `log/slog` JSON handler | Enrich from request context. |
| Telemetry | `go.opentelemetry.io/otel` over OTLP | Explicit bootstrap and bounded shutdown. |
| HTTP instrumentation | `otelhttp` | Server and shared client transport. |
| AWS | `aws-sdk-go-v2` | Service modules pinned independently. |
| Lambda | `aws-lambda-go` on `provided.al2023` | Thin adapters; no official Go Powertools. |
| MCP | `modelcontextprotocol/go-sdk` | Official SDK. |
| LLM calls | `openai/openai-go/v3` or `anthropics/anthropic-sdk-go/v2` | Provider SDK, not an orchestration framework. |
| CLI | `flag` | `spf13/cobra` for command trees. |
| Configuration | `os.LookupEnv` into typed structs | `knadh/koanf/v2` for layered sources. |
| Database integration tests | `testcontainers-go` | Real database behavior. |
| Dependency security | `govulncheck` | Reachability-aware; add artifact SCA. |
| Rules or expressions | `cel.dev/cel-go` | Set environment options explicitly. See `business-rules-guide`. |

## References

| File | Covers |
| --- | --- |
| [defaults.md](references/defaults.md) | Defaults by topic: services, data, messaging, observability, runtime, security, AI, CLI, AWS. |
| [testing.md](references/testing.md) | Behavioral and performance testing. |
| [quality.md](references/quality.md) | Lint, analysis, audit, API-break and docs tools. |
