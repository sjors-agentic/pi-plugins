# Business rule tests

Read when you write or review the tests of business rules: the case tables, the suite
each engine runs, presence and bundle cases. The general rules (what to test, the six
questions, the threat model) are in the `quality-testing` skill. To raise the node and
branch coverage of one expression while you write it, use the `cel-expr` CLI
(`cel-expr eval -tests`, see SKILL.md "Tools"), then add its cases to this suite.

## One case file, every engine

Keep the cases as data, one file per scope, for example `rules/tests/<scope>.cases.json`.
Every engine's runner reads the same file, so each case is written once. Use JSON, with
records in protobuf JSON form, so each language loads it with a plain JSON parser.

Each case has:

- `name`: unique in the file;
- `kind`: one of the kinds below;
- `rule`: the expression, or the path of a rule file and the rule's path in it;
- `activation`: one record per variable, as JSON (omit it for a case that only checks);
- `expect`: `{"value": …}`, `{"check_error": "<substring>"}`, `{"eval_error": true}` or
  `{"refused": "<reason>"}`.

```json
{
  "scope": "gate_guard",
  "cases": [
    {
      "name": "approved decision passes",
      "kind": "accept",
      "rule": "decision.status == \"approved\"",
      "activation": { "decision": { "status": "approved" } },
      "expect": { "value": true }
    },
    {
      "name": "misspelt field fails at check",
      "kind": "reject",
      "rule": "decision.approvel.channel == \"web\"",
      "expect": { "check_error": "undefined field 'approvel'" }
    }
  ]
}
```

A `check_error` case also asserts the issue's line and column when the rule comes from a
file. An `eval_error` case asserts that the caller records the result as "unknown", never
as a pass.

## Case kinds by engine role

| Kind | What it proves | Checker of record | Evaluator |
| --- | --- | --- | --- |
| `accept` | A good rule checks and evaluates to the expected value | Required | |
| `reject` | A bad rule fails at check | Required | Diagnostic for an engine with a checker |
| `profile` | Each enabled feature works, and each excluded feature fails the check | Required | Diagnostic for check-time options |
| `presence`, `presence_record` | The presence table holds for every kind and state | Required | Required |
| `bundle` | A stale or mismatched bundle fails verification | Required, on its own bundle | Required: the host's verifier refuses it |
| `shipped` | Every checked expression a checker of record wrote evaluates to the expected value | | Required |
| `portability` | A checked expression from a writer that is not of record reads across engines | | Diagnostic |

- Values match exactly. Compare results as `cel.expr.Value` protobuf JSON, with one
  comparator for every language.
- If two checkers of record disagree on whether a standalone expression checks, or on its
  output type, fail CI.
- Only the policy-capable reference checker (cel-go) compiles a policy file. Every other
  engine evaluates the checked expression it wrote, as a `shipped` case.
- Run cel-spec's simple tests on every engine against a committed failure baseline. A
  missing engine fails the run; so do a new failure and a new pass. The scores are
  diagnostic. cel-spec's tests only check that good expressions pass, so they miss
  checker gaps: the `reject` cases are the only checker test.

## The cases every project needs

### Wrong field fails at check, per scope

At least one `reject` case of each, per scope:

- a misspelt field (`decision.approvel.channel`);
- a field with the wrong case (`job.exitcode` for `exitCode`);
- a wrong operand type (`decision.status == 1`);
- a read of a field the scope omits;
- an undeclared variable;
- a misspelt enum literal (`decision.status == "aproved"`), which only the enum lint
  catches.

### Presence

One case per field kind and per state. `presence` builds the value with a message literal
in the rule; `presence_record` starts from a valid record, removes the field, sets it to
`null` or to its zero value, and parses it with the engine's own protobuf JSON parser.

| Kind | States | Asserts |
| --- | --- | --- |
| Nullable scalar (wrapper) | Missing, `null`, zero, set | The read value, `has()`, and that arithmetic on a missing value is an evaluation error |
| Optional scalar | Missing, `null`, zero, set | The read value and `has()` |
| Required scalar | Zero, set | `has()` is false at zero |
| Message | Missing, `null`, `{}`, set | `has()` and a read through it |

An omitted required field, or a `null` the schema forbids, is a `reject` case at schema
validation: the record is refused before evaluation. Add the presence lint's cases too: a
bare read of an optional or nullable field outside a `has()` guard, and a `has()` on a
required scalar.

### Bundles

Run these on the reference checker's bundle, on every engine, each from a copy of the
bundle directory. They catch honest staleness and mix-ups:

| Case | Expect |
| --- | --- |
| The bundle names another profile's digest | Refused |
| A source file edited after the check | Refused, where the verifier has the sources |
| A rule source with no entry in the bundle | Refused, where the verifier has the sources |
| Verification with no sources | Passes: digest, checker and payloads only |

Deliberate tampering cases (one entry's payload swapped for another's with the metadata
unchanged, a bundle signed by a checker that is not of record) are written only when the
repository's `THREAT_MODEL.md` puts an attacker who can write the bundle in scope. Under
the baseline threat model (the `quality-code-design` skill's
`references/threat-model.md`) they defend beyond it: leave them out.

### The effective environment

`profile` cases prove that each engine runs exactly the manifest's environment:

- one case per enabled feature, which evaluates as expected;
- one case per excluded feature (a math function, optional syntax, `cel.bind`, an
  encoder, a lists-extension function, a `double` compared with an `int`), which the
  checker refuses;
- one adapter test per engine: a manifest with an unknown extension version fails at
  load;
- one refusal fixture per adapter: a descriptor set whose bytes differ from the
  manifest's SHA-256 is refused before any environment is built.

### The canonical-JSON vector

One committed vector holds a manifest, its RFC 8785 canonical bytes and its digest.
Every adapter that computes the profile digest reproduces both. It covers key order,
string escaping (quote, backslash, `\b`, U+001F, `/`, DEL), both integer bounds
(`±9007199254740992`) and no trailing newline. The generator refuses a float, a
non-ASCII string or key, and an integer one past each bound.

### Standalone expressions and policies

- A config file with two bad expressions reports both issues in one load, each with its
  JSON Pointer path, line and column.
- The load refuses an expression whose output type differs from its slot (an `int` where
  a guard needs a `bool`).
- A YAML fixture with a duplicate key, or an unquoted `!has(...)`, fails at load.
- With cel-policy: one refusal fixture per excluded feature (`variables`, `aggregate`, a
  nested `rule`, `explanation`, `imports`), the choice rules (a non-final choice with no
  `condition`, a final one with one), a result type that differs from the slot, and
  value cases for the compiled list on every evaluator, including the final "unknown"
  choice.

## Running the cases

Each engine's runner loads the case file, builds the environment from the profile
manifest through the project's adapter, and runs one test per case, named by `name`.

```python
CASES = json.loads(Path("rules/tests/gate_guard.cases.json").read_text())["cases"]


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_rule_case(case: dict, gate_guard_env: Environment) -> None:
    assert run_case(gate_guard_env, case) == expected_of(case)
```

```go
for _, c := range loadCases(t, "rules/tests/gate_guard.cases.json") {
    t.Run(c.Name, func(t *testing.T) {
        if diff := cmp.Diff(c.Expect, runCase(env, c), protocmp.Transform()); diff != "" {
            t.Errorf("(-want +got)\n%s", diff)
        }
    })
}
```

```ts
test.each(cases)("$name", (c) => expect(runCase(env, c)).toEqual(expectedOf(c)))
```

A plain Rust `#[test]` cannot make one test per case at run time: collect the failures
and report each by name in one assertion. Run each engine's runner in its own CI job
([ci.md](ci.md)), so a missing engine shows as a failed job.
