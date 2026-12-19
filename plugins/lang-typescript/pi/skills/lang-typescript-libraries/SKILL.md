---
name: lang-typescript-libraries
description: Compare TypeScript libraries before writing code for services, data, AWS, telemetry, AI, CLI, testing or security.
---

# TypeScript library standards

## How to use

- Keep the project's existing choice unless the task is a migration. Prefer its code, the standard library and framework features before adding a package.
- Otherwise use the default below, or in [defaults.md](references/defaults.md). Use an alternative only for its listed condition.
- A departure from both needs a named gap; report the departure and why.
- A dependency the request did not name needs approval, even when this guide lists it. Commit the lockfile. A registry `latest` tag can point to a prerelease.
- Use `toolchain-api` for API style and contracts, `quality-code-design`'s `middleware.md` and `telemetry.md` for shared design rules, and `aws-guidance` for Lambda.
- Commands belong in `lang-typescript-quality` and `lang-typescript-testing`.

## Default stack

| Concern | Default | Notes |
| --- | --- | --- |
| Runtime | Node LTS; Bun for Bun projects | Check deployment support. |
| HTTP APIs | `hono` | Same app on Lambda and in Node/Bun containers. Never wrap Hono in Middy. RPC uses Connect. |
| Existing HTTP service | Keep its framework | A new Fastify or Elysia service is a departure to report. |
| Schemas | `zod` | Validate at trust boundaries. |
| Contract types | Zod schemas generated from TypeSpec | Never hand-write a contract type. Rules in `toolchain-api`. |
| RPC | `@connectrpc/connect` | `@orpc/server` when both ends are TypeScript and no protobuf is wanted. |
| Auth tokens | `jose` | Verify issuer, audience and algorithms, not just the signature. |
| SQL | `drizzle-orm` | `kysely` for SQL-oriented building. |
| Jobs | `bullmq` | `pg-boss` when PostgreSQL is the durable store. |
| Logging | `pino` | Powertools Logger on Lambda events. |
| Telemetry | `@opentelemetry/sdk-node`, OTLP | Initialize before application imports. |
| Tests | `bun test` on Bun projects, Vitest otherwise | One runner per project. Tables: [testing.md](references/testing.md). |
| Lint, format, types | `@biomejs/biome`, `typescript` | ESLint only for a named gap; `tsdown` for new libraries. Tables: [quality.md](references/quality.md). |

## References

| File | Covers |
| --- | --- |
| [defaults.md](references/defaults.md) | Defaults for services, data, messaging, observability, AWS, AI, CLI, runtime and security. |
| [testing.md](references/testing.md) | Test runner, property, fuzz, mutation, coverage and boundary verification. |
| [quality.md](references/quality.md) | Lint, format, types, audit, dead code, complexity, API breaks and docs. |
