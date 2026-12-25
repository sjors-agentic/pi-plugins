---
name: quality-test-audit
description: "Use to audit, clean up, fix or strengthen a test suite on demand: flaky, slow, duplicate, obsolete and missing tests."
---

# Test audit

Audit one test scope and recommend what to drop, merge, rewrite, simplify, add, speed up
and clean up. Then apply the approved changes without losing protection. Steps 1 to 5 change
nothing in the repository. Edit tests or code only after step 6 approves a plan. The rules for good tests, the budget and maintenance are in the
`quality-testing` skill; each language's tools are in the `lang-<language>-testing`
skill's `references/practice.md`.

## Stance

Every test is guilty until it earns its place. The burden of proof is on keeping a test,
not on deleting it. First read the repository's threat model: `THREAT_MODEL.md`, with the
fallbacks and the baseline in the `quality-code-design` skill's
`references/threat-model.md`.

Ask each test six questions:

1. Is it required?
2. What does it prove?
3. Is the scenario realistic under the repository's threat model?
4. Is there an easier proof: a type, a lint rule, a schema, a golden-path tool?
5. Can it be simpler?
6. What does it cost in wall time, flakiness and upkeep?

A test with no good answer to 1 or 2 is a delete candidate. That a spec, contract or
acceptance criterion lists a test is not an answer to 1: such a test gets the action
"challenge the requirement" to the owner, never an automatic keep. The delete classes are
in [catalog.md](references/catalog.md), "Delete classes".

The adversarial procedure (durations first, patterns C1 to C27 with detection commands,
a verdict per test with its evidence) is [challenger.md](references/challenger.md).
Reviews, the `code-challenge` tests lens and slow-test rulings run it.

## Light mode

For routine use, such as before a pull request or after a small change: a short pass
over the changed tests only (`git diff --name-only <base>...HEAD` filtered to test files
and fixtures).

1. Put each changed or added test through the six questions and the delete classes.
2. Check each new test for the flake rules (no sleeps, real clock or shared state; a
   test that touches concurrency, processes, files, the network, time or randomness is
   left to the nightly or weekly repeat, never to a repeat run on the pull request) and
   for structured assertions.
3. Report one line per test: keep, simplify, replace (name the tool, or the replacement
   proof: the declaration and the per-item invariants), delete, or challenge the
   requirement, with the reason.

Light mode measures no baseline and edits nothing. A deletion it recommends still needs
the evidence of step 4 (a mutation run scoped to the covered code, or the named checker
failing on a forced fault) before it is applied. Use the full workflow for a package or
a suite.

## Workflow

1. **Scope.** When the user names no scope, ask for one: a directory, package or module,
   the tests that a branch or diff touches, or the whole suite. Split a large suite into
   one package per audit. Then:
   - Work on a branch or a worktree with a clean tree, and record `git rev-parse HEAD`.
   - Find the test command, the runner, and the coverage and mutation tools from the
     project's configuration and the language's concerns table (`concerns.md` lists where it is).
   - Before you run a runner, coverage or mutation tool, follow the install policy in the
     `toolchain-languages` skill's `references/concerns.md`: detect the tool, recommend the
     install command and ask permission before installing. A missing tool the user
     declines is a recorded gap. Do not skip the check silently.
   - List every runner that executes tests in the scope, including files outside the
     main runner such as `node --test` scripts or a browser suite, so none is skipped
     silently.
   - Keep reports and scratch files out of the repository; put JUnit and other reports in `<tmp>/pi/quality-test-audit` (the only temp path the summarize tool accepts) or the session directory.
   - Give each run its own temp base under that directory (`pytest --basetemp=<dir>/run-<n>`, a per-run `TMPDIR`) and delete it after the run. Leftover `tmp.*` directories exhausted `/tmp` inodes on shared hosts.
2. **Baseline.** Measure the scope before you judge it ([evidence.md](references/evidence.md)):
   - Run the scope once from a clean checkout without the project's build step, to find
     hidden prerequisites. A conditional skip (`skipIf`) that hides a failure is a finding.
   - Repeat the scoped run through the shell with one JUnit report per run in `<tmp>/pi/quality-test-audit`:
     3 runs of each kind of random order (file order and test order within
     a file, which catch different dependences) plus 3 in default order. Pass the report
     paths, the exit codes and the `modes` to `quality_test_summarize`, which separates
     order-dependent tests (fail only in shuffled runs) from flaky ones. Use 20 runs for a
     suspected flaky test.
   - Reproduce a suspected timing flake under deliberate CPU load (busy loops or parallel
     workers) as well as idle: some only fail under load. Label each flake load-related
     or order-related.
   - Record the machine load. On a shared or busy machine wall time is noise: report the
     summed test duration and user CPU beside it.
   - Write a coverage report with branches, and per-test coverage where the runner has
     it.
   - Run mutation testing scoped to the source the tests under audit cover, and keep
     the report as the baseline. When it cannot run on the scope (a runner pool requirement, a bundler step
     that breaks the mutation tool), use hand-made forced faults as the evidence,
     injected only into a disposable copy of the repository in the system temporary directory
     (never the working tree), discarded afterwards. Record that.
   - Read the output as evidence: thousands of identical stderr lines, a huge JUnit file
     or connection-refused lines are findings (the summary flags noisy runs).
   Record the gaps: a runner without JUnit output, no mutation tool, a scope too slow
   to mutate.
3. **Classify.** Put each test through the six questions in "Stance" (the same gate as
   the `quality-testing` skill's "Before you write a test"). Then check it against
   [catalog.md](references/catalog.md): a test in a delete class, or with no good answer
   to questions 1 or 2, is a delete candidate. For each
   candidate, record the test, the class, the evidence, the behavior it claims to protect,
   and the test or named checker that keeps that protection. Then look for weak spots, the catalog's
   Strengthen group: surviving mutants and uncovered branches of public behavior. Read
   the suite as a whole too: its fixtures, conventions, runner settings and CI lanes.
   Rank the tests by cost, from the slowest list in [evidence.md](references/evidence.md)
   and each test's share of the suite or its shard, and put the top ones through the gate
   first. A test over 1 s for a unit test, or over 2% of the suite or a shard, crosses a
   review trigger: justify it against the gate, make it cheaper, or cut it.
4. **Plan.** Give each candidate one action: delete, merge into a parametrized test,
   rewrite through the public interface, simplify, move to a lower level, fix the flake at
   its cause, quarantine, speed up, replace with a golden-path tool or a derived proof,
   challenge the requirement, extend an existing test, add a test, or keep. Use the plan
   table in [report.md](references/report.md). A delete or a merge names the remaining test, or
   the named checker (type, lint rule, schema or boundary assertion) that fails on the same
   fault, and the mutants or the forced fault that prove it. An added test names the behavior,
   the mutant or branch it covers, and why no existing test can be extended. Write the
   suite-level recommendations in the report's Recommendations section.
5. **Challenge.** Give the plan, its evidence and the threat model to
   `refactor-challenger` when it is installed, otherwise to `adversarial-challenger`.
   Ask it to show, for each item, that the change loses protection or that the evidence
   does not support it. Drop or downgrade each refuted item.
   - The challenger is bounded by the threat model: an objection that needs a
     deliberate attacker the threat model puts out of scope is out of scope, not a
     reason to keep a test.
   - At most 2 challenge rounds. Points still open after round 2 go to the owner as
     questions, with both positions; they are not a third round.
6. **Approve.** Show the plan table and the recommendations, and ask with the
   ask: apply all, apply a selection, or report only. Ask the user with parley_ask
   when available, else in plain text as one numbered batch. Without a person to ask,
   report the plan and stop.
7. **Apply in batches.** Before the first batch, compare `git rev-parse HEAD` with the
   commit from step 1. When HEAD moved, recheck each plan item against the merged
   changes and re-measure before applying; drop the items that no longer hold. One kind of change in one area per batch, one commit per batch,
   removals and additions in separate batches. Apply it yourself or through the `coder`
   subagent. After each batch:
   - the scoped suite passes once in random order (repeats are the nightly's, never a condition for a batch);
   - `quality_test_compare` against the baseline shows no lost protection for coverage
     and for mutants. Each entry it lists is either an equivalent or irrelevant mutant
     that the user approves, or a mutant that a named checker (type, lint rule, schema
     or boundary assertion) demonstrably fails on, shown by running that checker on the
     mutant, or the batch is reverted;
   - the suite's runtime delta from the runner's durations, compared with the preceding
     batch (the baseline for the first batch), is measured and explained in the batch's
     commit message and the report. A removal batch is expected to shrink it. A batch
     that adds a test, or grows the runtime past a review trigger from step 3 (2% of the
     suite or a shard), needs a justification against the gate. Record the cumulative
     delta against the original baseline on a separate line;
   - each added test failed first against a forced fault, and now kills the mutant or
     covers the branch it was written for. An added test that touches concurrency,
     processes, the filesystem, the network, time or randomness joins the nightly or
     weekly repeat of the changed and new tests; the batch does not wait for it, and a
     repeat failure files a bead.
8. **Report.** Use the report template in [report.md](references/report.md): before and
   after counts, runtime, flaky tests, coverage and mutation score, each batch with its
   commit, each approved loss, the recommendations not applied, the gaps, and the
   follow-ups.

`quality_test_summarize` also counts timeout and assertion failures per test, and gives the
size, stderr lines and summed test time of each report.

Without the `quality_test_summarize` and `quality_test_compare` tools, run the commands
in [evidence.md](references/evidence.md) through the shell, and read the reports by hand.
Say in the report that the comparison was manual.

## Rules

- Keep steps 1 to 5 read-only. Running tests and writing reports to the temp
  directory is allowed.
- Never weaken an assertion, edit an expected value, or update a snapshot to make a
  test pass.
- Say what a dropped assertion or bound guarded. Drop only a cost or timing proxy,
  never a behavior guard.
- Prove each delete or merge with the remaining test, or the named checker that
  fails on the same fault (shown by a forced fault), and a mutation comparison with no
  unexplained lost protection. A mutant that only a checker now catches is explained by
  that checker's failure on the forced fault. Without a mutation tool, record the gap
  and get explicit approval for each deletion.
- Treat "never fails" as a hypothesis until a mutation run or a forced red shows that
  the test detects nothing.
- Never delete a characterization test without a behavior test that replaces it.
- Never keep a test because a spec, contract or acceptance criterion lists it. Give
  such a test, when it fails the six questions, the action "challenge the requirement":
  report the clause to the owner, why it does not hold (unrealistic under the threat
  model, a cheaper check meets it, it proves nothing), and a proposed rewording. Apply
  the deletion once the owner agrees. A requirement that survives the challenge keeps
  its test.
- Count a test that passes only on a retry as flaky, not as a pass. Quarantine only
  with a tracked issue, an owner and an expiry date. A retry is a stopgap scoped to one
  known flaky test, with a bead for its fix (the `quality-testing` skill's
  `references/maintenance.md`).
- Re-measure a stale plan: when HEAD moved since the baseline, recheck every item
  against the merged changes before applying it.
- Prove a speed-up that changes production code, such as an option that skips an
  expensive check in a tested function: identical output on real data, and a partial
  mode that is visibly distinct, so it cannot pass as the full path.
- Use the standard tool before a hand-rolled checker (an AST walker, a regex
  scanner, a custom harness), whether you recommend it, write it or keep it (the
  `quality-testing` skill's `references/standard-tools.md`), even when it is a little
  less exact. A hand-rolled checker needs a stated reason the tool can't do it. Never
  replace a deleted brittle test with a new hand-rolled checker: drop it, or use a lint
  rule.
- Commit each batch separately so that each one can be reverted.
- Add a test only for a behavior that a surviving mutant, an uncovered public branch
  or a reported bug shows is unprotected. Extend an existing test or a parametrized case
  list before adding a new test, and follow the `quality-testing` rules: one behavior,
  the public interface, expected values from the requirement. Never add a test to raise
  coverage alone.
