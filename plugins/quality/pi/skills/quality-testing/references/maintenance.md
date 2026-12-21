# Maintaining tests with the code

Read when you change, remove or refactor tested code, fix a bug, change legacy code
without tests, add a test that can flake, meet a flaky test, or want a retry.

## Tests change in the same change as the code

| Change | Tests |
| --- | --- |
| Refactor that keeps behavior | No assertion changes. Mechanical edits, such as a renamed import or a moved file, are correct. A changed assertion means the behavior changed, or the test was coupled to structure |
| New behavior | New tests for each behavior on the list |
| Bug fix | One regression test that fails without the fix |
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

## Bug fixes

- Reproduce the bug first: one test at the lowest level that reaches the real trigger.
  It fails before the fix for the reported reason, and passes after it. Or name an
  earlier check (type, lint rule, schema, boundary assertion) that fails on the same
  fault, shown by running it on the unfixed code; then no separate regression test is
  needed ([review-tests.md](review-tests.md)).
- Add a test at a second level only for a separate risk, such as the wiring between
  callers.
- For hard bugs, follow the `quality-code-design` skill's `debugging.md` reference.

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
   expiry, fix it or delete it.

### New tests that can flake

A new test that touches concurrency, processes, the filesystem, the network, time or
randomness gets a repeat run before merge. Run only the new test, at least 50 times,
and state the count in the pull request. 50 runs show a 1% flake 4 times in 10; 300
runs show it 19 times in 20.

- pytest: `pytest --count=50 -x tests/test_x.py::test_y` (pytest-repeat), or
  `pytest --flake-finder --flake-runs=50` (pytest-flakefinder).
- Rust: `for i in $(seq 50); do cargo nextest run --retries 0 -E 'test(=y)' || break; done`.
- Go: `go test -run '^TestY$' -count=50 ./pkg`.
- Bun: `bun test --rerun-each 50 x.test.ts`.

Add a run under CPU load for a timing-sensitive test. A new test that fails once is
flaky: fix it before merge.

### A flake that fails CI

Flag a flaky test that fails CI at once: create a bead or a follow-up issue that names
the test, the failing run and the suspected cause. Then fix it.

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
- Select affected tests for quick local runs, and run the full suite in CI. Selection by
  file name alone misses tests that depend on the changed code.
- A check that runs only in the merge queue also runs on pull requests that touch its
  inputs, through a path filter, so its failure shows on the pull request and not as a
  queue ejection.
- Put test temp directories under a per-run base (`pytest --basetemp=<dir>`, a per-run
  `TMPDIR`). Keep only the files of failed runs (`tmp_path_retention_policy = "failed"`).
  Leftover `tmp.*` directories exhausted `/tmp` inodes on shared hosts.

Sources: [Software Engineering at Google, ch. 11 and 12](https://abseil.io/resources/swe-book/html/ch12.html),
[Characterization testing](https://michaelfeathers.silvrback.com/characterization-testing),
[Khorikov: structural inspection](https://enterprisecraftsmanship.com/posts/structural-inspection/).
