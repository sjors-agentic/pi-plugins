---
name: quality-code-design
description: Use for coding, refactoring, reviewing, debugging or diagnosing, TDD, test-first or red-green-refactor work.
---

# Code design and review

TRIGGER
+ Design, investigate, write, modify, refactor, or review code in any agent role or language.
+ Add behavior to an existing function, module, type, script, or service.
+ Debug or diagnose a hard bug, a flaky failure, or a performance regression.
+ Work test-first: TDD or red-green-refactor.
+ Review a branch, PR, or work-in-progress change since a fixed point.
- Prose-only work or mechanical execution of an unchanged command needs no design analysis.
- Deciding what to test, at which level, how many tests to keep, with which doubles or test data, or reviewing test changes → the `quality-testing` skill.
- Checking whether a state model or logic holds up before building it → the `prototype-logic` skill.
- Measuring, profiling or benchmarking slow or memory-heavy code → the `quality-profiling` skill.

## Workflow

1. Identify the accepted behavior, affected responsibility, callers, contracts, invariants, and material failure risks. Missing context is an uncertainty, not proof of a defect.
2. Choose IMPLEMENT, INVESTIGATE, or REVIEW. IMPLEMENT: when the change adds a capability or dependency the repository lacks, load the dependency guide before writing code. INVESTIGATE: map responsibilities, contracts, reuse candidates, and simplifications within the brief; do not edit. REVIEW: load the review guide and stay read-only.
3. Load only the references the table names for the situation. Select language guidance from the files and symbols in scope or the stated implementation language; an unrelated language elsewhere in the repository does not trigger it.
4. In IMPLEMENT, fix the violations the change introduces and simplify the code it touches. Choose focused checks against acceptance and failure cases.
5. In REVIEW, evaluate every row of the review guide's checklist, marking a row inapplicable when the code has no relevant construct. Report in the format your role or brief defines.
6. Reassess decisions when behavior changes. Record a non-obvious exception near the decision or in an existing decision record: reason, alternatives, residual risk, and revisit trigger. Omit ceremonial compliance reports on clean changes.

## Reference selection

References live in `references/` beside this file; the links below are relative to it. Examples are focused excerpts, not complete applications. Undefined collaborators stand for application-specific code.

| Situation → reference |
|---|
| Responsibilities, extension, contracts, or dependencies → [solid.md](references/solid.md) |
| State, objects, modules, abstraction, or composition → [encapsulation.md](references/encapsulation.md) |
| Module depth, seams, adapters, testability, or deepening shallow modules → [deep-modules.md](references/deep-modules.md) |
| Scope, duplication, or simplifying a solution → [simplicity.md](references/simplicity.md) |
| Adding a capability or dependency; library, ORM, or persistence choice → [dependencies.md](references/dependencies.md) |
| Auth, validation, request ids, logging, error mapping, timeouts, retries, rate limits, or a new service, handler, consumer or client → [middleware.md](references/middleware.md) |
| Logs, traces, metrics, or a new service, worker, CLI or Lambda function → [telemetry.md](references/telemetry.md) |
| Feature flags, rollout decisions, outage defaults or flag storage → [feature-flags.md](references/feature-flags.md) |
| Database state, transitions, migrations, dynamic SQL, or persistence tests → [persistence.md](references/persistence.md) |
| A serialized or published contract (HTTP API, config or file format, record, CLI or tool JSON output, event, MCP tool schema); generated bindings, IPC command names, wire casing, or client/server contract tests → [contracts.md](references/contracts.md) |
| Plan/approve/apply flows, bulk or destructive file operations, path checks, audit trails → [safe-mutation.md](references/safe-mutation.md) |
| Go code → [go.md](references/go.md) |
| Rust code → [rust.md](references/rust.md) |
| TypeScript or JavaScript code → [typescript.md](references/typescript.md) |
| Python code → [python.md](references/python.md) |
| Code, PR, or work-in-progress review → [review.md](references/review.md) |
| Uncertain scope, work sequencing, durable tradeoff, domain terms, or recurring delivery problem → [lifecycle.md](references/lifecycle.md) |
| Selecting tests or making verification/performance claims → [verification.md](references/verification.md) |
| Test-first, TDD, or red-green-refactor → [test-first.md](references/test-first.md) |
| Hard bug, flaky failure, or performance regression → [debugging.md](references/debugging.md) |
| Untrusted input, identity, permissions, sensitive data, dependencies, or privileged automation → [security.md](references/security.md) |
| Any review, audit or test task; deciding whether an attacker, tamper case or hostile input is in scope → [threat-model.md](references/threat-model.md) |
| Persistent state, API/event compatibility, network effects, or release operations → [release.md](references/release.md) |

## Rules

MUST Edit generated or vendored behavior through its owned source, generator, or upstream mechanism.
NOT Introduce classes, interfaces, configuration, frameworks, or tests merely to demonstrate compliance.
