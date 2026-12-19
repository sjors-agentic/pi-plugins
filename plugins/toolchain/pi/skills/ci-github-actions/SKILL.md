---
name: ci-github-actions
description: Use when writing GitHub Actions workflows, srobroek/ci-workflows callers, required checks, caches, pinning or releases.
metadata:
  opencode/autoinvoke: false
---

# GitHub Actions CI defaults

Language-neutral workflow structure. Language-specific cache and toolchain setup
lives in the language plugin's skills when installed.

## Shared workflows

- In the owner's repositories, CI files are thin callers of the reusable workflows
  in `srobroek/ci-workflows`. A caller holds triggers, permissions, concurrency and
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
- Never put `paths:` or `paths-ignore:` on the trigger of a workflow whose jobs are
  required checks. A skipped required check stays pending and blocks the merge.
  Skip work inside the workflow instead: a `dorny/paths-filter` job whose outputs
  feed each job's `if:` and the gate's `allowed-skips`.

## Matrix and concurrency

- Set `strategy.fail-fast: false` on OS or version matrices, so one failing cell
  does not cancel the others and hide whether the failure is platform-specific.
- Shard tests deterministically; collect first-attempt failures separately from
  diagnostic retries. Retries must not erase failures; quarantine needs an owner
  and expiry. Review snapshots explicitly, never auto-accept them in CI.
- Cancel superseded runs on pull requests only. Main keeps a result for every commit,
  so never cancel a `merge_group` run or a push to main.

  ```yaml
  concurrency:
    group: ${{ github.workflow }}-${{ github.event.pull_request.number || github.sha }}
    cancel-in-progress: ${{ github.event_name == 'pull_request' }}
  ```

  On release, publish, or deploy workflows, omit `cancel-in-progress` (or set it
  `false`); cancelling mid-upload leaves a half-published release.
- When two or more agents land PRs in one repository, load `delivery-git-workflow`.
  Its `repo-setup-parallel-agents.md` reference covers the merge queue and the CI lanes.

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

Long checks (full mutation, fuzz campaigns, shuffled or repeated test runs, drift,
dependency rescans) live in their own `scheduled.yml`, never in `ci-gate`:

```yaml
on:
  schedule:
    - cron: "17 3 * * *"   # off the hour; UTC
  workflow_dispatch:
permissions:
  contents: read
concurrency:
  group: ${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: false
jobs:
  mutation:
    runs-on: ubuntu-latest
    timeout-minutes: 120
    strategy:
      fail-fast: false
      matrix:
        shard: [1, 2, 3, 4]
    steps:
      - uses: actions/checkout@<sha> # v4
      - run: just mutate --shard ${{ matrix.shard }}/4
      - uses: actions/upload-artifact@<sha> # v4
        if: always()
        with:
          name: mutation-${{ matrix.shard }}
          path: reports/
```

- Always offer `workflow_dispatch`; schedules run only on the default branch.
- Shard with a matrix and `fail-fast: false`; upload reports, corpora and crashers with
  `if: always()` so a failing run keeps its evidence.
- Do not cancel an in-progress scheduled run; queue or skip the next one.
- Set `permissions: contents: read` at the top; add `issues: write` only on the job that
  files the failure. Pin every action by SHA. Drift jobs use a read-only OIDC role.
- Give each job a `timeout-minutes`.

## Supply chain

- Pin every third-party action to a full commit SHA with the version in a comment
  (`uses: actions/checkout@<40-char sha> # v4.2.2`). `pinact` or `ratchet` pins
  existing workflows.
- Let one updater own pins: configure Renovate action updates, or Dependabot's
  `github-actions` ecosystem, with cooldowns. Do not add a second bot for the same pins.
- Run `pinact run --check`, `actionlint` and `zizmor` when workflows exist. Review
  transitive actions and downloaded artifacts too: downloads need separate version
  pins. Verify their integrity against trusted release metadata; `Trivy`'s March
  2026 compromise included retagged actions and malicious binaries/images.
- Give each workflow `permissions: contents: read` at the top and widen per job.
- Attest released artifacts with `actions/attest-build-provenance`; the job needs
  `id-token: write` and `attestations: write`. Consumers verify with
  `gh attestation verify`.
- Prefer OIDC trusted publishing (npm/PyPI where supported) over long-lived tokens;
  publish provenance and SBOM artifacts, and verify publisher/repository identity
  when consuming attestations. Signatures do not prove code harmless.
- To publish an npm package for the first time, or when an npm publish fails, read
  [references/npm-publish.md](references/npm-publish.md).
- Optional `step-security/harden-runner` monitors runner network access. Use
  `Scorecard` or `poutine` for scheduled assessment, not every-commit gates.

## Releases

- Open release PRs and push release tags with a token from the org's release App,
  minted by `actions/create-github-app-token` in the job that uses it. A PR or tag
  made with `GITHUB_TOKEN` starts no workflow, so its CI never runs. The App and its
  variables: [references/shared-workflows.md](references/shared-workflows.md),
  "Release App".
- Keep release, sign and publish jobs on hosted runners, with `cancel-in-progress:
  false`.

## Speed

- Install tools from prebuilt binaries: the `setup-*` actions (`actions/setup-node`,
  `astral-sh/setup-uv`, `oven-sh/setup-bun`, `jdx/mise-action`),
  `taiki-e/install-action`, or `cargo binstall`. Do not compile tools from source on
  every run (`cargo install`, `go install` of large tools, `pip install` from sdists).
- Cache keys: include the OS, the toolchain version, and a hash of the lockfile
  (`hashFiles('**/bun.lock')`). Never key on values that change every run (commit
  SHA, timestamps) or on environment that differs between jobs sharing a cache, such
  as compiler flags; each such value is a guaranteed miss. Use `restore-keys` for a
  partial hit, and remember the 10 GB per-repository cache limit evicts old entries.
- Prefer the setup action's built-in cache (`cache: npm`, `enable-cache: true`) over
  a hand-written `actions/cache` step when it covers the need.
