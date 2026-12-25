---
name: quality-testing
description: "Load before answering how to test code, or planning, writing, reviewing or pruning tests: doubles, flakes, coverage."
---

# Testing strategy

Language-neutral rules for what to test, how many tests to keep, and how tests change
with the code. For a language's runner, idioms and tool choices, also load the
`lang-<language>-testing` skill and its `references/practice.md` when one is listed;
if none is, follow the project's existing tests and test configuration. Tool choices for
coverage, mutation, property tests, fuzzing and flaky-order checks come from the language's
concerns table, found through the `toolchain-languages` skill's `references/concerns.md`.
The test-first
loop and evidence rules are in the `quality-code-design` skill's `test-first.md` and
`verification.md` references. To audit an existing suite on demand, with recommendations and
fixes, load the `quality-test-audit` skill.

## Workflow

1. Read the existing tests next to the code: runner, layout, helpers, fixtures,
   naming. New tests follow them.
2. List the behaviors the change adds, changes or removes: the contract at the public
   boundary, edge cases, error paths, and the bug being fixed.
3. Search the existing tests for each behavior. Decide per behavior: add a test, update
   a test, delete a test, or add nothing because a test already protects it or the
   behavior fails the gate in "Before you write a test". A spec or contract that lists
   a test is not a reason on its own: challenge it.
4. Pick the lowest level that can catch each failure.
5. Work test-first where the change allows. Write one failing test, and confirm that
   it fails for the expected reason. Make it pass with the least code. Refactor, then
   repeat.
6. Run the tests in proportion to the change: the tests of the code you changed and of
   its dependents, not the whole suite, for a small fix. CI runs the affected selection on a
   pull request, and the merge queue, nightly and release candidate run the full suite (the `ci-github-actions` skill's
   `references/tests-in-ci.md`). Report a test that did not run as not run.
7. Before hand-off, read the test diff beside the code diff with
   [review-tests.md](references/review-tests.md).

## Before you write a test

Every test is guilty until it earns its place. Read the repository's `THREAT_MODEL.md`
first; its fallbacks and the baseline are in the `quality-code-design` skill's
`references/threat-model.md`. Then ask these six questions before each new test. A test
with no good answer to 1 or 2 is not written.

1. Is it required?
2. What does it prove? Which failure would it catch that nothing else does?
3. Is the scenario realistic under the threat model? For internal and agentic tooling
   the baseline is honest mistakes, crashes, bugs and ordinary concurrent edits.
   Authorization stays in scope where the component has real users: an authenticated
   caller asking for someone else's data is a realistic failure. A tamper test needs an
   attacker the threat model puts in scope.
4. Is there an easier proof: a type, a lint rule, a schema, an assertion at the
   boundary, a golden-path tool ([standard-tools.md](references/standard-tools.md))? Use
   the tool even when it is a little less exact; a hand-rolled checker needs a stated
   reason the tool can't do it.
5. Can it be simpler?
6. What does it cost in wall time, flakiness and upkeep?

Don't write a test just because a contract, spec, acceptance criterion, release-gate item
or steering rule lists it. When the test fails the gate, don't write it. Challenge
the requirement to the user: name the clause and propose a rewording, such as "Clause 4.2
asks for a test that every handler rejects a negative id; the schema already rejects it.
Proposed: 'ids are validated by the schema'". Without a person to ask, put the challenge
in the hand-off and carry on with the rest of the task.

## Rules

- Test one behavior per test through the public interface. Work the expected value out
  apart from the code.
- Make every test protect a distinct risk. Parametrize cases that differ only in data,
  and delete a case that another test already covers.
- A refactor leaves behavior tests unchanged. Removed behavior takes its tests,
  fixtures, helpers and snapshots with it, in the same change.
- Never write a test that only checks that code, an export or a file is gone, that
  mirrors the implementation, that re-checks what the compiler or type checker proves,
  or that exists only to raise coverage.
- Never write a test whose only job is to prove that another test exists, is marked,
  is listed or runs. Read which requirement has a test from the runner's output (JUnit,
  nextest filters) or in review, and challenge a contract that asks for more
  ([test-budget.md](references/test-budget.md)).
- Measure the suite's runtime from the runner's durations whenever you add or change a
  test, or change code that tests exercise, and compare it with main. Put the affected
  tests through the gate above again: still needed, still proving something, still cheap.
  A unit test targets 10 ms; over 100 ms is a finding, and 1 s or more on a pull request
  needs a `PR-justified:` line. A test over budget, over 2% of the suite or a shard, or no
  longer worth its place needs a case, a cheaper form, or a cut in the same change
  ([test-budget.md](references/test-budget.md), "Per-test budgets").
- Build each expensive test resource once and reuse it: never rebuild a binary, a
  migrated database, a parsed corpus or a fixture record per test. Before you write a
  test, check it against the slow, vacuous and unproven patterns C1 to C27 in
  [bad-tests.md](references/bad-tests.md).
- Never assert elapsed wall-clock time: it is the most common flake. Count the work
  done, or inject a clock.
- Assert on behavior or on structured output, as the norm. For a CLI, add or use a
  `--json` mode and assert on the parsed document, read whole as the consumer reads it.
  Parsing CLI or human output is the exception and needs a stated reason; never parse
  stdout line by line. Pin no `file:line` citations, hand-kept expectation
  tables or counts that grow: they break when another pull request lands.
- Never a snapshot or literal of a whole registry; derive it. Assert per item
  ([bad-tests.md](references/bad-tests.md), "A list of everything").
- When you delete a brittle test or check, do not write a new hand-rolled checker in its
  place: drop it, or use a lint rule.
- Put test temp directories under a per-run base (`pytest --basetemp`) and clean them
  up.
- A new test that touches concurrency, processes, the filesystem, the network, time or
  randomness runs on the pull request like any other test. Its flake check is a nightly
  or weekly repeat of the changed and new tests, which never blocks a pull request: a
  failure files a bead. Flag a flaky test that fails CI at once with a bead or issue. A
  retry is a stopgap for one known flaky test, with a bead for its fix
  ([maintenance.md](references/maintenance.md)).
- Never weaken an assertion, edit an expected value to match new output, skip a test or
  update a snapshot to get green without a requirement that says the behavior changed.
  When a fix drops an assertion or a bound, say what it guarded; drop only a cost or
  timing proxy, never a behavior guard.

## Where a check runs

For each test or CI check, ask whether it belongs in pre-commit instead, or as well.

- **Pre-commit and CI:** a fast static check on changed files: format, lint, spelling, schema, secret scan, workflow header or drift, generated-file drift. CI stays the authority. A CI-only check of this kind is a finding: add the hook.
- **Slower, also pre-commit:** a check of 5 s or more may run in pre-commit too when it is relevant to the changed files and saves CI time (it catches locally what would fail a CI round), and the whole pre-commit run stays quick for a typical commit (target: under about 10 to 15 s in total). Otherwise put it in `pre-push`; CI-only is reserved for checks that need the network, secrets or a full build.
- **CI only:** a check that needs the network, secrets or a full-repo build.
- **Replace with a hook:** a unit test that asserts a source-structure property a linter or hook catches (over-engineering class 5, C13) becomes `delete: replaced by <hook id>` only when the configured hook covers every assertion the test makes; otherwise remove only the redundant assertion. The hook must exist in `.pre-commit-config.yaml` first.
- **Bot-generated content** (release-please through the release App, Renovate) never runs local hooks, so CI is its only lint gate. Configure the generator and the linter so its output passes, rather than relying on hooks.
- A repository without `.pre-commit-config.yaml` is a finding. The baseline comes from the ci-workflows prek presets.

## References

| Read when | Reference |
| --- | --- |
| Writing a test, or judging whether one is worth keeping: structure, names, expected values, shared setup, test data, snapshots, test smells | [good-tests.md](references/good-tests.md) |
| A concrete bad test and its fix: removal checks, copied expected values, call checks, sleeps, elapsed-time asserts, output parsed line by line, tampering, snapshots; slow, wasteful, vacuous and unproven tests (C1 to C27) | [bad-tests.md](references/bad-tests.md) |
| Choosing a test level, or deciding that something needs no test | [what-to-test.md](references/what-to-test.md) |
| A behavior collects many tests, tests come from an agent or a generator, the suite grows faster than the code, a test is expensive or slow (per-test budgets, `PR-justified:`, the slow-test verdict order, building resources once), or a test checks other tests | [test-budget.md](references/test-budget.md) |
| Challenging tests adversarially in a review or a slow-test ruling: durations, pattern detection, verdicts | the `quality-test-audit` skill's `references/challenger.md` |
| Changing, removing or refactoring tested code; bug fixes and regression tests (red first, revert check), legacy code, flaky tests, repeat runs for new tests, retries | [maintenance.md](references/maintenance.md) |
| Choosing a fake, stub, spy or mock, or a double for a contract | [doubles.md](references/doubles.md) |
| Two languages or processes share a message contract: one schema, a shared corpus, cross-language tests | [shared-contracts.md](references/shared-contracts.md) |
| Testing business rules or CEL expressions: rule case tables, the supported-profile suite per engine, presence and bundle cases | the `business-rules` skill of the `business-rules` plugin, `references/testing.md` |
| Coverage, mutation testing, property tests, fuzzing | [signals.md](references/signals.md) |
| Reviewing the test changes in a diff or pull request | [review-tests.md](references/review-tests.md) |
| A static check could replace a test, or you are about to write a checker, script or test utility of your own: the golden-path tool per concern | [standard-tools.md](references/standard-tools.md) |
| Which tests run on a pull request, in the merge queue, nightly or before a release; stress runs, mutation, coverage and benchmark gates | the `ci-github-actions` skill's `references/tests-in-ci.md` |
| Whether an attacker, tamper case or hostile input is in scope | the `quality-code-design` skill's `references/threat-model.md` |
