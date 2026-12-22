# Test budget

Read when a behavior collects many tests, when an agent or a generator wrote the tests,
when the suite grows faster than the code, when a test is expensive or slow, or when a
test checks other tests.

## A budget per behavior

- Each behavior gets one canonical test, plus one test per boundary or error class that
  can fail in a different way. There is no numeric cap: each extra test names the risk
  that it protects and the other tests do not.
- Before you add a test, search the existing tests for the behavior. Extend a
  parametrized case list, update the test that is there, or add nothing.
- Parametrize cases that share setup, action and assertion shape. Keep tests separate
  when the setup or the assertion differs. A case list with mode flags and conditional
  assertions is several tests in one.
- Delete a test when another test already gives its protection. Two tests that run the
  same code are not always redundant: a library's contract test and a consumer's test
  can cover the same lines for different reasons.

## Test cost

Whenever a test is added or changed, or the code that tests exercise changes, measure the
suite's runtime from the runner's own durations and compare it with main: `pytest --durations=10`, the JUnit timings of
`cargo nextest`, or Vitest's reporter. Run the same command on the same machine, or read
main's report from CI. The `quality-test-audit` skill's `evidence.md` lists the commands.

A test over its budget (below), or one that adds over 2% to the suite or to a shard,
needs a reason. Justify it against the gate in the skill's "Before you write a test",
make it cheaper (a fake at the boundary, a lower level, less setup), or cut it. A code
change also puts the tests that exercise that code back through the gate: is each still
needed, does it still prove something, is it still cheap. Settle an expensive or
pointless one in the same change.

## Per-test budgets

| Test time | Rule |
| --- | --- |
| 10 ms or less | The unit-test target |
| Over 100 ms | A finding. Prune or simplify it, or keep it with a written reason in the test naming what it proves that nothing cheaper can |
| 1 s or more | Not on PRs, unless the test or its filterset comment has a `PR-justified:` line. Otherwise it goes to the heavy, nightly or RC filterset |
| 5 s or more | Only with a strong reason, stated in the PR body and the review. Expect few on PRs |

- **`PR-justified:`** names the contract the test guards and why nightly or RC is too
  late: `# PR-justified: seal refuses a torn write; a release with the regression corrupts records`.
  The reviewer and the challenger check the reason, and record whether they accept it.
  Over 100 ms stays a finding until a reason is accepted.
- **Affected selection still applies:** a justified slow test runs only when its
  package or the code it guards changed.
- **Wall time:** each shard at most 3 min; PR wall time at most 10 min.
- **Benchmarks:** report-only. CodSpeed simulation anywhere; walltime in any repository,
  with no spend guard. A one-line comment on why a benchmark needs walltime is optional.
- A repository may set stricter budgets in its `AGENTS.md`.

## Verdict order for a slow test

1. **Needed at all?** Run the challenger (the `quality-test-audit` skill's
   `references/challenger.md`), and ask whether the requirement demands its cases. Not
   needed: delete it, with a scoped mutation run that shows no unique kills, or the named
   overlapping test. A regression or guard test needs the replacement test's
   failing-revert artifact instead.
2. **Needed, but slow:** simplify it. Inject a small cap, build each resource once,
   prebuild binaries, call in process, sample the corpus. Profile before you optimise.
3. **Needed and inherently slow:** choose the tier. PR with a `PR-justified:` line, or
   nightly or RC with a one-line justification in the filterset comment and the PR body.

The heavy, nightly or RC filterset is a parking lot, not a destination. A test may sit
on it without a verdict for at most 48 h. Track each area in a bead; the PR that parks
tests lists them as "verdict pending". A slow-test verdict is a written mutation and
corpus-overlap analysis, challenged by a different tool or agent.

## Build each resource once

Build an expensive test resource once, at the widest scope that keeps the tests
isolated, and reuse it. Never rebuild it per test.

| Resource | Build once | Reuse as |
| --- | --- | --- |
| Compiled binaries and examples | Once per CI job: `cargo build --examples`, a nextest archive, a prebuilt CLI | The path, passed to the tests |
| Migrated SQLite database | Once per session: migrate a template database | A copy per test (file copy, `VACUUM INTO`, `sqlite3_backup`), never a re-migration |
| Parsed corpora and goldens | Once per session | A read-only shared value |
| Generator output | One run | `git diff --exit-code` and an empty `git status --porcelain`, both scoped to the generated paths |
| Fixture records and projects | Once per module or session | A deep copy, or copy-on-write |
| Processes, servers and containers | Once per module or session | Reset between tests |
| JIT-compiled regexes | Once | Shared |

Isolation stays: each test gets its own copy or transaction, or the shared value is
immutable. A shared mutable resource is a flake source and a finding. A fresh migrated
SQLite database per test set a 1.7 to 2.4 s floor across 11 test binaries.

pytest-xdist runs a session fixture once per worker: build an expensive resource in a
pre-step, or share it through a file lock, then have tests read it.

## Tests in proportion to the change

- A pull request runs the affected tests only, in every language. The merge queue, the
  nightly and the release candidate run the full suite. Select by language:
  - Rust: the changed workspace members and their reverse dependencies, nextest
    `-E 'rdeps(<crate>)'`.
  - TypeScript and JavaScript: pass the pull request's base (a bare `--changed` sees
    only uncommitted edits and selects nothing in a clean CI checkout):
    `bun test --changed="$BASE_SHA"`, `vitest run --changed "$BASE_SHA"` or
    `vitest related --run <impact targets>`; `turbo` or `nx` affected in a monorepo.
  - Python: the changed package plus its dependents (`uv tree --invert` in a workspace),
    from a changed-path map or pytest-testmon.
  - Go: the changed packages plus their reverse dependencies (`gta`).
  - A change to root config, a lockfile or a workflow selects everything, and so does a
    path no mapping knows.
- Heavy tiers (end-to-end and Playwright, exhaustive matrices, deep scans) run nightly or
  before a release, or in a path-triggered job. Fuzzing never runs on a pull request
  (benchhand is the one exception). The full mutation run is in the
  release-candidate gate only.
- Locally, run the tests of the code you changed and of its dependents, not the whole
  suite, for a small fix.
- Select from the combined impact targets (`ci-github-actions` skill,
  `references/tests-in-ci.md`, "Impact targets"), and treat an empty selection where
  tests were expected (pytest exit code 5) as a failure.

The CI side, with the events and the tools, is in the `ci-github-actions` skill's
`references/tests-in-ci.md`.

## Tests of tests

A test whose only job is to prove that another test exists, is marked, is listed or runs
needs a test of its own, and so on. Example: slopvac's
`test_every_counted_test_is_in_the_nextest_list_of_the_gate` compiled the whole Rust
workspace to check a marker parser. Test the parser directly. Track which requirement has
a test in the runner's output (a JUnit report, a nextest filter that fails on an empty
selection) or in a review. When a contract asks for such a test, challenge it to the user. A fail-first proof is not
a test of a test: showing that a new test fails on the old code or a forced fault is
evidence the test can fail, and it belongs in the pull request, not in the suite.
The same holds for a test that looks up other tests by name or marker, or asserts that a
test exists: it fails on every rename and prevents nothing the tested behavior's own
tests don't.

## Signs of sprawl

- Many tests make the same claim, copied with different literals.
- Tests break on refactors that keep behavior.
- Large snapshots of incidental output.
- Mock setup longer than the test, or mocks of the module's own collaborators.
- The same scenario at the unit, integration and end-to-end level.
- Tests that run code but would not fail if it returned a wrong value. A mutation run
  finds them ([signals.md](signals.md)).
- Hooks, flags or exports in production code that only tests use.

## Tests from agents and generators

Generated tests recur with the same defects: no assertions, tests of trivial getters,
duplicated assertions, and a failing test discarded when it reveals a real bug.
Coverage-driven generators add tests until coverage rises and never prune the suite.

Rules for every test author, human or agent:

1. Write the behavior list first. Each test maps to one item.
2. Watch every new test fail for the expected reason. For a test of code that already
   works, introduce a controlled fault and confirm that the test fails. Then restore the
   code and check the restore with a diff (the `quality-code-design` skill's
   `test-first.md`).
3. Keep a test only when it protects a named behavior, passes on the pull request run and
   fails for a plausible wrong implementation. Repeat runs are never a condition for
   keeping a test: the nightly repeat files a bead when a test fails. The best
   evidence is a mutant that the test kills and no other test kills. Added coverage
   supports a test; it is not the reason to keep it.
4. A failing generated test is a question about the requirement. Check it against the
   requirement before you discard it or weaken it.
5. Remove duplicates before hand-off. Report what each test protects, not how many tests
   you added.
