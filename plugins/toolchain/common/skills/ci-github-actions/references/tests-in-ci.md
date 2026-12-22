# Tests in CI

Read when you choose which tests a workflow runs on which event, add a test tier, a
retry, a stress run, mutation testing, coverage, benchmarks or a static check to CI.
Which tool covers which check is in the `quality-testing` skill's
`references/standard-tools.md`.

## Tests in proportion to the change

| Event | Runs |
| --- | --- |
| Pull request | Affected tests only, in every language, plus the fast static checks; scoped mutation and CodSpeed simulation, both report-only |
| Merge queue | The full suite, plus the fast static checks. No mutation, no CodSpeed |
| Push to the default branch | CodSpeed simulation, which records the baseline pull requests compare against |
| Nightly (`schedule`) | The full suite, the heavy tiers, a repeat of the changed and new tests, CodSpeed simulation |
| Release-candidate gate | The full suite, the full mutation run, the heavy tiers, CodSpeed simulation |
| Weekly (`schedule`) | Wider repeat runs, CodSpeed walltime |

- **Affected selection** (pull requests only; the merge queue, nightly and release
  candidate run the full suite): from the changed files, per package or per crate.
  - Rust: the workspace members that changed, plus their reverse dependencies
    (nextest `-E 'rdeps(<crate>)'`). A shared crate's dependents hold its contract tests:
    a local run that skipped them once passed 4,912 tests and missed three failures that
    CI's 15,361 found.
  - TypeScript and JavaScript: pass the pull request's base, because a bare `--changed`
    sees only staged and unstaged edits and selects nothing in a clean CI checkout:
    `bun test --changed="$BASE_SHA"`, or `vitest run --changed "$BASE_SHA"` (the base
    sha, or `git merge-base <base> HEAD`), or `vitest related --run <impact targets>`.
    In a monorepo the repository's own tool:
    `turbo run test --affected`, `nx affected -t test` or
    `pnpm --filter "...[origin/main]" test`.
  - Python: the changed package plus its dependents (`uv tree --invert` lists them in a
    workspace), from a changed-path map, or pytest-testmon where its data file can be
    kept per base branch.
  - Go: the changed packages plus their reverse dependencies (`gta`).
  - A change to root config, a lockfile or a workflow selects everything, and so does a
    path that no mapping knows: an unknown path never skips tests.
- **Diff base:** the three-dot diff `base...head` (the pull request's own changes),
  never a two-dot diff against a branch or a half-finished merge. In the merge queue the
  base is `merge_group.base_sha`.
- **Impact targets.** One combined target list feeds affected-test selection and
  mutation. Build it once per run, and every per-language recipe consumes it:
  1. List changes with `git diff --name-status -M <merge-base>...HEAD`, where the
     merge base is `git merge-base <base> HEAD`. Keep every path.
  2. Look up the old path of each delete and rename in the **merge-base** coverage map
     or path map (`git show <merge-base>:<map>`, or a merge-base checkout). A pull
     request that deletes only a test still selects the source it protected, even when
     the base branch moved or renamed that test after the branch point.
  3. Look up each added or modified test path in the **head** coverage map, so a test
     edited to cover a module it did not cover before selects that module.
  4. Take the union of the changed source files and the mapped sources.
  5. Filter to files that exist at HEAD only when you invoke the tool; it fails on a
     missing path.
- **An empty selection when tests were expected is a failure.** Treat pytest exit code 5
  ("no tests collected") as a failure in the selection step, not as a pass.
- **Path filtering:** `dorny/paths-filter` is the managed mechanism behind the
  ci-workflows `plan.yml` lanes. Where a step needs the list of changed files, use
  `tj-actions/changed-files` pinned by full SHA to a current release (it was compromised
  in March 2025, CVE-2025-30066, so never by tag).
- **Required checks stay stable** through `ci-gate`: a job that the change does not
  need is skipped and passes the gate (SKILL.md, "One required gate").
- **Heavy tiers** run nightly or before a release, or in a job triggered by the paths
  that feed it: end-to-end and Playwright suites, exhaustive matrices and deep scans.
  Fuzzing is never a pull-request job: it runs nightly or in the release-candidate gate
  (benchhand is the one exception). The full mutation run is not a heavy-tier job: it runs in the release-candidate
  gate only (see Mutation testing).
- **A check that runs only in the merge queue** also runs on pull requests that touch its
  inputs, so its failure shows on the pull request and not as a queue ejection. A job
  that runs only in `merge_group` (for example a wheel build) hid an order dependence
  that a new random-order plugin exposed: the pull request was green and the queue
  ejected it.
- **Local runs follow the same rule:** run the tests of the code you changed and its
  dependents. The queue runs the full suite on the merge group; say no more than
  that in an approval.

## Flakes, retries and stress runs

- Retries are a per-test stopgap with a bead for the fix, never on a whole job or a
  product check (the `quality-testing` skill's `references/maintenance.md`). Use the
  runner's own retry and flaky report: nextest `retries` with `junit.flaky-fail-status`,
  pytest-rerunfailures on one marked test, gotestsum `--rerun-fails`, Playwright
  `retries` with `--fail-on-flaky-tests` on the nightly, Vitest `retry`.
- Quarantine: a marker (`@pytest.mark.quarantine`, a nextest filterset, a `@quarantine`
  tag) with a bead in its reason. The gate excludes it; the nightly runs it.
- **Stress runs** (nextest `--stress-count`, pytest-repeat `--count`, Playwright
  `--repeat-each`) run nightly on changed, new and quarantined tests, and weekly over a
  wider set. The pull request runs its tests normally, with no repeat. A new test that
  touches concurrency, processes, the filesystem, the network, time or randomness gets
  its flakiness check from that nightly or weekly repeat. A repeat failure files a bead
  and never blocks a pull request.
- Codecov Test Analytics is deferred: do not adopt it.

## Mutation testing

- **Pull requests: report-only, no gate.** Mutate the diff plus the mapped sources of
  the combined impact targets (above). Pass the existing files to the runner:
  `cargo mutants --in-diff git.diff`, then `--file <source>` for each mapped source
  (a test-only diff selects no mutants through `--in-diff`); `mutmut` with
  `paths_to_mutate`; Stryker with `--mutate '<globs>'`. Without an explicit target list
  an incremental run has no scope.
- **Full run: the release-candidate gate only, uncached.** No incremental or cached
  results (Stryker without `--incremental`). Never nightly, never path-triggered.
- **No gate on surviving mutants is enabled.** A pull request gate is a future owner
  decision; do not add one.

## Coverage

- Gate on diff coverage only (diff-cover against the merge base, for example 80% of
  changed lines), and start report-only. Never gate on the project total or its drop:
  it punishes deletions and invites padding tests.

## Test cost

- Report total test time, test count and the slowest tests against the last green
  default-branch run, from the JUnit artifacts. Warn when a new test is expensive (the
  `quality-testing` skill's `references/test-budget.md` triggers). Fail only on an
  explicit lane budget.
- Python: `pytest -n auto` (pytest-xdist), and `UV_COMPILE_BYTECODE=1` on `uv sync` to
  cut each worker's start-up.
- Rust: `[profile.dev] debug = "line-tables-only"` shrinks test binaries and links.

## Benchmarks

- **CodSpeed simulation mode** (instruction counts) runs on push to the default branch
  (the baseline), on pull requests, nightly and in the release-candidate gate. It never
  runs in `merge_group`. It is report-only: a hard gate (a `ci-gate` job that waits on
  the CodSpeed check) is deferred and not enabled.
- **CodSpeed walltime** is allowed in any repository, with no spend guard;
  a one-line comment on why a benchmark needs walltime is optional. It is report-only and never runs in
  the merge queue.
- Other benchmarks (criterion, pytest-benchmark, Go `testing.B`, hyperfine) are
  report-only. Never gate on wall time from shared runners.

## Static checks and scans

| Check | Where |
| --- | --- |
| actionlint plus zizmor (auditor or pedantic persona), shellcheck, ast-grep, ruff or biome rules, import-linter, typos, markdownlint-cli2, hadolint (one baseline `.hadolint.yaml` per repository) | pre-commit and every pull request |
| Config schemas: Sourcemeta `jsonschema` | every pull request; check-jsonschema is the pre-commit hook |
| lychee | `--offline` on pull requests; online with a cache nightly |
| semgrep or opengrep | nightly or pre-release |
| CodeQL | nightly and on main releases (not release candidates); never per pull request or in the merge queue |

Every lockfile in the repository is a gate: a dependency change in one workspace member
can leave a separate workspace's lock (a `fuzz/Cargo.lock`) stale. Check each with its
`--locked` command locally before pushing.
