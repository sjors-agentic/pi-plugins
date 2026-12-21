---
name: business-rules
description: "Use for business rules, policies, guards, validation or config expressions: where logic lives, CEL, rule tests, CI."
---

# Business rules

Default: we write business rules as CEL (cel.dev) expressions, checked with the `cel-expr` tools. Plain code
stays the default until a sign below holds. Rules guidance is adapted from
[cel-expr/skills](https://github.com/cel-expr/skills) (Apache-2.0).

## Where the logic lives

1. **Inline code**: the rule has one call site and a name adds nothing.
2. **Named guard**: a pure function with a domain name (`can_close_order(order)`) that returns the decision and
   its reason. Default when your own team owns the rule and it reads in-process types.
3. **Data-driven rule**: values (thresholds, rates, lists) in a file validated by a JSON Schema, read by a named
   guard. Do this first. Move the conditions themselves into CEL only when step 1 is not enough.
4. **Policy engine** (OPA/Rego, Cedar): only for authorization across many services.

Never a rule: a pure shape constraint (required, range, pattern, enum) belongs in the contract's JSON Schema.
A rule that needs I/O, state or an unbounded loop is a program: host code.

Signs that logic must become data: people outside the code's authors change it; it changes on another schedule
than releases; each tenant or region has its own variant; an `if` chain grows one same-shaped branch per case;
it must be listed, versioned and explained apart from code; one rule must give the same answer in two
languages. Prefer one evaluator whose result the other side displays.

## Host code and rule boundaries

- Keep rules pure: a rule reads its input record and returns a value. No clock, I/O or randomness inside. Pass
  the current time in as an input.
- Wrap the engine in one adapter: load, check, evaluate, map the result and the explanation. Callers never see
  engine types.
- Guards in host code check before use: refuse a rule that fails to compile, check its output type, and treat an
  evaluation error as "unknown", never as a pass.
- One rule lives in one place. Do not copy a rule into the UI. Show the server's result.
- A rule returns its decision and a reason, so an audit or a user can ask why.
- Version rule sets with the schema they were checked against. When a field changes, migrate the rules in the
  same change and re-check them.

## Tests

- Every rule gets table cases: input record, expected result. Include at least one error case (the rule fails to
  evaluate, expecting "unknown") and one reject case per mixed-type operation.
- Cover presence: field missing, explicit `null`, zero value, for each kind of field the rule reads.
- Share one case file across every engine that runs the rules.
- Write tamper cases (a forged or swapped bundle, a rule edited to dodge a guard) only when the repository's
  `THREAT_MODEL.md` puts that attacker in scope. Stale and mismatched bundles are honest mistakes and stay tested.
  Fallbacks and the baseline: the `quality-code-design` skill's `references/threat-model.md`.
- CI gate: check every rule file against the published schema, evaluate the rules, run the case tables, and fail
  on drift between generated environments and the schema. Use the same commands locally and in CI. See
  `ci-github-actions` and `quality-testing`.

## References

| Read when | Reference |
| --- | --- |
| Writing or reviewing rule tests: the case file, case kinds per engine, wrong-field, presence, bundle, environment and policy cases | [references/testing.md](references/testing.md) |
| Setting up CI for rules: drift, the reference checker, bundle verification, per-engine jobs, engine pins | [references/ci.md](references/ci.md) |
| Writing a named guard, a rule table read by code, or the engine adapter: load checks, no silent pass, errors, explanations | [references/guards.md](references/guards.md) |

## CEL gotchas

- Numbers are strict: `int`, `uint` and `double` do not mix. `1 + 1.0` fails with "no matching overload". Write
  a double literal with a decimal point (`0.5`, `1.0`), and convert with `int()`, `uint()` or `double()`.
- Equality between values of different non-numeric types is `false`, not an error, so `status == 1` on a string
  compiles on some checkers and never matches.
- `&&` and `||` are commutative over errors: if one operand decides the result, an error in the other is
  discarded (`false && 1 / 0 == 1` is `false`).
- An evaluation error is a CEL value. Many host APIs do not raise, so test every result for the error type.
- With protobuf-typed variables, reading an unset field returns its default. With untyped maps (Kubernetes)
  it is a `no such key` error. `has()` on a scalar at its zero value is `false`, so use it only on optional
  fields. A nullable wrapper reads `null` when absent, and arithmetic on it errors: guard with `has(x.f)` or
  `x.f != null`.
- A JSON Schema `enum` becomes a plain `string`. A misspelt literal (`== "aproved"`) type-checks and never
  matches. Lint literals against the enum.
- Guard every map key and list index: `k in m ? m[k] : d`, or `m[?k].orValue(d)` with the `optional`
  extension. The default `d` has the value type.
- `size(string)` counts code points, `size(bytes)` counts bytes. Host `length` functions count UTF-16 units
  (JavaScript) or bytes (Go, Rust).
- Timestamp accessors (`getHours()`) use UTC by default. A zone name needs the engine's time zone database,
  and local time has gaps and repeats. Compare instants in portable rules, and test both clock-change days.
- Enable only the extensions every executing engine has. Engines differ most there.

## Tools

- `cel-expr` MCP server (registered in this plugin's `.mcp.json`): use it to compile, evaluate and test one
  expression in a session. Do not use its `cel_create_environment` tool: take the project's generated
  environment.
- `cel-expr` CLI: `cel-expr eval -env <env.json> -fds <types.binpb> -expr <expr> -tests <cases.json>` reports
  node and branch coverage. Also `compile` and `prompt`. Install only from a release whose checksum, signature
  and provenance you verified, never with `go install ...@latest`. It writes no `CheckedExpr`, so the project's
  checker of record still gates shipping.
- Go: `cel.dev/cel-go` (checker, `policy` module for `.celpolicy`).
- Python: `cel-expr-python` (`from cel_expr_python import cel`, binding over cel-cpp).
- Rust: `cel-core`. Do not use the `cel` crate for typed rules.
- TypeScript: `@bufbuild/cel` evaluates checked expressions only and has no public checker.
