# Serialized and published contracts

Read when you add or change a serialized or published contract (an HTTP API, a config, file or record format, CLI or tool JSON output, an event or message payload, an MCP tool schema), or when two sides must agree on names, shapes, or casing: generated bindings or clients (OpenAPI, protobuf, GraphQL, ts-rs, specta), IPC command registries, or JSON payloads shared between a backend and a frontend. API and event compatibility across versions is in [release.md](release.md).

## Generated code is committed and drift-checked

**Do:** generate bindings from the authoritative side, commit the output, and in CI regenerate and fail on `git status --porcelain -- <generated dirs>`. It covers the whole generated surface, newly emitted untracked files included (`git diff --exit-code` misses them); consumers use it without repeating it.
**Do not:** generate in a postinstall step nobody reviews, or hand-edit generated files. Change the source or the generator.

## TypeSpec is the source of every owned contract

**Do:** In every project, author each serialized or published contract you own in TypeSpec, even when it stays within one process, language, or repository. Use `@typespec/http` and `@typespec/openapi3` for internal and external HTTP APIs. Use `@typespec/json-schema` for config, file and record formats, CLI and tool JSON output, event and message payloads, and MCP tool input and output schemas. Keep `.proto` for protobuf and gRPC wire contracts and GraphQL SDL for GraphQL APIs. Keep channels and bindings in AsyncAPI and reference the emitted payload schemas until a stable TypeSpec AsyncAPI emitter is available. Vendor third-party schemas as published; do not re-author them. In-memory types that are never serialized or published are out of scope. Generate and commit the applicable artifacts, and generate OpenAPI, JSON Schema, API reference docs and reference documentation from the same source; never edit generated output by hand. Publish a JSON Schema through a generated entry point (each public model emitted separately with `@jsonSchema`, or a root `$ref` wrapper), so validating against the published file rejects an invalid document. Derive any generator-specific copy (a normalized schema) with a pinned script in CI, and never publish it. Complete docs live in the published schema. `toolchain-api` has the routes, versions and CI gates; each `lang-<language>-libraries` has the generator entry.
**Do not:** hand-write a model class, Zod schema, serde struct or Go struct for such a contract, keep a second schema beside the source, or let a hand-edited emitted file stand in for a source change. A contract change is a TypeSpec change plus a regenerate. A framework (oRPC, FastAPI, Hono, NestJS, Huma) serves and calls the types and validators generated from the emitted output; the schema it exports from code is only a drift check, never a competing source.

| Exception | Reason |
| --- | --- |
| Protobuf and gRPC wire contracts keep `.proto` | Binary wire format; `buf lint` and `buf breaking` own the checks (`toolchain-api`) |
| GraphQL APIs keep GraphQL SDL | The schema language is the contract |
| Channels and bindings stay in AsyncAPI | They reference the emitted payload schemas until a stable TypeSpec AsyncAPI emitter exists |
| A third-party contract | Vendor their published file as published; generate from it, never re-author it |
| In-memory types never serialized or published | Out of scope |

Any other departure is a recorded decision in the engineering doc with its reason. A construct the spike did not cover (nested unions, recursive models, `int64` or decimal precision, `bytes`) still goes in TypeSpec: add a fixture for it first.

## Generate CEL types from the published schemas

A CEL rule that reads a contract's records needs an environment built from the published JSON Schema.

**Do:**

- Generate the CEL environment from that schema.
- Let the generator write a FileDescriptorSet and one profile manifest per rule scope.
- Validate each record against its schema first.
- Skip the type for a scope whose reachable nodes differ in shape.

Rules see only valid records.
The `business-rules` skill in the `business-rules` plugin gives the CEL defaults and rule guidance.

**Do not:**

- Hand-write a CEL environment.
- Type a field `dyn`.
- Keep a hand-written `.proto` for rules next to the TypeSpec source.

The generator output includes the `.proto` files. Check them for drift like every other generated file.

## Names are tested, not trusted

**Do:** when one side registers commands or operations by name and the other calls them by string, add a test that fails when the registered set and the called set differ.
**Do not:** rely on a typo surfacing at runtime in the one code path that uses it.

## One wire casing

**Do:** pick one casing for the wire (usually `camelCase` for JSON consumed by JavaScript) and set it once per side: a serializer-wide naming policy, not per-field renames. Add a test that serializes a representative value and checks the keys.
**Do not:** mix casings across payloads. One mismatched key makes the whole payload fail or, worse, silently drops a field.

## Conformance against the real surface

**Do:** run contract or conformance tests against the real backend or the real generated client, at least for the names, casing, and schema of each operation.
**Do not:** let a mock transport stand in for the contract. A mock agrees with whatever the client sends, so name, casing, and schema mismatches pass.

**Exception:** unit tests of client logic can use a fake transport, as long as the fake is itself checked against the real surface (see [verification.md](verification.md)).

## Stubs behind a contract

Read when a consumer is built before the provider exists. When to stub and how to swap are in `quality-code-policy`; the conformance suite is in `quality-testing`'s `doubles.md`.

**Do:** put the dependency behind the contract's interface (trait, interface, protocol). Consumers take the interface, so a swap changes only wiring. Use the contract's shared types (generated from the schema, or the one shared types module).
**Do not:** copy a contract type into a stub or consumer, or define the interface inside the stub.

**Do:** mark each stub `// STUB(<task-id>): what this fakes` (`#` in Python, TOML and YAML). One marker names one task. One task owns one or more markers. Keep stubs minimal and deterministic: implement the contract, nothing more.
**Do not:** let a stub on a production path silently return plausible fake data. Where it affects behavior, say so with a capability flag or a "not yet supported" error.

Drift checks above still apply: regenerate shared types in the same change as a contract change. When two languages share a contract, both consume the same generated schema files: `toolchain-api` has the gates and `quality-testing`'s `shared-contracts.md` the tests. Language examples: [rust.md](rust.md), [python.md](python.md), [typescript.md](typescript.md), [go.md](go.md).
