# Business rules in host code

Read when you write the code around a rule: a named guard, a rule table that code reads,
or the adapter around a rule engine. SKILL.md says which place fits.

## Named guards

- A guard is a pure function with a domain name, such as `can_close_order(order)`. It
  takes the records as arguments and does no I/O. Pass the time in (`now`); never read
  the clock inside a guard.
- When anyone will ask why, return the decision with its reason:
  `Decision(allowed=False, rule="order.close.open_invoices", reason="2 invoices are open")`.
  A bare `bool` is enough only for a guard nobody audits.
- A guard can lack the data to decide. Give it a third outcome for that case: an
  explicit "unknown" or a typed error.
- Define each guard once, and call it from every call site. A UI shows the result the
  owner computed, or calls the same function through an API; it does not re-implement
  it.
- Test a guard as code, with a table of cases over each boundary.

## Rule tables read by code

A rule table holds a rule's values as data (thresholds, rates, lists, mappings). The
logic stays in a named guard that reads the table.

- Keep the table in a file with a JSON Schema. Validate it at load; refuse the whole
  table if any row is invalid, and report every issue with its path.
- Give the table a closed set of columns. A column that starts to hold operators
  (`">="`) or field names turns the table into an expression language: move the
  conditions to CEL instead of growing an interpreter.
- Decide how rows combine: the first match wins, or exactly one row must match. Test for
  overlapping rows and for gaps. "No match" is an explicit default row or an error,
  never an implied pass.
- Load the table once, at startup or on a change, not on each call.

## The engine adapter

### One adapter per runtime

- All calls to a rule engine go through one adapter module per runtime, with five
  operations: `load()`, `check()`, `program()`, `eval()` and `identity()`. No other
  module imports the engine.
- Two runtimes (a Python host and a Go checker in CI) have two adapters, and both run
  the same case files ([testing.md](testing.md)).

### Checking at load

At load, the adapter:

1. hashes the descriptor-set bytes it read, and refuses them if the SHA-256 differs from
   the manifest's;
2. builds the environment from the profile manifest, refusing an extension version
   outside its inventory and an option it cannot set;
3. checks every standalone expression and collects every issue, each with its path in
   its file, line, column and caret;
4. checks each expression's output type against its slot (`bool` for a guard);
5. verifies each bundle: the profile digest, the checker of record, and each payload's
   and source's SHA-256.

A native-only adapter has no descriptor set and no bundle: it builds the typed
environment from the generated declarations, checks every rule and its slot type, and
evaluates only rules that passed. A refusal stops the load and names the file and the
command that fixes it. Never check a rule lazily, at its first evaluation.

### No silent pass

- An evaluation has three outcomes: a value, a different value, or "unknown" because the
  rule failed to evaluate. Make the result type force the caller to handle "unknown"
  (a `Value | EvalError` union the caller matches on).
- A gate whose rule is "unknown" does not pass; record a finding with an unknown result.
- A slot with no rule fails the load. A slot that may be empty says so in its contract.
- Never wrap an evaluation in a catch-all that turns an exception into `true` or `false`.

### Error values versus exceptions

- CEL reports an evaluation error as a value. `cel-expr-python` returns a value of type
  `ERROR`; cel-go's `Program.Eval` returns a non-nil `error`. For `cel-core` and
  `@bufbuild/cel`, pin the form with an adapter test.
- The adapter turns each engine's form into one form at its edge: load and check
  failures become a list of issues with path, line and column; evaluation failures
  become `EvalError` values; exceptions and panics stay for host bugs.
- `&&` and `||` absorb an error when the other operand decides the result, so an error
  can vanish inside a rule. Test each slot with one case whose activation makes the rule
  fail to evaluate, expecting "unknown".

### Explanations

- For each evaluation, record the rule's path in its file, the profile digest and the
  entry's source SHA-256, the variables it read, and the result or the error. For
  personal or secret data, record field paths, not whole records.
- Show a user the rule's path and the reason, not the CEL source alone.

### No duplicated logic

- A rule lives in one place: its rule file or a named guard, never both. Code that needs
  a CEL rule's answer calls the adapter, also for speed, a fallback or a preview.
- Values that code and rules both use (enum values) come from the schema, not copied
  literals. The enum lint compares a rule's string literals with the schema's enum.

## Per language

| Language | Checker and evaluator |
| --- | --- |
| Python | `cel-expr-python` checks standalone expressions at load and evaluates bundles |
| Go | cel-go is the reference checker, the policy compiler and an evaluator |
| Rust | `cel-core` evaluates reference-checked bundles |
| TypeScript | `@bufbuild/cel` evaluates reference-checked bundles |
