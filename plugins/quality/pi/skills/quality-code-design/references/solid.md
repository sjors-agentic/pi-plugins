# SOLID

Use these principles to protect responsibilities and contracts in any paradigm. A responsibility is a coherent reason to change, not one method or one line. Do not fragment cohesive code into one-method services, and do not build extension systems for hypothetical variants.

## Single responsibility (SRP)

Keep a coherent policy together. Separate infrastructure, presentation, and business rules that change independently: pricing code should not need edits when SMTP or SQL details change.

Exception: a short disposable script can orchestrate parsing and output in one function. Split when a part is reused, stateful, or policy-heavy, not because the function calls two collaborators.

## Open/closed (OCP)

Isolate an established axis of variation behind a stable contract, such as provider adapters behind one `charge` and `refund` interface. One provider can justify the boundary when it already isolates an external dependency.

A closed set of three export formats is well served by an exhaustive switch in one module. When a new requirement invalidates a stable abstraction, migrate its callers; do not bolt on flags to preserve a misleading interface.

## Liskov substitution (LSP)

Preserve the preconditions, postconditions, errors, side effects, ordering, and durability a contract promises. A signature match is not enough: a writer whose resolved promise means "durably committed" must not be replaced by one that resolves after queueing.

Expose only supported capabilities (split `ItemReader` from `ItemWriter` instead of throwing "unsupported"). Test the semantic promise, not method presence.

## Interface segregation (ISP)

Give each consumer the capability it needs, so changes to campaigns do not reach profile consumers or their test doubles. Keep operations together when callers rely on one protocol, such as `begin/commit/rollback`.

## Dependency inversion (DIP)

Express a domain operation's needs as domain-owned contracts, and wire infrastructure at the composition boundary. Policy code must not read environment variables, build global clients, or use vendor types. This has value with one database. It does not call for a dependency-injection container or an interface around deterministic arithmetic.

Framework-owned CRUD with no separate domain policy can use the framework's ORM directly. Do not add a repository that only renames ORM methods.
