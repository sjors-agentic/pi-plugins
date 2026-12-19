# Encapsulation and composition

Use objects when they bind meaningful state and behavior. Use modules, pure functions, and types when they express the design more directly. Do not turn every function into a class.

## Encapsulation and invariants

Expose operations and stable meaning; keep representation and mutation ownership private. Getters and setters that allow unrestricted mutation are not encapsulation. Return copies or read-only views, and copy nested mutable values too.

Establish invariants at construction and preserve them in transitions. Make invalid states unrepresentable when the language allows: a tagged union (`pending`, `running` with `startedAt`, `finished` with `result`) beats three booleans. Validate untrusted JSON at runtime; a type declaration does not.

Plain data-transfer records with no invariants need no class. A serializer or database layer can use a loose record, as long as it is converted and validated before domain code sees it.

## Abstraction

Name operations in the consumer's vocabulary (`findReadyToShip()`, not `query(sql)`), and hide decisions likely to change independently. A module-exported function can do this; an interface is not mandatory. Judge the actual consumer: SQL is the right public abstraction for a SQL execution tool.

## Inheritance and polymorphism

Inherit only when the subtype honors the base contract and the base is designed for extension. Do not inherit to reuse implementation. Prefer separate readable and writable capabilities over `ReadOnlyFile extends WritableFile` that fails on `write()`, and explicit decorators over a stack of subclasses. Decorators must preserve error, ordering, and durability semantics. Framework extension points and shallow, stable hierarchies are fine.

Match the dispatch to the variation. Open set: a callback, interface, or trait. Closed set: an exhaustive match on a tagged union. A type check at a parsing or adaptation boundary is fine. Repeated `instanceof` checks in domain code mean a missing contract.

## Composition and coupling

Pass collaborators explicitly and give each mutable resource one owner, usually the entry point. Do not use service locators, pass the whole application context around, or reach through other modules' internals (`app.services.database.connection...`). A two-line normalizer stays a pure function; add structure when it gains locale policy, state, or external dependencies. Framework context is acceptable inside framework adapters, but narrow what crosses into policy code.
