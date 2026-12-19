---
name: lang-python-libraries
description: Compare Python libraries before writing code for services, data, AWS, MCP, telemetry, CLI, testing or security.
---

# Python libraries

- Keep the project's existing choice unless the task is a migration. Prefer repository code, the standard library, framework features, then a listed library.
- Otherwise use the default. Choose an alternative only for its listed condition. A departure needs a named gap; report the choice and reason. A dependency the request did not name needs approval, even when listed here.
- Pin application additions and lock transitive dependencies; libraries declare tested ranges.
- Load `toolchain-api` for API style and contracts, `quality-code-design` (`middleware.md`, `telemetry.md`) for shared design rules, `lang-python-quality` and `lang-python-testing` for check commands, `aws-guidance` for Lambda runtime, layers and infrastructure.
- One framework per HTTP surface: FastAPI for services that also run outside Lambda, Powertools Event Handler for Lambda-only HTTP. Never stack both.

## Default stack

| Concern | Default |
| --- | --- |
| Runtime | Python `3.14`, conventional GIL build |
| Packaging | `uv`, locked applications, workspaces for monorepos |
| API service | `fastapi` with `uvicorn` |
| Boundary validation | `pydantic`; internal records use `dataclasses` |
| Settings | `pydantic-settings`, validated once at startup |
| HTTP client | `httpx`, reused, explicit timeout |
| TypeSpec-sourced models | `datamodel-code-generator`, pinned exactly per `toolchain-api`, from the normalized JSON Schema, `--use-missing-sentinel`. A contract type comes from TypeSpec, never hand-written. Keep pydantic's default regex engine |
| Persistence | `SQLAlchemy`, `psycopg`, `Alembic` |
| Jobs | `dramatiq`; durable workflows `temporalio` |
| Logs | `logging` plus `structlog`; libraries use `logging` only |
| Telemetry | OpenTelemetry API and SDK, OTLP to a Collector |
| AWS / Lambda | `boto3`, Powertools `Logger` and `Metrics`, ADOT traces, no `Tracer` |
| MCP / LLM | `mcp`; `anthropic` or `openai` before any agent framework |
| CLI | `typer` and `rich`; `argparse` for dependency-free tools |
| Tests | `pytest`, `hypothesis`, `coverage` |
| Auth / crypto | `PyJWT`, `pwdlib` (Argon2), `cryptography` |
| Lint / types | `ruff`, `pyright` or `mypy` |
| Rules or expressions | `cel-expr-python`, exact version pin (see `business-rules-guide`) |
| Feature flags | `openfeature-sdk`, safe fallback |

## References

| File | Covers |
| --- | --- |
| [defaults.md](references/defaults.md) | Defaults by topic: services, data, messaging, observability, AWS, CLI, AI, security, runtime |
| [testing.md](references/testing.md) | Test runner, property, fuzz, mutation, snapshot, coverage, integration, contract and load tests |
| [quality.md](references/quality.md) | Lint, format, types, SAST, dependency audit, dead code, complexity, API breaks and docs |
