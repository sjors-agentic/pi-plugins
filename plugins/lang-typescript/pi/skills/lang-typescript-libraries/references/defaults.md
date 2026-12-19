# TypeScript defaults by topic

The owner's picks. Keep the project's existing choice unless the task is a migration. Test native add-ons and instrumentation on the runtime you deploy (Node or Bun).

## Services and HTTP

| Concern | Default | Use instead when |
| --- | --- | --- |
| HTTP API | `hono` | The service already runs `fastify`, `express`, `koa` or Nest: keep it. |
| Lambda HTTP | `hono` with `@hono/aws-lambda`; never wrap Hono in Middy | Web Functions: a native Hono server. |
| Validation | `zod` at trust boundaries | `zod/mini` for bundle size; `valibot` or `typebox` for modular or JSON Schema-first needs. |
| OpenAPI | Route schemas are the Zod schemas generated from TypeSpec (`@hey-api/openapi-ts`); `@hono/zod-openapi` emits a document that is only a drift check against the committed TypeSpec output | `@fastify/swagger` on Fastify. Contract rules: `toolchain-api`. |
| API clients | `openapi-typescript` | `orval` for query hooks. |
| RPC | `@connectrpc/connect` on its own route prefix or port | Both ends TypeScript and no protobuf: `@orpc/server` with `@orpc/contract`. Existing tRPC stays. Native gRPC: `@grpc/grpc-js`. |
| GraphQL | `graphql-yoga`, only when GraphQL is the chosen style | `@apollo/server` for GraphOS. |
| Streaming | Hono SSE; `ws` on Node | Bun: native server sockets. |
| Auth tokens | `jose`: verify issuer, audience and algorithms | Cognito: `aws-jwt-verify`. |
| App sessions and OAuth | `better-auth` | Existing Auth.js. |
| HTML sanitizing | `sanitize-html` on the server, `dompurify` in the browser | None. |
| Templates, Markdown | Hono JSX; `markdown-it` | `marked` for direct rendering. |
| PDF, images, email | `playwright` for HTML to PDF; `sharp`; `nodemailer` or `@aws-sdk/client-sesv2` | `pdf-lib` to modify existing PDFs. |

## Data and storage

| Concern | Default | Use instead when |
| --- | --- | --- |
| SQL access | `drizzle-orm` with `drizzle-kit` migrations | `kysely` for typed SQL; `prisma` for a generated client. One migration owner per schema. |
| PostgreSQL | `pg` with a bounded pool | Bun-only: Bun SQL. |
| SQLite | `bun:sqlite` on Bun; `better-sqlite3` on Node | None. |
| Redis, Valkey | `redis` | `ioredis` where BullMQ needs it; `@valkey/valkey-glide` for ElastiCache IAM or cluster. |
| Local cache | `lru-cache`, bounded by size and TTL | `keyv` for a shared cache interface. |
| YAML, TOML, CSV | `yaml`; `smol-toml`; `csv-parse` | `papaparse` in the browser. |
| Protobuf, Avro | `@bufbuild/protobuf`; `avsc` only when the contract is Avro | None. |
| Search | `@opensearch-project/opensearch` | `@elastic/elasticsearch` for Elasticsearch; PostgreSQL search if it is enough. |
| Vectors | The PostgreSQL vector extension through Drizzle or SQL | An existing vector service. |
| Object storage | `@aws-sdk/client-s3`, `@aws-sdk/lib-storage` for multipart | None. |
| Analytics | `@duckdb/node-api` | `arquero` for JS tables. |

## Messaging and background work

| Concern | Default | Use instead when |
| --- | --- | --- |
| Jobs | `bullmq` | `pg-boss` when PostgreSQL is the durable store. Design rules: `backend-background-jobs`. |
| Workflows | `@temporalio/client` with matching worker packages | An already chosen managed workflow system. |
| In-process schedule | `croner` | Durable or multi-replica schedules: BullMQ job schedulers or EventBridge Scheduler. |
| Kafka | `@confluentinc/kafka-javascript` | `kafkajs` when pure JS is required. |
| RabbitMQ, NATS | `rabbitmq-client`; `@nats-io/transport-node` | `amqplib` for low-level control. |
| SQS, SNS, EventBridge | AWS SDK clients; Lambda event-source mapping with Powertools Batch | `sqs-consumer` for a long-running poller. |
| Events | `cloudevents` when the contract is CloudEvents | None. |

## Observability

| Concern | Default | Use instead when |
| --- | --- | --- |
| Logging | `pino`: JSON, child loggers, redaction | Lambda events: Powertools Logger. CLI output: `consola`. |
| Telemetry | `@opentelemetry/sdk-node` exporting OTLP `http/protobuf` through a collector (`@opentelemetry/exporter-trace-otlp-proto`) | OTLP/gRPC if the infrastructure requires it. |
| Initialization | Before any application import: `--import` on Node, `--preload` on Bun | None. |
| Instrumentation | `@opentelemetry/auto-instrumentations-node` narrowed to the integrations used | Explicit instrumentation packages. |
| Trace/log correlation | `@opentelemetry/instrumentation-pino` | None. |
| Lambda | The ADOT layer; Powertools Metrics for EMF | Manual OTel SDK if the layer does not fit. |

Follow `toolchain-quality-observability` and `quality-code-design`'s `telemetry.md`.

## AWS

Service-client and Lambda choices live in the `aws-guidance` skill. TypeScript-specific picks:

- SDK: modular `@aws-sdk/client-*`, packaged with the function. Never the v2 `aws-sdk`.
- Handlers: parse, call a testable function, serialize. Create clients outside the handler.
- Event utilities: Powertools (`logger`, `metrics`, `batch`, `idempotency`, `parameters`, `parser`). Enable `ReportBatchItemFailures` for SQS, DynamoDB and Kinesis.
- DynamoDB: `@aws-sdk/lib-dynamodb`; `electrodb` for single-table access patterns.
- Tests: `aws-sdk-client-mock` at SDK boundaries; a deployed smoke test for IAM and event sources.

## AI and MCP

| Concern | Default | Use instead when |
| --- | --- | --- |
| MCP | `@modelcontextprotocol/server` and `@modelcontextprotocol/client`; stdio locally, Streamable HTTP remotely | An existing `@modelcontextprotocol/sdk` integration stays until migrated. |
| LLM calls | `ai` with its provider packages | `openai` or `@anthropic-ai/sdk` when the native API is needed. |
| Bedrock | AWS SDK Converse | `@ai-sdk/amazon-bedrock` under `ai`. |
| Agents | A plain tool loop | A framework only for a named need. |

Validate tool arguments and outputs, and keep prompts and completions out of telemetry by default.

## CLI and configuration

| Concern | Default | Use instead when |
| --- | --- | --- |
| Arguments | `commander` | Tiny CLI: `node:util` `parseArgs`. |
| Prompts | `@clack/prompts`; flags only in automation | None. |
| Settings | `zod` validated once at startup | `@t3-oss/env-core` for server/client env split. |
| Env files | Node env-file support; Bun's built-in loading | `dotenv` for an existing loader. |

JSON goes to stdout and diagnostics to stderr. Never print setting values.

## Runtime and build

| Concern | Default | Use instead when |
| --- | --- | --- |
| Runtime | Node LTS; Bun on Bun projects | None. |
| Library build | `tsdown` | The existing build tool; Bun bundler for Bun-only output. |
| App build | The framework's tool; `vite` for web apps | `esbuild` for a direct bundle. |
| Monorepo | Package-manager workspaces | `turbo` or `nx` for task caching. |
| HTTP client | Native `fetch` with `AbortSignal` | `undici` for Node pooling; `ky` for hooks. |
| Retry, limits | SDK retry first; `p-retry`; `p-limit` | `cockatiel` for retry plus circuit breaker. |
| Errors | `Error` with `cause`; discriminated results | `neverthrow` for result composition. |
| Dates | Native `Date`/`Intl`; `Temporal` where the runtime ships it | `date-fns`. |
| IDs | `crypto.randomUUID()` | `uuid` for variants; `nanoid` for compact IDs. |
| Feature flags | `@openfeature/server-sdk` with an injected provider; see `quality-code-design`'s `feature-flags.md` | None. |
| Rules or expressions | `@bufbuild/cel`; see `business-rules-guide` | None. |
| Containers | Official Node or Bun image, pinned by digest, multi-stage | None. |
| Shutdown | Stop intake, drain, close pools, flush telemetry | None. |

## Security

| Concern | Default | Use instead when |
| --- | --- | --- |
| Crypto | Web Crypto or `node:crypto` | None. |
| Password hashing | `@node-rs/argon2` (Argon2id) | Bun-only: `Bun.password`. |
| Secrets | The platform secret store; Powertools Parameters on Lambda; see `project-secrets` | None. |
| SSRF | URL allowlist plus an egress policy; validate redirects and resolved addresses | None. |
| Secret scanning | `betterleaks` or `gitleaks` in a changed-content hook | `trufflehog` for history scans. |
| SBOM | `@cyclonedx/cyclonedx-npm` | `syft` for images and Bun projects. |
| Dependency updates | One updater: `renovate` or Dependabot | None. |
| Workflow lint | `zizmor` and `actionlint`; see `ci-github-actions` | None. |
| Provenance | npm provenance with OIDC trusted publishing | None. |

Lint, SAST, audit and dead-code tools: [quality.md](quality.md).

## Testing

Test runner: `bun test` on Bun projects, Vitest otherwise, one per project. Everything else: [testing.md](testing.md).
