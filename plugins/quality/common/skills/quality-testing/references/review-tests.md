# Reviewing test changes

Read when you review a diff or a pull request that touches code or tests, or before you
hand off your own change. Review the test diff against the code diff, not each one
alone. A reviewer agent loads this file whenever the diff touches tests, fixtures, test
configuration or CI test jobs, and reports a "Tests" section.

## Challenge, in every review

Every review, whatever the diff, applies the baseline of the `quality-test-audit` skill's
`references/challenger.md` to the diff and recorded evidence, running nothing, and ends with a mandatory
"Challenge" section beside Tests:

- the pattern hunt (C1 to C27) over the diff, and the budget check, with each reason
  recorded as accepted or rejected;
- for changed code with unchanged tests: the tests that exercise it;
- always: hand-rolled tooling where a standard tool exists, CI or test-config changes
  that add cost, and any per-test build, migration, spawn or parse of a shareable
  resource;
- a verdict row (`keep` included) and a `red seen / revert check` row, from recorded
  evidence, for every new or changed test;
- typed coverage rows (`ran` with an artifact, `gap`, `skipped`, each with a reason).

On a first review, record the independent pass before reading prior comments or reviews.

Missing durations, red or revert evidence are a `gap`; never run the tests yourself. Call
the `test-challenger` agent, or name it as required when you can't, when the change
deletes or weakens tests, adds a test of 1 s or more or one over budget without an
accepted reason, changes an optimisation guard or a regression test, lacks recorded red
or revert evidence, or touches flaky-marked tests. The verdict cites its artifact.

## Stance and bounds

- Read the repository's `THREAT_MODEL.md` first (fallbacks and baseline: the
  `quality-code-design` skill's `references/threat-model.md`). A finding or a test
  request that needs an attacker it puts out of scope is out of scope, never a blocker.
- Every added or kept test is guilty until it earns its place. Put it through the six
  questions: is it required, what does it prove, is the scenario realistic under the
  threat model, is there an easier proof (type, lint, schema, golden-path tool), can it
  be simpler, what does it cost. A listed requirement is not an answer: flag it as
  "challenge the requirement".
- Flag the delete classes in the `quality-test-audit` skill's `references/catalog.md`:
  OS-level proofs of static properties, repeated deterministic runs, exhaustive
  matrices, wall-clock timing, source-structure checks a linter catches, tests of
  third-party behavior, defenses beyond the threat model, tests of tests, line-number
  citations, hand-kept expectation tables, pinned totals, and anything over-engineered.
- Prefer a golden-path tool ([standard-tools.md](standard-tools.md)) to a hand-rolled
  checker, and flag a new hand-rolled checker that replaces a deleted brittle test.
- Assertions are on behavior or structured output (`--json`), not on parsed CLI text.
- Tests run in proportion to the change ([test-budget.md](test-budget.md)).
- A deleted test needs evidence: a mutation run scoped to the code it covered, or a named
  static checker that fails on the same fault. A deletion without it is a finding.
- Fail-first evidence (the new test fails on the old head) is not a test of a test; ask
  for it in the pull request.
- At most 2 review rounds on the tests: one complete review, then one re-check of its findings and
  of the tests changed since. Points still open after round 2 go to the owner.

Report each finding as `path:line`, the class, the action (keep, simplify, replace,
delete, or challenge the requirement) and why. A replace names the tool, or the
replacement proof: the declaration and the per-item invariants.

## Map test changes to code changes

Classify each code hunk, then look for the matching test change.

| Code change | Expect in the test diff | Flag |
| --- | --- | --- |
| New behavior | A test for each behavior, at the lowest level that catches the fault; or, when the gate says no test, its stated reason: a named earlier check (type, lint rule, schema, boundary assertion) that fails on the fault, an unrealistic failure, a test that would prove nothing, or the "do not test" list | A behavior with no test that would fail without it, no named earlier check that fails on the fault, and no stated gate reason |
| Bug fix | A regression test that reproduces the bug; or a named earlier check that now rejects the fault and keeps exercising the reproducing input after merge | No regression test and no such check, or a test that passes without the fix |
| Changed requirement | Updated expected values, and a stated requirement in the commit, pull request or spec | Expected values changed with no stated reason |
| Refactor that keeps behavior | No assertion changes; mechanical edits only | Rewritten assertions: the behavior changed, or the tests were coupled to structure |
| Removed behavior | Its tests, fixtures, helpers and snapshots deleted | Tests or fixtures left behind; a new test that only checks that the code is gone |
| Docs, config or formatting only | Nothing | Test edits with no reason |
| Test-only change | A named reason: a missing case, a flake fix, pruning | Deleted or weakened tests without a reason, or without a remaining test or named checker that gives the same protection |

## Check each added or changed test

1. It maps to a named behavior, requirement or bug. A behavior with no test has a stated
   reason from the gate: a named earlier check fails on the fault (a forced fault or the
   rule shows it), the failure is unrealistic, a test would prove nothing, or the
   behavior is on the "do not test" list.
2. It goes through the public interface. It does not test private helpers, call order or
   internal state.
3. It tests one behavior with one logical outcome. Its inputs, action and expected
   values are readable in the test body.
4. Its expected values do not repeat the implementation and are not pasted output.
5. It does not repeat an existing test. Cases with the same shape are parametrized.
6. Doubles sit at boundaries. Nothing doubles the code under test. Interaction checks
   appear only where the call is the behavior.
7. It is deterministic: no sleeps, real clock, elapsed-time asserts, unseeded randomness
   or shared state. Timing claims count the work done or use an injected clock. A new
   test that touches concurrency, processes, the filesystem, the network, time or
   randomness is covered by the nightly or weekly repeat of the changed tests. Ask for
   no repeat run on the pull request ([maintenance.md](maintenance.md)).
8. It asserts on behavior or on structured output read as the consumer reads it
   (`json.loads(stdout)`), not on stdout parsed line by line: a line-by-line parse hid
   a second JSON document on stdout, a P1.
9. It cites no `file:line` positions and compares with no hand-kept expectation table or
   pinned count: those break when another pull request lands. Cite a stable id and check
   that it exists, or derive the expectation from the schema or the registry the code
   reads, never from a snapshot of the whole registry.
10. It is not a test of a test: it does not look up other tests by name or marker, or
    assert that a test exists ([test-budget.md](test-budget.md)).
11. Its temp files come from the runner's fixture under a per-run base, and the run
    deletes them.
12. Snapshots are small, and the diff of each updated snapshot was reviewed.
13. It is not on the "do not test" list in [what-to-test.md](what-to-test.md).
14. It ran. A regression test failed before the fix. When you cannot run tests, name the
    command for the author to run.

With access to the diff only, judge duplicates within the diff, and say what you could
not check.

A check that runs only in the merge queue also runs on pull requests that touch its
inputs. Flag a change to those inputs whose pull request CI does not run the check.

## Tampering

Tampering hides a behavior change or loses protection. Flag each of these when no
requirement states that the behavior changed:

- an assertion loosened, such as an exact value replaced by a not-null or a contains
  check;
- an expected value edited to match the new output;
- a test skipped, deleted, or marked as an expected failure, with no remaining test or
  named checker that gives its protection;
- a tolerance widened or a timeout raised;
- a retry added to a whole job, to a test with no bead for its fix, or around a product
  check whose failure could be a regression;
- an assertion or a bound dropped without saying what it guarded. Dropping a cost or
  timing proxy is correct when the commit says so; dropping a behavior guard is not;
- an exception handler that swallows a failure inside a test;
- a coverage exclusion added;
- many snapshots updated in one step without a reviewed diff.

Maintenance is not tampering. Pruning a duplicate that another test covers, deleting
the tests of removed behavior, and a quarantine with a tracked issue and a lane that
still runs the test are correct changes ([maintenance.md](maintenance.md)).

## Severity

| Finding | Disposition |
| --- | --- |
| Tampering that hides a behavior change or loses protection | Blocking |
| Changed behavior with no test that fails without it, no named earlier check that fails on the fault and no stated gate reason (unrealistic failure, proves nothing, "do not test" list), or a bug fix with neither a regression test nor a named earlier check that fails on the same fault, in code that has tests | Blocking |
| A retry on a whole job, without a bead, or around a product check | Blocking |
| A new test that only checks that removed code, an export or a file is gone | Blocking |
| Line-by-line stdout parsing, `file:line` citations, hand-kept expectation tables, pinned totals, tests of tests, leftover temp files | Non-blocking, unless it already failed CI |
| A wall-clock assertion or in-test ceiling, a silent skip, a regression test that stays green with the fix reverted, or a new test of 5 s or more in the PR tier without an accepted strong reason in both the PR body and the review | P1 |
| A test over 100 ms or of 1 s or more on PRs (`PR-justified:`) whose reason the reviewer has not accepted ([test-budget.md](test-budget.md)); record accepted or rejected | P2 |
| A flake risk in test code (a sleep, an mtime order, cleanup that leans on the code under test) | Non-blocking (P2), unless it already failed CI |
| A missing or failing repeat run of a new test | Never blocking: the repeat is a nightly or weekly job, and a failure files a bead |
| A test or finding that needs an attacker the threat model excludes | Out of scope; report once |
| Tests or fixtures left behind for removed behavior | Non-blocking |
| Tests coupled to the implementation: private helpers, call order, internal mocks, an expected value that repeats the code | Non-blocking, unless the test cannot fail for the bug it claims to catch |
| Near-duplicate tests, copied cases, large snapshots | Non-blocking |

Map these dispositions to the review's own scale. Cite each finding at `path:line` with
the code hunk it fails to match. Examples of each kind are in [bad-tests.md](bad-tests.md).
