---
name: toolchain-api
description: Use when choosing or designing an API (REST/OpenAPI, gRPC, Connect, GraphQL, events, webhooks, MCP) or its tests.
metadata:
  opencode/autoinvoke: false
---

# API standards

Frameworks and generators per language: `lang-<language>-libraries` (`services.md`). Wire-contract hygiene: `quality-code-design`'s `contracts.md`. Pact, Schemathesis, Hurl, k6: `toolchain-languages`' [shared-tools.md](../toolchain-languages/references/shared-tools.md).

## Pick the style

First match wins:

1. Tools for AI agents: MCP (stdio locally, Streamable HTTP remotely). Pin the SDK and protocol version.
2. Durable events: a broker described with AsyncAPI 3 and a CloudEvents envelope. Partner callbacks: HTTP POST following Standard Webhooks.
3. Server push to browsers: SSE. Bidirectional browser traffic: WebSockets.
4. RPC where you own both ends and calls are actions: Connect (`.proto` source). oRPC when both ends are TypeScript and no `.proto` is wanted. Native gRPC only when existing gRPC infrastructure or a missing Connect library requires it.
5. Client-shaped graph reads: GraphQL.
6. Everything else, and every public or partner API: HTTP+JSON with OpenAPI.

Gotchas:

- A Connect server also answers gRPC and gRPC-Web on one port, so Connect-first does not block gRPC clients. Browsers call it directly; bidirectional streaming needs HTTP/2. It gives up resource URLs and HTTP caching: OpenAPI at the public edge, Connect for first-party clients is a common split.
- Connect validates nothing by itself. Protovalidate carries value limits; `buf breaking` does not see a lowered maximum. Python, Kotlin and Rust Connect libraries are pre-1.0: add integration tests.
- In one TypeScript service, Hono (HTTP) and Connect (RPC) stay separate surfaces on separate prefixes or ports. Share token verification, logging and error policy as plain functions.
- AsyncAPI 3 parses draft-07 payload schemas. For a TypeSpec-emitted 2020-12 schema, commit a parser fixture (pinned `@asyncapi/parser`) for the exact artifact each channel references. A direct `$ref` into the emitted bundle failed with `invalid-ref`; the normalized copy (refs rewritten to `#/$defs`) parsed.
- Adopt a newer spec version only after every generator, linter and docs tool passes fixtures.

## Own the contract

- One authoritative contract per API or format; generate the rest reproducibly, never hand-edit generated output.
- Author every serialized or published contract you own in TypeSpec: `@typespec/http` + `@typespec/openapi3` for HTTP APIs, `@typespec/json-schema` for config, file and record formats, CLI/tool JSON, event payloads and MCP tool schemas. Native sources stay: `.proto` (Buf v2) for protobuf/gRPC/Connect, SDL for GraphQL, AsyncAPI for channels (referencing the emitted payload schemas), the published file for a third-party contract. Models are closed by default.
- `tspconfig.yaml`: `openapi-versions: ["3.2.0"]` (default is 3.0.0) and `seal-object-schemas: true` under both `@typespec/openapi3` and `@typespec/json-schema`. Pin the compiler and its emitters to one version.
- If a generator fails on 3.2.0, keep the published 3.2.0 file in place and emit 3.1.0 from a second config (`tspconfig.oa31.yaml`) into a separate input directory such as `build/openapi-3.1/`, feeding only that generator. Never list two versions in one config: the emitter then writes a directory per version and moves the published file.
- Commit emitted files; generate every binding and the docs from the committed files.
- Framework adapters (oRPC, FastAPI, `@hono/zod-openapi`, NestJS, Huma, utoipa, aide) use the types generated from the TypeSpec output as their validators. The OpenAPI a framework derives from its own code is never the published source; a drift check compares it with the committed output.
- Protobuf: Buf v2 config, pinned CLI and plugins, versioned packages (`orders.v1`), deleted field numbers and names reserved. `@typespec/protobuf` is not a source: it drops `@minValue`/`@pattern` and fails `buf lint` `STANDARD`.

## Contract tooling

Pin each exactly (lockfile, `mise.toml`, devDependency) and verify `<tool> --version` in CI.

| Job | Tool |
| --- | --- |
| TypeSpec | `@typespec/compiler`; `tsp-openapi3` imports existing OpenAPI |
| OpenAPI lint, bundle, docs | `@redocly/cli` with a committed `redocly.yaml` (`recommended` plus `operation-description`, `operation-tags`, `info-contact`) |
| JSON Schema lint/validate | Sourcemeta `jsonschema` |
| HTTP breaking changes | `oasdiff` |
| Running-API tests | `schemathesis` (never against production) |
| Zod | `@hey-api/openapi-ts` with `dates: { offset: true }` and a `$resolvers.object` emitting strict objects |
| Pydantic | `datamodel-code-generator --use-missing-sentinel` from normalized JSON Schema |
| Rust | `cargo-typify`, then validate the raw `serde_json::Value` with the `jsonschema` crate before deserializing |
| Go | `ogen` on normalized OpenAPI with `x-ogen-time-format: 2006-01-02T15:04:05.999999999Z07:00` per date-time; `oapi-codegen` only for a vendored third-party spec |
| Protobuf | `buf` (`STANDARD`; `buf breaking --against ".git#ref=${BASE_SHA}"`), Protovalidate |

Gotchas: generators read a normalized copy from an in-house script (`unevaluatedProperties` to `additionalProperties`, bundle refs to `#/$defs`, `const` to one-item `enum`). Zod and Go reject a lowercase `t`/`z` in date-times that Ajv accepts: narrow the contract or record a per-route exception. Do not adopt `typespec-zod`, `@kattebak/typespec-zod-emitter`, `@azure-tools/typespec-rust` or `-go`. A JSON Schema bundle that emits only `$defs` accepts any document: publish a generated entry point (one `@jsonSchema` file per public model, or a root `$ref` wrapper) and run fixtures against the exact published file. Schema-only contracts have no fixture-tested Go or Zod route: validate the raw value against the schema and treat the binding as unverified.

## Required CI gates

Every repo with a TypeSpec source runs these on every PR. HTTP contracts run 1-8 and 10 (9 only for a published standalone schema); schema-only contracts run 1-3 and 7-10.

| # | Gate | Command |
| --- | --- | --- |
| 1 | Format | `tsp format --check "**/*.tsp"` |
| 2 | Compile | `tsp compile . --warn-as-error` |
| 3 | Drift | regenerate all outputs, fail on `git status --porcelain -- <generated dirs>` (`git diff --exit-code` misses untracked files) |
| 4 | OpenAPI lint | `redocly lint <openapi.json>`, plus a script checking every Responses Object key (not `x-*`) is `default`, `1XX`-`5XX` or 100-599 and `jsonSchemaDialect` is an absolute URI (Redocly checks neither) |
| 5 | API docs | `redocly build-docs <openapi.json> -o <docs file>` |
| 6 | Breaking changes | `oasdiff breaking <base> <head> --fail-on ERR --severity-levels oasdiff-severity.txt` |
| 7 | Schema meta | `jsonschema metaschema <schema>`, `jsonschema lint <schema>` |
| 8 | Schema breaking | additive-only gate below, sealed-property check in every dialect |
| 9 | Schema reference docs | one pinned, fixture-tested generator |
| 10 | Conformance | every non-exempt fixture's verdict equals its label in every route |

- Take gate 6's base from an explicit ref CI supplies (`git show <base>:<path>`); a default of `HEAD` compares the tree with itself. `oasdiff` reports `request-property-removed` as a warning that `--fail-on ERR` ignores: commit `oasdiff-severity.txt` with `request-property-removed err`. Keep one isolated mutation per case with its expected exit status.
- Conformance corpus: labelled valid and invalid documents, no score floor (a floor hides a newly accepted invalid payload). Record each exception by route and fixture with its exact expected result; review it in the PR and expire it. Add an isolated negative per constraint and date-time variants (lowercase `t`/`z`, over six fractional digits, offsets).
- The published schema carries every model and field description.

## JSON Schema additive-only gate

Compare each published schema with the base branch and allow only additive change.

- Draft-07: `json-schema-diff` (Atlassian). It ignores `enum`, `const`, `format` and `pattern` changes and passes an optional property added to a sealed model, so the sealed-property rule also runs.
- 2020-12 or any schema with `$id`: no maintained tool. Write a small in-house check with one failing and one passing fixture pair per rule. It fails on a removed property; a narrowed `type`, `enum`, `format`, `pattern` or bound; a newly `required` field; a removed `enum` value; a changed `$id`; any property (even optional) added to a sealed model.
- Sealed means `additionalProperties` or `unevaluatedProperties` is `false` or `{"not": {}}` (what the TypeSpec emitters write; open is `{}`). A check matching only the literal `false` finds no sealed model. Fixture-test against both raw emitter outputs, committed unedited.
- An allow-file lists intentional breaks (schema, rule, reason, new schema version), is reviewed in the PR and expires when the version ships. A deliberate break ships as a new versioned schema.

## Other gates

Gates per style (protobuf, GraphQL, events, webhooks, MCP `tools/list` snapshot, Pact for internal services) are in `toolchain-languages`' shared-tools.md, "Contracts by API style".

- Shared contract across languages: both consume the same generated files (CI regenerates and diffs; vendored copies are byte-compared). One corpus of valid and invalid messages lives with the schemas and each language runs it, with expected outcomes in the corpus, not in a language's tests. A test drives the real SDK of one language through the real host of the other; a mock host proves nothing. Testing side: `quality-testing`'s `shared-contracts.md`.
- JSON-RPC over stdio (LSP, MCP, custom hosts; Schemathesis and Pact do not cover it): a scripted peer starts the real process, plus a committed frame corpus (partial, split, oversized and invalid-UTF-8 frames, unknown method `-32601`, invalid params `-32602`, invalid JSON `-32700`, notifications, batches). stdout carries only frames; a fixture that prints a banner must fail. MCP stdio is one JSON message per line, LSP uses `Content-Length`.

## Design and security rules

- Errors are `application/problem+json` (RFC 9457) with a stable `type`; no stack traces or secrets.
- Opaque cursor pagination with a deterministic order and unique tie-breaker, bounded page size; allowlisted filter and sort fields.
- `Idempotency-Key` on retried unsafe requests: reject a reused key with a different payload, replay the stored outcome atomically per principal and operation. Strong `ETag` with `If-Match`, `412` on stale.
- `429` with `Retry-After`; `Deprecation` and `Sunset` headers. Additive change first, `/v2` for public breaks; never change an existing field's wire meaning.
- RFC 3339 UTC timestamps; money as a decimal string or minor units plus ISO 4217, never a float. Long operations: `202` with an operation resource. gRPC: always set deadlines.
- OAuth code flow with PKCE (RFC 9700) for users, workload identity and mTLS between services. API keys identify projects, never users, and never go to a browser.
- Authorize every tenant, object, action and field in the domain layer, not only at the gateway. Bound body size, depth, page size, query cost and time. Webhook senders block private and metadata addresses and revalidate DNS and redirects.
- Explicit CORS origins (CORS authorizes nobody). Linters check the document, not the server: cross-tenant authorization tests stay required.
