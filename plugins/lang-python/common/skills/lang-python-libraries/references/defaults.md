# Python defaults by topic

Use the default unless the condition in the last column applies. Keep the project's existing choice unless the task is a migration.

## Services

| Concern | Default | Use instead when |
| --- | --- | --- |
| Typed APIs | `fastapi` | `starlette` for a minimal ASGI layer |
| Full-stack web | `Django` | Admin, sessions, auth and ORM are required |
| ASGI server | `uvicorn`, one process per container | `gunicorn` with `uvicorn-worker` for host-managed multiprocess |
| Middleware | Pure ASGI | `Depends` for route-specific authorization |
| Validation | `pydantic` via the framework | |
| HTTP client | `httpx`, reused, with an explicit timeout | `requests` for synchronous compatibility |
| Schema-first | `openapi-python-client` for clients, `datamodel-code-generator` for models | |
| gRPC | `grpcio` with generated protobuf bindings | |
| GraphQL | `strawberry-graphql` | `ariadne` for schema-first |
| WebSockets / SSE | Framework WebSockets, `sse-starlette` | |
| JWT / OAuth | `PyJWT`, `Authlib` for OAuth/OIDC | |
| Templates / HTML | `Jinja2` with autoescape, `nh3` for accepted HTML | |

- Never use `BaseHTTPMiddleware` for infrastructure: it blocks upward `contextvars` propagation.
- One framework per HTTP surface: FastAPI for services that also run outside Lambda, Powertools Event Handler for Lambda-only HTTP. Never stack both.

## Data

| Concern | Default | Use instead when |
| --- | --- | --- |
| Boundary models | `pydantic`; internal records use `dataclasses` | |
| Relational | `SQLAlchemy` with `psycopg`, `Alembic` migrations | Django ORM inside Django |
| Redis / Valkey | `redis` | `valkey` for a Valkey-specific stack |
| Object storage | `boto3` | `fsspec`/`s3fs` for filesystem consumers |
| DataFrames | `polars` | `pandas` for its ecosystem or notebooks |
| Analytical SQL | `duckdb` | |
| YAML / TOML | `PyYAML` `safe_load`, `tomllib` | `tomlkit` to preserve comments when editing |
| Local memoization | `functools.cache` | `cachetools` for TTL |

## Messaging and jobs

| Concern | Default | Use instead when |
| --- | --- | --- |
| Jobs | `dramatiq` | `celery` for its scheduling and workflow ecosystem |
| Durable workflows | `temporalio` | |
| Scheduling | Platform scheduler dispatching durable jobs | `APScheduler` for in-process schedules |
| Kafka | `confluent-kafka` | `aiokafka` for asyncio integration |
| SQS / SNS / EventBridge | `boto3` | `aiobotocore` for async I/O |
| Idempotency | Queue or framework policy; Powertools Idempotency on Lambda | Database constraints with stable business keys elsewhere |

## Observability

| Concern | Default | Use instead when |
| --- | --- | --- |
| Library logging | `logging`, no global handler config | |
| Service logging | `logging` plus `structlog` JSON | |
| Lambda logging | Powertools `Logger` | |
| Tracing and metrics | `opentelemetry-api`/`-sdk`, OTLP to a Collector | Library code depends on the API only |
| Metrics on Lambda | Powertools EMF `Metrics` | |
| Telemetry tests | `InMemorySpanExporter` | |

- Logs are Development status in the Python OTel SDK; traces and metrics are Stable. Keep structured stdout for logs unless an OTLP log pipeline is intended.

## AWS

- `boto3`, clients created outside the handler and reused. `aioboto3` or `aiobotocore` only for async I/O.
- Lambda: Powertools `Logger` and `Metrics` (EMF), thin handlers, ADOT layer for traces, never Powertools `Tracer`.
- ASGI app on Lambda: `mangum`, or Lambda Web Adapter when a port-listening server is wanted.
- Powertools utilities (`Parser`, `Idempotency`, `Batch Processing`, `Parameters`) before hand-written equivalents. Declare `ReportBatchItemFailures` in IaC when using Batch Processing.
- Runtime, layers, IAM and infrastructure belong to the `aws-guidance` skill.

## CLI and configuration

| Concern | Default | Use instead when |
| --- | --- | --- |
| Commands | `typer` | `argparse` for dependency-free tools |
| Human output | `rich`, never on machine-readable stdout | |
| Prompts / TUI | `prompt_toolkit` / `textual` | |
| Settings | `pydantic-settings`, validated at startup | |
| Config files | `tomllib` | `tomlkit` to retain comments |

## AI

| Concern | Default | Use instead when |
| --- | --- | --- |
| MCP | `mcp` | `fastmcp` for richer composition and auth |
| LLM calls | `anthropic` or `openai` | `boto3` Converse for Bedrock |
| Typed agents | Vendor SDK | `pydantic-ai` when typed outputs and dependencies are required |
| GenAI telemetry | Manual spans with OTLP | |

## Security

| Concern | Default | Use instead when |
| --- | --- | --- |
| Crypto | `cryptography` | |
| Passwords | `pwdlib` with `argon2-cffi` | |
| JWT | `PyJWT` with explicit algorithm, issuer and audience | `joserfc` for broader JOSE |
| Secrets | Deployment secret store, `pydantic-settings` for validated settings | Powertools Parameters on AWS |
| SSRF | Destination policy with address checks and redirect controls | Dedicated fetch proxy for arbitrary URLs |
| Secret scanning | `gitleaks` hooks | `trufflehog` for history scans |
| Workflows | `zizmor`, `actionlint`, `pinact` | |

## Runtime

| Concern | Default | Use instead when |
| --- | --- | --- |
| Python | `3.14`, conventional GIL build | `3.15` once wheels and dependencies pass tests |
| Packaging | `uv`, `uv_build` for pure-Python packages | Existing backend for compiled extensions |
| Container base | `python:3.14-slim`, explicit distro and digest | Distroless after ABI tests |
| Container build | `uv`, locked dependency-first stages, nonroot runtime | |
| Shutdown | Exec-form entrypoint, framework lifespan, owned task groups | |
| Retries | `stamina`, bounded, only for safe operations | `tenacity` for custom policy |
| Async | `asyncio.TaskGroup` | `anyio` for library portability |
| Time / IDs | Aware `datetime` with `zoneinfo`; `uuid.uuid7` | UUIDv4 when the ID must not disclose time |
| Docs / releases | `Sphinx`; `towncrier` fragments, PyPI Trusted Publishing | |
| Feature flags | `openfeature-sdk` | |
| Rules / expressions | `cel-expr-python`, exact pin (`business-rules-guide`) | |
| Lint and types | `ruff` with `pyright` or `mypy` (`lang-python-quality`) | |
