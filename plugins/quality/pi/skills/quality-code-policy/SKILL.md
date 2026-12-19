---
name: quality-code-policy
description: "Code policy: SOLID, DRY, tests, research-first reuse of standard libraries, middleware, OTel; load before code changes."
---

# Maintainable code

MUST Load the `quality-code-design` skill (and only its task-relevant references) for adding new behavior or a capability, a refactor, a hard bug whose root cause remains unclear after reading the failure, or a code review. Small edits, mechanical changes, test-only fixes, config, docs and command runs do not need it. Read-only roles stay read-only.

MUST Prioritize SOLID, encapsulation, and protected invariants over YAGNI when they protect a real responsibility or boundary, using the language's own idioms. A library, ORM, or boundary with one consumer is justified when it reduces present total complexity; consumer count alone decides nothing.

MUST Apply DRY to knowledge that must change together, not to code that merely looks alike. Revisit structure whenever behavior changes.

MUST Author each serialized or published contract you own in TypeSpec and generate the artifacts; never hand-write a model class, schema or struct for it. Rules and CI gates: `quality-code-design`'s `contracts.md` and `toolchain-api`.

MUST Use OpenFeature through one flag module, decided once at the request or job edge. See `quality-code-design`'s `feature-flags.md`.

MUST Before designing or writing code for a concern, research current best practice (official docs, Context7 when configured for the project, or the web) and compare the plan with the preferred-library standards: `lang-<language>-libraries`, `toolchain-api` for API styles, `aws-guidance` for AWS projects' Lambda and service-client work, else `toolchain-languages`. Prefer the repository's code, the standard library, the framework's features, then a listed library; write your own only for a named gap, and report each departure from a standard. A dependency the request did not name needs the user's approval.

MUST Keep one agent-readable engineering doc current in every repository: `docs/engineering.md` (see `architecture-docs-files`), linked from `AGENTS.md`. It records the stack (languages, toolchain versions, frameworks, key libraries and why), layout and dependency direction, standards with approved departures and their reasons, and how to build, test and lint. Read it before you work in the repo. A change that alters the stack (a new or removed dependency, a toolchain bump, a new crate or module, a new tool or a departure) updates it in the same PR; a reviewer treats a stale or missing doc as a finding. Report each departure from a listed library or practice, with its reason, in the report and the PR body.

MUST Put cross-cutting concerns (auth, validation, logging, tracing, metrics, error mapping, timeouts, retries) in the framework's middleware, one model per surface, and instrument with OpenTelemetry over OTLP. Rules: `quality-code-design`'s `middleware.md` and `telemetry.md`; stack specifics: `toolchain-api` and `lang-<language>-libraries`.

MUST Use REUSE for per-file licence data. Setup: the `license-picker` skill's `references/reuse.md`.

MUST Scale planning and verification by uncertainty, consequences, and reversibility; file or line counts decide neither safety nor design. A PR request does not authorize a production release.

MUST Keep tests in step with the code, following the `quality-testing` skill (and `lang-<language>-testing` for idioms and tools): one behavior per test through the public interface, expected values worked out apart from the code, and a distinct risk per test, so search the existing tests and parametrize instead of copying. A refactor leaves tests unchanged; removed behavior takes its tests and fixtures in the same change. Never add a test that only checks removed code is gone, mirrors the implementation, re-checks what the compiler proves or exists for coverage, and never weaken an assertion or update a snapshot just to pass.

MUST Stub a dependency only when its contract exists and the implementation does not; never invent the interface inside the stub or stub across a recorded decision. Every stub has a tracked swap task (`beads-guide`'s `references/contracts-and-stubs.md`; writing rules in `contracts.md`). A swap removes every `STUB(<task-id>)` marker and proves the real implementation passes the same conformance suite and the consumer's tests. A swap that needs more than wiring exposes a contract gap: add a fixture to the contract in the same change. Before a release, no swap task is open, no `STUB(` marker remains (a CI grep) and every contract's staleness check passes.

MUST After an edit that spans files or changes a signature, run the project's type checker once through the shell before handing back, preferring its own script (`npm run typecheck`); `lang-<language>-quality` names the command.

MUST Refactor only within the requested change: fix the violations it introduces and report pre-existing ones. A major refactor needs the user's approval; a worker reports it to its lead instead of doing it.
