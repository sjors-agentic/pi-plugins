# Lens: tests (light, static)

A light static pass over tests that protect the challenged code. This lens never runs the suite and never rewrites tests; deep work goes to `quality-test-audit`, which stays standalone.

Read the repository's `THREAT_MODEL.md` first (fallbacks and baseline: the `quality-code-design` skill's `references/threat-model.md`). A test that defends against an attacker it puts out of scope is a finding; a finding that needs such an attacker is out of scope.

Every test is guilty until it earns its place. Ask each test six questions:

1. Is it required?
2. What does it prove?
3. Is the scenario realistic under the threat model?
4. Is there an easier proof: a type, a lint rule, a schema, a golden-path tool?
5. Can it be simpler?
6. What does it cost in wall time, flakiness and upkeep?

A test with no good answer to 1 or 2 is a delete candidate. A test that a spec lists gets "challenge the requirement", never an automatic keep.

Apply the `quality-test-audit` skill's `references/challenger.md` statically: the patterns C1 to C27 with their detection commands, the per-test budgets and the verdicts (delete, replace, move tier, simplify) with evidence. A review and a standalone challenge apply the same rules. Durations come from existing reports only; this lens runs nothing.

## Look for

- missing tests for the code a finding challenges;
- tests that mirror the implementation (assert on internal calls or copy the logic);
- cases that differ only in data, to parametrise;
- sleeps and fixed waits instead of conditions;
- a test that cannot fail (no assertion, assertion on a constant);
- the delete classes: OS-level proofs of static properties, repeated deterministic runs, exhaustive matrices, wall-clock timing, source-structure checks a linter catches, tests of third-party behaviour, defences beyond the threat model, line-number citation checks, hand-kept expectation tables, pinned totals, anything over-engineered or proving nothing;
- tests of tests: a test that checks that another test exists, is marked, is listed or runs;
- a test whose expected value is a hand-kept or snapshot list of every item in a registry. Its `impact` is `medium`, or `high` when it already ejects merge-queue groups. Recommend deriving it (the `quality-testing` skill's `references/bad-tests.md`, "A list of everything");
- assertions on parsed CLI or human output where a `--json` mode or a snapshot would do;
- a resource built per test that could be built once (binary, migrated database, parsed corpus, fixture record, process).

## Golden-path replacements

Propose the tool, not a new checker, from the `quality-testing` skill's `references/standard-tools.md`:

| Test pattern | Replace with |
| --- | --- |
| AST walker or regex scan over imports | import-linter, biome `noRestrictedImports` |
| Source scan for a banned call or string | ruff `TID251`, an ast-grep rule |
| pytest suite over workflow YAML | actionlint plus zizmor |
| Per-file schema tests | Sourcemeta `jsonschema` in CI, check-jsonschema in pre-commit |
| Link or `file:line` citation tests | lychee |
| Hand-kept expectation table of a registry inventory | the expected set derived from the registry the code reads, cases parametrized from it, and per-item invariant asserts |
| Pinned total that grows with the data | the relationship the total was meant to prove, such as "live rows = archive rows + rows appended since" |
| Sleeps, elapsed-time asserts | an injected clock, time-machine, web-first assertions, `testing/synctest` |
| A generator re-run per drift test | one CI step: the generator, then `git diff --exit-code` and an empty `git status --porcelain`, scoped to the generated paths |
| In-test wall-clock ceilings | nextest `slow-timeout`, pytest-timeout; CodSpeed walltime, report-only |
| `cargo build` inside a test | `cargo build --examples` or a nextest archive, once per CI job |

A deleted brittle test is not replaced by a new hand-rolled checker: drop it, or use a lint rule.

Every simplification, library and structure finding already records `test_protection`; this lens covers the tests themselves.

## Evidence needed

- `proven`: the test file and line, and the quoted pattern.
- `hypothesis`: protection inferred from names only; you did not read the assertions.

## Steering

`quality-testing`, `quality-test-audit` (the deep audit; recommend it, never inline it), `lang-<language>-quality`.
