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
6. Run the touched tests and the suite the project gates on. Report a test that did not
   run as not run.
7. Before hand-off, read the test diff beside the code diff with
   [review-tests.md](references/review-tests.md).

## Before you write a test

Ask these before each new test. When the answers are weak, write no test.

- What does it prove? Which failure would it catch that nothing else does?
- How likely is that failure in this component under its threat model? Take the model
  from the repository's ADR or SECURITY.md when there is one. For internal and agentic
  tooling the default is honest mistakes, crashes, bugs and ordinary concurrent edits.
  Authorization stays in scope where the component has real users: an authenticated
  caller asking for someone else's data is a realistic failure.
- Could a cheaper, earlier stage catch it: a type, a lint rule, a schema, an assertion at
  the boundary? When a check of your own would be the answer (an AST walker, a regex
  scanner, a custom harness), look for a standard tool first
  ([standard-tools.md](references/standard-tools.md)). Use it even when it is a little
  less exact; a hand-rolled checker needs a stated reason the tool can't do it.
- What does it cost in runtime, flakiness and maintenance?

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
  A test that crosses a review trigger (over 1 s for a unit test, or over 2% of the suite
  or a shard) or is no longer worth its place needs a case, a cheaper form, or a cut in
  the same change.
- Never assert elapsed wall-clock time: it is the most common flake. Count the work
  done, or inject a clock.
- Assert on behavior or on structured output (JSON) read as the consumer reads it, never
  on stdout parsed line by line. Pin no `file:line` citations, hand-kept expectation
  tables or counts that grow: they break when another pull request lands.
- Put test temp directories under a per-run base (`pytest --basetemp`) and clean them
  up.
- A new test that touches concurrency, processes, the filesystem, the network, time or
  randomness passes a repeat run before merge, at least 50 runs with the count stated.
  Flag a flaky test that fails CI at once with a bead or issue. A retry is a stopgap for
  one known flaky test, with a bead for its fix
  ([maintenance.md](references/maintenance.md)).
- Never weaken an assertion, edit an expected value to match new output, skip a test or
  update a snapshot to get green without a requirement that says the behavior changed.
  When a fix drops an assertion or a bound, say what it guarded; drop only a cost or
  timing proxy, never a behavior guard.

## References

| Read when | Reference |
| --- | --- |
| Writing a test, or judging whether one is worth keeping: structure, names, expected values, shared setup, test data, snapshots, test smells | [good-tests.md](references/good-tests.md) |
| A concrete bad test and its fix: removal checks, copied expected values, call checks, sleeps, elapsed-time asserts, output parsed line by line, tampering, snapshots | [bad-tests.md](references/bad-tests.md) |
| Choosing a test level, or deciding that something needs no test | [what-to-test.md](references/what-to-test.md) |
| A behavior collects many tests, tests come from an agent or a generator, the suite grows faster than the code, a test is expensive, or a test checks other tests | [test-budget.md](references/test-budget.md) |
| Changing, removing or refactoring tested code; bug fixes, legacy code, flaky tests, repeat runs for new tests, retries | [maintenance.md](references/maintenance.md) |
| Choosing a fake, stub, spy or mock, or a double for a contract | [doubles.md](references/doubles.md) |
| Two languages or processes share a message contract: one schema, a shared corpus, cross-language tests | [shared-contracts.md](references/shared-contracts.md) |
| Testing business rules or CEL expressions: rule case tables, the supported-profile suite per engine, presence and bundle cases | the `business-rules` skill of the `business-rules` plugin |
| Coverage, mutation testing, property tests, fuzzing | [signals.md](references/signals.md) |
| Reviewing the test changes in a diff or pull request | [review-tests.md](references/review-tests.md) |
| A static check could replace a test, or you are about to write a checker, script or test utility of your own | [standard-tools.md](references/standard-tools.md) |
