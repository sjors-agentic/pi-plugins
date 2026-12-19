---
name: ci-github-actions
description: Use when writing GitHub Actions workflows, required checks, matrices, caches, action pinning or build attestation.
metadata:
  opencode/autoinvoke: false
---

# GitHub Actions CI defaults

Language-neutral workflow structure. Language-specific cache and toolchain setup lives in the language plugin's skills.

## One required gate

- One `ci-gate` job is the only required status check. It runs `if: always()`, `needs:` every other job, and fails unless they all passed or were allowed to skip. Branch protection names one check, so adding or renaming jobs never touches repository settings.

  ```yaml
  ci-gate:
    if: always()
    needs: [lint, test, build]
    runs-on: ubuntu-latest
    steps:
      - uses: re-actors/alls-green@<sha> # release/v1
        with:
          jobs: ${{ toJSON(needs) }}
          allowed-skips: build
  ```

- Never put `paths:` or `paths-ignore:` on the trigger of a workflow whose jobs are required checks: a skipped required check stays pending and blocks the merge. Skip inside the workflow instead (a `dorny/paths-filter` job feeding each job's `if:`, with `ci-gate` listing those jobs in `allowed-skips`).

## Matrix and concurrency

- `strategy.fail-fast: false` on OS or version matrices.
- Retries must not erase failures: collect first-attempt failures separately; quarantine needs an owner and expiry. Never auto-accept snapshots in CI.
- Cancel superseded runs on pull requests only; never cancel a `merge_group` run or a push to main:

  ```yaml
  concurrency:
    group: ${{ github.workflow }}-${{ github.event.pull_request.number || github.sha }}
    cancel-in-progress: ${{ github.event_name == 'pull_request' }}
  ```

  Release, publish and deploy workflows never cancel in progress: it leaves a half-published release.
- When two or more agents land PRs in one repository, load `delivery-git-workflow` (`repo-setup-parallel-agents.md`: merge queue and CI lanes).

## Scheduled workflows

Long checks (full mutation, fuzz campaigns, shuffled test runs, drift, dependency rescans) live in their own `scheduled.yml`, never in `ci-gate`.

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

## Speed

- Install tools from prebuilt binaries (`setup-*` actions, `jdx/mise-action`, `taiki-e/install-action`, `cargo binstall`); never compile tools from source on every run.
- Cache keys: OS, toolchain version and a lockfile hash (`hashFiles('**/bun.lock')`). Never key on values that change every run (commit SHA, timestamps) or differ between jobs sharing a cache. Use `restore-keys` for partial hits; the 10 GB per-repository limit evicts old entries.
- Prefer the setup action's built-in cache (`cache: npm`, `enable-cache: true`) over a hand-written `actions/cache` step.
