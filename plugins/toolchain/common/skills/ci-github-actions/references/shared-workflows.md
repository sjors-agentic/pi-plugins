# Shared workflows: sjors-agentic/ci-workflows

The owner's repositories, in every org and on the personal account, get their CI from the reusable
workflows of `sjors-agentic/ci-workflows` (public). The repository's own workflow files are thin callers. The
ci-workflows README lists the catalog, and `docs/<workflow>.md` there documents each workflow's inputs,
outputs, secrets and the caller permissions it needs. Read that doc before you wire a workflow.

## Thin callers

A caller file holds the triggers, a top-level `permissions: {}`, `concurrency`, and jobs that call a shared
workflow with parameters. It has no `steps:` of its own. Reason: one fix in ci-workflows then reaches every
repository through a pin bump.

Every CI file starts with this header:

```yaml
# Managed CI: do not edit job logic here. Change parameters, or the shared workflows in sjors-agentic/ci-workflows.
```

To change what a job does, change a parameter in the caller, or change the shared workflow in a
ci-workflows PR. A check that only one repository needs stays a local job, with a comment that says why it
is not shared.

```yaml
# Managed CI: do not edit job logic here. Change parameters, or the shared workflows in sjors-agentic/ci-workflows.
name: ci
on:
  push:
    branches: [main]
  pull_request:
    types: [opened, synchronize, reopened, ready_for_review]
  merge_group:
    types: [checks_requested]
  workflow_dispatch:
permissions: {}
concurrency:
  group: ci-${{ github.event.pull_request.number || github.run_id }}
  cancel-in-progress: ${{ github.event_name == 'pull_request' }}
jobs:
  lint:
    uses: sjors-agentic/ci-workflows/.github/workflows/lint.yml@8aa81b8611f7c8ff7c79ab7edc784712b1ebffad # v1.1.0
    permissions:
      contents: read
  supply-chain:
    uses: sjors-agentic/ci-workflows/.github/workflows/supply-chain.yml@8aa81b8611f7c8ff7c79ab7edc784712b1ebffad # v1.1.0
    permissions:
      contents: read
  ci-gate:
    if: always()
    needs: [lint, supply-chain]
    uses: sjors-agentic/ci-workflows/.github/workflows/ci-gate.yml@8aa81b8611f7c8ff7c79ab7edc784712b1ebffad # v1.1.0
    with:
      needs: ${{ toJSON(needs) }}
      plan-adapter: none
```

- Pin each call to the full commit SHA of a release, with the release tag in a comment. The examples pin
  v1.1.0 (`8aa81b8611f7c8ff7c79ab7edc784712b1ebffad`). Never use `@v1` or another moving tag in a caller you commit. Look up the
  current release with `git ls-remote --tags https://github.com/sjors-agentic/ci-workflows`, and pin the SHA
  of the newest `vX.Y.Z` tag. Renovate bumps the pins, and the version comment with them, when the
  repository extends `github>sjors-agentic/ci-workflows//renovate/default`.
- Grant permissions on the calling job. GitHub checks a called workflow's permissions against the caller's
  grant before the run, also for a job that `if:` skips.
- Pass each secret by name. Never use `secrets: inherit`.
- A called job reports as `<caller job> / <called job>`. A caller of `ci-workflows` names its gate job
  `ci-gate`, so the required context is `ci-gate / verdict`. A gate job written in the repository itself
  publishes the context `ci-gate`. Use the form the repository's ruleset already requires
  (`delivery-git-workflow`).

## Lint: Biome for JavaScript and TypeScript

Biome lints and formats JavaScript and TypeScript: `biome check` in the prek hook on changed files, and
`biome ci` on full runs. Add ESLint or Prettier only for a gap Biome has, such as a rule set it lacks, and
name that gap (`lang-typescript-quality`).

## Supply chain

- Call `supply-chain.yml` from `ci.yml` on `pull_request` and `merge_group`, with no `paths:` on the
  trigger, and gate it in `ci-gate`.
- On a pull request, osv-scanner always runs, and an ecosystem auditor runs only when the PR changed its
  files, or when a full-scan trigger or a forced language applies. In the merge queue, it compares
  `merge_group.base_sha` with `head_sha` against the ecosystem path table
  ([supply-chain-paths.yml](https://github.com/sjors-agentic/ci-workflows/blob/v1.1.0/docs/supply-chain-paths.yml)).
  When no changed file matches, it finishes as a no-op success. A change under `.github/workflows/`,
  `.github/actions/`, `mise.toml` or a policy file runs every auditor.
- A weekly workflow runs it in full, and uploads the SARIF through `sarif-upload.yml`. Only that upload
  job gets `security-events: write`.

## CodeQL

`codeql.yml` accepts `schedule` and `workflow_dispatch`, and fails on any other event. Schedule it nightly,
and dispatch it for each main release (not for release candidates). Never run it per pull request or in
the merge queue. It is
never a required check. Public repositories call it, and private ones that have Code Security. Turn
CodeQL default setup off.

## Release App

Every org has the same release App, `sjorsr-release-bot` (App ID 4255851). Its credentials are set at org
level:

| Name | Value |
| --- | --- |
| `vars.RELEASE_APP_CLIENT_ID` | `Iv23lijF9aE9eq9d2gAy` |
| `secrets.RELEASE_APP_PRIVATE_KEY` | the App's private key |
| `vars.RELEASE_APP_BOT_LOGIN` | `sjorsr-release-bot[bot]` |

- Mint the token with `actions/create-github-app-token`, pinned by SHA, inside the job that uses it. A
  token does not cross jobs.
- A release PR or a tag pushed with the App token starts CI. One made with `GITHUB_TOKEN` does not.
- Pass `app-client-id: ${{ vars.RELEASE_APP_CLIENT_ID }}` and the `app-private-key` secret to
  `release-please.yml`.
- The release App key lives in the owner's password manager. Never read or print it
  (`project-secrets`).

## Private repositories on GitHub Free

- They cannot read org secrets or variables. They need repository copies of the `RELEASE_APP_*` values.
  The template's `scripts/setup-repo.sh` sets them.
- They have no rulesets, so no required checks and no merge queue. `ci-gate / verdict` is a signal there,
  and nothing blocks a red merge. Land with `delivery_land` and `requireGreenChecks`
  (`delivery-git-workflow`).
- Artifact attestations need a public repository or Enterprise Cloud.

## Forks and mirrors

A fork or a mirror keeps GitHub Actions disabled and gets no ci-workflows callers. Reason: the upstream
workflows run on every sync push. One push to a fork's main once used about 990 hosted job-minutes.
Turning Actions off is a repository setting, so propose it to the owner:
`gh api -X PUT repos/<owner>/<repo>/actions/permissions -F enabled=false`.
