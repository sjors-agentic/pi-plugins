---
name: ci-github-actions
description: Use when writing GitHub Actions workflows, sjors-agentic/ci-workflows callers, required checks, caches, pinning or releases.
---

# GitHub Actions CI defaults

Language-neutral workflow structure. Language-specific cache and toolchain setup lives in the language plugin's skills.

## Shared workflows

- In the owner's repositories, CI files are thin callers of the reusable workflows
  in `sjors-agentic/ci-workflows`. A caller holds triggers, permissions, concurrency and
  parameters; the job logic lives in ci-workflows, pinned by full SHA. Every CI file
  starts with the Managed CI header. Before you write or change a caller, read
  [references/shared-workflows.md](references/shared-workflows.md). It has the header,
  the pin rule (the full SHA of a release, with its version in a comment) and also covers
  Biome, supply chain, CodeQL, the release App, private repositories on GitHub Free,
  and forks and mirrors.
- A new repository starts from `srobroek/repo-template`, which already holds these callers.
  Do not hand-write its CI.
- The sections below are the structure the shared workflows follow. Apply them
  directly in repositories outside the owner's.

## One required gate

- Make one `ci-gate` job the only required **workflow** check. It runs `if: always()`,
  `needs:` every check job and change detection, never a runner selector, and fails unless each job
  passed or is one the detection marks idle. External app checks (for example a
  license-agreement bot) stay separate required contexts. The detection job emits
  the idle jobs as an output, so a job it selected cannot be skipped unnoticed:

  ```yaml
  changes:
    runs-on: ubuntu-latest
    outputs:
      idle-jobs: ${{ steps.route.outputs.idle }}   # e.g. "test,build" for a docs-only change
    steps:
      - id: route
        run: ...   # writes idle=<comma-separated jobs that this change does not need>
  ci-gate:
    if: always()
    needs: [changes, lint, test, build]
    runs-on: ubuntu-latest
    steps:
      - uses: re-actors/alls-green@<sha> # release/v1
        with:
          jobs: ${{ toJSON(needs) }}
          allowed-skips: ${{ needs.changes.outputs.idle-jobs }}
  ```

  `changes` is not in the allowed skips, so a failed detection fails the gate. A job
  that detection selected and that was skipped anyway also fails it. Branch
  protection names one workflow check, and adding or renaming jobs never touches
  repository settings.
- In a ci-workflows caller, the gate is a job named `ci-gate` that calls
  `ci-gate.yml`, and the required context is `ci-gate / verdict`. A gate job written in the
  repository itself publishes the context `ci-gate`.
- Make the gate strict about what ran. Accept `skipped` only for a job the
  detection marks idle. Reason: a gate that accepts a fixed list of skips passes when
  an expected job is skipped by mistake. Keep an explicit docs-only idle path (every
  routed job idle) and an explicit failing result for a draft PR. Test the gate
  with active plus skipped, failure, cancellation, docs-only and draft inputs.
- Keep required context names stable, and publish them on every run, including
  docs-only and draft runs. Reason: a required name that some runs never publish
  leaves those PRs waiting.
- A required gate waits for every job in its `needs`, so a non-required job in
  that list still blocks the merge queue. Check what each required job `needs`,
  not only the required list. Queue and ruleset rules: `delivery-git-workflow`,
  `references/repo-setup-parallel-agents.md`, section 8.
- Never put `paths:` or `paths-ignore:` on the trigger of a workflow whose jobs are required checks: a skipped required check stays pending and blocks the merge. Skip inside the workflow instead (a `dorny/paths-filter` job feeding each job's `if:`, with `ci-gate` listing those jobs in `allowed-skips`).

## Tests in CI

Before you choose which tests run on which event, or add a retry, a stress run,
mutation testing, coverage, a benchmark or a scan, read
[references/tests-in-ci.md](references/tests-in-ci.md). In short:

- Pull requests run affected tests only, in every language, selected from the
  three-dot diff `base...head`. The merge queue, nightly and release candidate run the
  full suite. An empty selection where tests were expected fails (pytest exit code 5).
- Pull requests build one combined impact target list (`tests-in-ci.md`,
  "Impact targets"): old paths of deletes and renames come from the merge-base map, added
  or modified tests from the head map. They filter to existing files only when they invoke
  the runner.
- Heavy tiers (end-to-end, fuzz, exhaustive matrices, deep scans) run nightly, before a
  release, or in a path-triggered job.
- Mutation testing is report-only on pull requests, with no gate: scoped to the diff
  plus the source covered by changed or deleted tests. The full run is in the
  release-candidate gate only, never nightly or path-triggered. A surviving-mutant gate
  is a future owner decision and is not enabled.
- Repeat and stress runs are nightly and weekly, over the changed and new tests. A pull
  request runs its tests normally and never waits on a repeat; a failure files a bead.
- CodSpeed (simulation) is report-only and runs on push to main (the baseline), pull
  requests, nightly and the release-candidate gate, never in `merge_group`. Walltime
  is allowed in any repository, with no spend guard; a one-line comment on why a benchmark
  needs walltime is optional. A `ci-gate` wait on the CodSpeed check is deferred.
- CodeQL runs nightly and on main releases, never per pull request or in the merge
  queue. semgrep and opengrep run nightly or pre-release.
- Golden-path static checks run in pre-commit and on every pull request: actionlint plus
  zizmor, hadolint, lychee `--offline`, ast-grep. Config schemas split: check-jsonschema
  is the pre-commit hook, Sourcemeta `jsonschema` runs in CI.

## Matrix and concurrency

- `strategy.fail-fast: false` on OS or version matrices.
- Retries must not erase failures: collect first-attempt failures separately; quarantine needs an owner and expiry. Retry one known flaky test as a stopgap with a bead, never a whole job. Never auto-accept snapshots in CI.
- Cancel superseded runs on pull requests only; never cancel a `merge_group` run or a push to main:

  ```yaml
  concurrency:
    group: ${{ github.workflow }}-${{ github.event.pull_request.number || github.sha }}
    cancel-in-progress: ${{ github.event_name == 'pull_request' }}
  ```

  Release, publish and deploy workflows never cancel in progress: it leaves a half-published release.
- When two or more agents land PRs in one repository, load `delivery-git-workflow` (`repo-setup-parallel-agents.md`: merge queue and CI lanes).

## Split long jobs

The merge queue and PR runs wait for the slowest job, so shorten the critical path.

- Split one long job into parallel jobs, one per concern: lint, typecheck, static
  analysis, doctests, generated-file drift checks, and the test suite. Reason: the run
  takes as long as its slowest job, and a failing lint no longer waits behind a long
  build.
- Shard the test suite by partition (nextest `--partition hash:K/N`, vitest or
  Playwright `--shard`). Empty shards are legal.
- For a compiled language, compare two layouts by measurement: each shard builds on a
  shared build cache, or one build is archived and every shard downloads it. Measure
  transfer, rebuild and relocation cost for both. In one measured case the archive
  was 4.9 GB, each shard spent about 5 minutes downloading and extracting it, and two
  tests that run a built helper binary failed after the archive was relocated, so
  building per shard was faster there.
- Read the critical path from job timings (`gh run view <run-id> --json jobs`) and
  tune the slowest job first. In the measured case it was the compile step of a test
  shard, but measure your own.
- Pick the shard count by measurement. Each shard repeats setup and compile, so more
  shards cost runner minutes, and a shared runner pool can make the extra jobs wait
  for a runner longer than they save (`delivery-git-workflow`,
  `references/repo-setup-parallel-agents.md`, section 4).
- Keep the whole-selection zero-test signal when scoped runs (changed crates or
  packages, `related` specs) are sharded. An empty shard is fine. An empty selection
  must be announced or flagged once, not by every shard, and a documented empty scope
  differs from an unexpected one. Reason: six shards that each pass on zero tests
  hide a selection bug.

## Scheduled workflows

Long checks (fuzz campaigns, shuffled and stress runs, the full test suite, drift, dependency rescans) live in their own `scheduled.yml`, never in `ci-gate`. The full mutation run belongs to the release-candidate gate.

- Trigger with `schedule` (off the hour, UTC) plus `workflow_dispatch`; schedules run only on the default branch.
- Shard with a matrix and `fail-fast: false`; upload reports, corpora and crashers with `if: always()`.
- `cancel-in-progress: false`, a `timeout-minutes` on each job, `permissions: contents: read` at the top, `issues: write` only on the job that files the failure. Drift jobs use a read-only OIDC role.

## Supply chain

- Pin every third-party action to a full commit SHA with the version in a comment (`uses: actions/checkout@<40-char sha> # v4.2.2`). `pinact` or `ratchet` pins existing workflows. Pin downloaded binaries and verify them against trusted release metadata.
- One updater owns the pins: Renovate action updates or Dependabot's `github-actions` ecosystem, with cooldowns. Not both.
- Run `pinact run --check`, `actionlint` and `zizmor` when workflows exist.
- `permissions: contents: read` at the top of each workflow; widen per job.
- Attest released artifacts with `actions/attest-build-provenance` (job needs `id-token: write` and `attestations: write`); consumers verify with `gh attestation verify`.
- Prefer OIDC trusted publishing (npm, PyPI) over long-lived tokens. For a first npm publish or a failed one, read [references/npm-publish.md](references/npm-publish.md).

## Releases

- Open release PRs and push release tags with a token from the org's release App,
  minted by `actions/create-github-app-token` in the job that uses it. A PR or tag
  made with `GITHUB_TOKEN` starts no workflow, so its CI never runs. The App and its
  variables: [references/shared-workflows.md](references/shared-workflows.md),
  "Release App".
- Keep release, sign and publish jobs on hosted runners, with `cancel-in-progress:
  false`.

## Speed

- Install tools from prebuilt binaries (`setup-*` actions, `jdx/mise-action`, `taiki-e/install-action`, `cargo binstall`); never compile tools from source on every run.
- Cache keys: OS, toolchain version and a lockfile hash (`hashFiles('**/bun.lock')`). Never key on values that change every run (commit SHA, timestamps) or differ between jobs sharing a cache. Use `restore-keys` for partial hits; the 10 GB per-repository limit evicts old entries.
- Prefer the setup action's built-in cache (`cache: npm`, `enable-cache: true`) over a hand-written `actions/cache` step.
