# Tests in CI

Read when you choose which tests a workflow runs on which event, add a test tier, a
retry, a stress run, mutation testing, coverage, benchmarks or a static check to CI.
Which tool covers which check is in the `quality-testing` skill's
`references/standard-tools.md`.

## Tests in proportion to the change

| Event | Runs |
| --- | --- |
| Pull request and merge queue | Affected tests only, plus the fast static checks |
| Nightly (`schedule`) | The full suite, and the heavy tiers |
| Release-candidate gate | The full suite, full mutation run, and the heavy tiers |
| Weekly | Wider stress runs |

- **Affected selection:** from the changed files, per package or per crate.
  - Python: a changed-path map per package, or pytest-testmon where its data file can be
    kept per base branch.
  - JS: `turbo run test --affected`, `nx affected -t test` or
    `pnpm --filter "...[origin/main]" test`, where the repository already uses that tool.
  - Cargo: the workspace members that changed, plus their reverse dependencies
    (nextest `-E 'rdeps(<crate>)'`). A shared crate's dependents hold its contract tests:
    a local run that skipped them once passed 4,912 tests and missed three failures that
    CI's 15,361 found.
- **Diff base:** the three-dot diff `base...head` (the pull request's own changes),
  never a two-dot diff against a branch or a half-finished merge. In the merge queue the
  base is `merge_group.base_sha`. Keep only files that exist in the tree.
- **An empty selection when tests were expected is a failure.** Treat pytest exit code 5
  ("no tests collected") as a failure in the selection step, not as a pass.
- **Path filtering:** `dorny/paths-filter` is the managed mechanism behind the
  ci-workflows `plan.yml` lanes. Where a step needs the list of changed files, use
  `tj-actions/changed-files` pinned by full SHA to a current release (it was compromised
  in March 2025, CVE-2025-30066, so never by tag).
- **Required checks stay stable** through `ci-gate`: a job that the change does not
  need is skipped and passes the gate (SKILL.md, "One required gate").
- **Heavy tiers** run nightly or before a release, or in a job triggered by the paths
  that feed it: end-to-end and Playwright suites, fuzzing, full mutation runs,
  exhaustive matrices and deep scans.
- **A check that runs only in the merge queue** also runs on pull requests that touch its
  inputs, so its failure shows on the pull request and not as a queue ejection. A job
  that runs only in `merge_group` (for example a wheel build) hid an order dependence
  that a new random-order plugin exposed: the pull request was green and the queue
  ejected it.
- **Local runs follow the same rule:** run the tests of the code you changed and its
  dependents. The queue runs the full selection on the merge group; say no more than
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
  `--repeat-each`) run nightly on changed and quarantined tests, and weekly over a wider
  set. They never fail a pull request; a failure files a bead.
- Codecov Test Analytics is optional, on public repositories only.

## Mutation testing

- On pull requests: diff-scoped and report-only (`cargo mutants --in-diff`, mutmut or
  Stryker on the changed files). Once a repository has shown the scoped run is stable,
  gate on surviving mutants in changed lines.
- When a pull request changes or deletes tests, also mutate the source those tests
  covered, so a lost kill shows.
- The full run happens before a release, in the release-candidate gate, not nightly.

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

- Gate only on instruction counts: CodSpeed in simulation mode, with a wide threshold.
  Never gate on wall time from shared runners. Other benchmarks (criterion,
  pytest-benchmark, Go `testing.B`, hyperfine) are report-only.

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
