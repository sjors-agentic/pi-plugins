# Maintaining tests with the code

Read when you change, remove or refactor tested code, fix a bug, change legacy code
without tests, add a test that can flake, meet a flaky test, or want a retry.

## Tests change in the same change as the code

| Change | Tests |
| --- | --- |
| Refactor that keeps behavior | No assertion changes. Mechanical edits, such as a renamed import or a moved file, are correct. A changed assertion means the behavior changed, or the test was coupled to structure |
| New behavior | New tests for each behavior on the list |
| Bug fix | One regression test that fails without the fix ("Bug fixes and regression tests") |
| Changed requirement | Update the affected expected values. The commit or pull request names the requirement |
| Removed behavior | Delete its tests, fixtures, builders, fakes, snapshots and test data |

Put test changes in the same commit or pull request as the behavior change. A later
"add tests" change leaves a window in which nothing protects the behavior.

## Removing code

- Delete the tests of removed behavior. Do not comment them out, skip them or mark them
  as expected failures.
- Delete the fixtures, helpers, fakes, snapshots and golden files that only the deleted
  tests used.
- Do not add a test that checks that a function, module, export, flag or file is gone:
  an import that fails, a missing attribute, an empty reflection lookup, a compile-fail
  test. The build and the deleted call sites prove the removal.
- When the removal is itself a requirement, such as an endpoint that must stay off or a
  permission that must stay denied, test the observable outcome at the boundary.
- When behavior moves behind a deeper interface, port the edge cases to tests of the new
  interface, then delete the old tests. Do not keep both layers (the `quality-code-design`
  skill's `deep-modules.md` reference).

## Bug fixes and regression tests

- Reproduce the bug first: one test at the lowest level that reaches the real trigger.
  It fails on the unfixed code for the reported reason (the red step), and passes after
  the fix. Or name an
  earlier check (type, lint rule, schema, boundary assertion) that fails on the same
  fault: its recorded failure on the unfixed code is the red step. It replaces the
  regression test only if it keeps exercising the reproducing input after merge (a CI
  step or hook); otherwise keep the test ([review-tests.md](review-tests.md)).
- Name the test after the behavior, not the ticket: cite the issue or bead in a comment.
- Use the smallest reproduction: a unit test where possible, not an end-to-end one. It
  stays within the budgets (10 ms target) or carries a `PR-justified:` line
  ([test-budget.md](test-budget.md)).
- Revert check: reversing only the target fix's hunks turns the test red. Check it once, in a
  disposable worktree (the `test-challenger` agent, the `quality-test-audit` skill's
  `references/challenger.md` section 6) or with a scoped mutation run, and record the
  failure. A regression test that passes without the fix is worthless.
- The test stays as a regression guard. Delete it only with a replacement test's
  failing-revert artifact.
- A known bug with an open bead may keep a strict xfail (`xfail(strict=True)`, Vitest
  `test.fails`): it fails once the bug is fixed, which forces the cleanup. Remove the
  marker in the fix.
- Add a test at a second level only for a separate risk, such as the wiring between
  callers.
- For hard bugs, follow the `quality-code-design` skill's `debugging.md` reference.

## When a lesson lands

- When one test file teaches a lesson (a line-number citation, a sleep, a host lookup),
  search the other test files for the same pattern the same day.
- A default that a decision flips is tested both ways: absent by default, present once
  enabled, and unchanged for migrated configurations. Assert on the tool's structured
  output.
- When a merge takes one side's code and drops the other's, check that the pull
  request's tests still exercise its behaviors: run them against the merged code, then
  break main's wiring and see them fail.
- When an LLM-labelled corpus is a test oracle, measure its error rate on a human sample
  before the gate can fail builds, and say which population the sample describes.
  Generated labels are test code and are reviewed like it.

## Legacy code without tests

Before you change untested code, write characterization tests at the seam you are about
to change. They record what the code does now, not what it should do: name them so,
such as `characterizes rounding of negative totals`. Cover only the area of the change.
When the contract is known, replace them with behavior tests.

## Flaky tests

A test that sometimes fails is a bug in the test or in the code.

1. Reproduce it: run it in a loop, in random order and in parallel until it fails.
   Shuffle file order and test order within a file separately: they catch different
   dependences. Reproduce a timing flake under deliberate CPU load too (busy loops or
   parallel workers): one flake passed 0 of 80 idle runs failing and failed 19 of 60 with
   the CPU saturated. Label each flake load-related or order-related.
2. Find the source: state shared between tests, the real clock or sleeps, unseeded
   randomness, unordered collections, the network, port or file collisions, races.
3. Fix the cause: inject a clock, seed randomness and print the seed, await the
   condition instead of sleeping, give each test its own temp directory and port.
   Replace an elapsed-time assert with a count of the work done or an injected clock;
   never relax the bound. When the fix drops an assertion or a bound, say in the commit
   what it guarded. Drop only a cost or timing proxy, never a behavior guard.
4. When it cannot be fixed now, quarantine it: a tracked issue with an owner and an
   expiry date, and a separate lane that keeps running it without blocking merges. At
   expiry, fix it or delete it. The skip reason names the bead and the fix that removes
   it, and the removal is a task in the same ordering as the merges; the bead stays
   open while the skip exists.

### Deterministic by construction

- Test a race by injecting the competing write at the seam where the code reads (a
  patched hook that edits the file mid-call), so no timer decides the order. A repeat
  count is secondary evidence for such a test.
- Order through a handshake, not through time: hold one part until the code under test
  reports the others done, then assert the order. Never assert order with file mtimes
  or a sleep.
- Reproduce a load flake repeatably by pinning the process to one CPU (`taskset`,
  `os.sched_setaffinity`). Size worker pools from the usable CPUs
  (`os.sched_getaffinity(0)`), not `os.cpu_count()`.
- A test owns its cleanup. Record the processes it starts (a process group) before the
  assertions, and stop them without relying on the teardown the test is checking, or a
  failed assert leaks children into the next test.
- A hang guard belongs to the runner: nextest `slow-timeout` with `terminate-after`,
  pytest-timeout, the runner's test timeout. A bounded join inside a test is a hang
  guard only when it never decides the result. A reviewer who asks for "a timeout" on
  a test gets a wall-clock ceiling, which is a flake under load; point to the runner's.

### Proving a flake fix

- Run the test N times under the condition that made it flaky (one pinned CPU, busy
  loops beside it), not on an idle host. Count a failure on the old head first; without
  one there is no before and after, and the approval says so.
- A deterministic hook beats repetition where one is possible.
- Show the old test red under contention (`-n N`, a stress run), then the fixed test green
  under the same contention. N serial clean runs is weak: at a 5% flake rate, 20 runs are
  all clean 36% of the time.
- An order dependence that a random-order plugin exposes is deterministic, not a flake.
  Record the seed, and prove the fix by running the test alone on a clean cache and by
  re-running the failing seed before and after.
- Adding a random-order plugin (pytest-randomly, `-shuffle=on`) is a one-time audit
  event: run the complete suite under it once, including the jobs pull-request CI skips
  (merge-queue-only, heavy), before the pull request that adds it merges.

### New tests that can flake

A new test that touches concurrency, processes, the filesystem, the network, time or
randomness runs on the pull request like any other test. Its flake check is a repeat run
in the nightly or weekly lane, over the changed and new tests. The repeat run never
blocks a pull request and is not asked for before merge. A failure files a bead that
names the test and the failing run (below).

- pytest: `pytest --count=N tests/test_x.py::test_y` (pytest-repeat), or
  `pytest --flake-finder --flake-runs=N` (pytest-flakefinder).
- Rust: `cargo nextest run --stress-count N -E 'test(=y)'`.
- Go: `go test -run '^TestY$' -count=N ./pkg`.
- Bun: `bun test --rerun-each N x.test.ts`.
- Playwright: `--repeat-each=N`.

Pick N for the lane's budget: 50 runs show a 1% flake 4 times in 10; 300 runs show it
19 times in 20. Add a run under CPU load for a timing-sensitive test.

### A flake that fails CI

Flag a flaky test that fails CI at once: create a bead or a follow-up issue that names
the test, the failing run and the suspected cause. Then fix it. File it on the first hit: a line in a flakes list alone isn't enough. Re-run the failing test
alone first: it takes seconds, where the suite takes minutes. Write the suspected cause
down as a hypothesis until a run confirms it.

A "known flakes" list in a brief or a README normalizes the flakes it names. Give each
entry a bead and an expiry, and delete the entry when the fix lands. A runner setting
that hides failures (`addopts = "-q"` with no failure summary) is fixed in the config,
not worked around in every brief.

### Retries

Retries are a stopgap, never the default:

- Retry only a known flaky test that can't be fixed yet, to get CI moving.
- Scope the retry to that test: `@pytest.mark.flaky(reruns=1)` (pytest-rerunfailures),
  or a nextest `[[profile.default.overrides]]` entry with `filter = 'test(=y)'` and
  `retries = 1`. Never retry a whole job or suite.
- Link a bead for the fix, and remove the retry when the fix lands.
- Show retried tests in the job summary: nextest's `FLAKY` lines, the rerun count of
  pytest-rerunfailures, or a line in `$GITHUB_STEP_SUMMARY`.
- Never retry a product check whose failure could be a regression, such as a race,
  data-integrity or conformance test: fix it or quarantine it.

### Leaked-state checklist

When a test fails only after another test or in shuffled order, look for state that
outlives the test:

- module-level fixture maps or caches;
- singletons that survive a module reset, such as a global feature-flag provider;
- framework global state left paused or changed, such as a query library's online manager;
- mock return-value overrides that persist across tests;
- spies that restore-all leaves in place;
- UI overlays left open that lock the next test's page (body classes, `aria-hidden` on the
  next page);
- timers that outlive the test file after the DOM environment deletes globals;
- async loads still pending at teardown.

Fix the leak by resetting the state in setup or teardown. Never hide it with a longer
timeout.

## Where tests live and run

- Keep tests next to the code they test, or in the layout that the language and the
  project use.
- Run the affected tests for a change on a pull request, and the full suite in the merge queue, nightly and at the release candidate
  ([test-budget.md](test-budget.md), "Tests in proportion to the change"). Selection by
  file name alone misses tests that depend on the changed code: when a shared library
  changes, include its reverse dependencies, which hold its contract tests (nextest
  `-E 'rdeps(<crate>)'`). Build the list from the combined impact targets
  (`ci-github-actions` skill, `references/tests-in-ci.md`, "Impact targets": the
  `--name-status -M` three-dot diff, old paths mapped at the merge base, filtered to
  existing files only when the runner is invoked), and treat pytest exit code 5 (no
  tests collected) as a failure.
- A local green run is not CI green. Every lockfile in the repository is a gate: check
  each with its `--locked` command after a dependency change.
- A check that runs only in the merge queue also runs on pull requests that touch its
  inputs, through a path filter, so its failure shows on the pull request and not as a
  queue ejection.
- Put test temp directories under a per-run base (`pytest --basetemp=<dir>`, a per-run
  `TMPDIR`). Keep only the files of failed runs (`tmp_path_retention_policy = "failed"`).
  Leftover `tmp.*` directories exhausted `/tmp` inodes on shared hosts.

Sources: [Software Engineering at Google, ch. 11 and 12](https://abseil.io/resources/swe-book/html/ch12.html),
[Characterization testing](https://michaelfeathers.silvrback.com/characterization-testing),
[Khorikov: structural inspection](https://enterprisecraftsmanship.com/posts/structural-inspection/).
