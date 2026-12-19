---
name: trunk-dev-release-setup
description: Use to configure release automation with the tool chosen by the project, including semantic-release or release-please where available.
---

# Set up release automation

Use for configuring, adding or debugging automated releases from the project's chosen tool: semantic-release, release-please, release notes, multi-manifest version sync and the CI credentials. GitLab does not support release-please. On GitHub it is an alternative that opens a release PR instead of releasing from each qualifying merge; for its App token, variables, first-release changelog fold and pre-release checks read [references/release-please.md](references/release-please.md).

Release from the protected default branch. Follow the repository's package manager, CI conventions, version files and release policy, and keep an existing release tool rather than introducing another. The sections below use semantic-release.

## 1. Check the release contract

Confirm the default branch, commit type policy, all version-bearing manifests, CI provider and tag format. The squash subject is the release unit, and a breaking change must use the syntax the configured analyzer recognises. Use the project's package manager and commit the lockfile.

Baseline: semantic-release `25.0.9` bundles `conventional-changelog-writer` 8, so use `conventional-changelog-conventionalcommits` `9.x`; preset 10.x needs writer 9 and fails while generating notes. Keep core and plugin versions locked. Add the plugins the project needs in release order: commit analyzer, notes generator, `@semantic-release/changelog` and `@semantic-release/git` (GitLab path only; on GitHub nothing pushes to the default branch), `@semantic-release/exec` (version sync), and the forge publisher (`@semantic-release/gitlab`, or `@semantic-release/github` on GitHub).

## 2. Synchronise every version manifest

Reuse or write one script that sets every released manifest's version from a target version, with a check-only mode that exits nonzero on a stale version without rewriting. Run check-only in ordinary CI. On GitLab, run the update in semantic-release's prepare step, before the changelog and git commit, so the release commit holds the full set. On GitHub, land manifest bumps through a pull request in the merge queue: the release-please release PR carries them, or the repository keeps versions out of committed manifests when semantic-release only tags. Do not hand-bump manifests separately.

## 3. Establish the baseline

Before the first automated run, create and push a baseline tag for the current released version on the commit that represents it, in semantic-release's tag format and not already naming another commit. Without it the first run treats the whole history as unreleased.

## 4. Forge protection and credentials

Protect the default branch as `trunk-dev-workflow` ("Enforce it on the forge") says: no direct pushes, an MR/PR with a required passing pipeline, squash, a pipeline job that validates the title as a Conventional Commit, and a failing check for a `feat` or breaking description without a `Flag:` line (`default off` form, `enable` form, or `Flag: none -- <reason>`). The plugin's advisories are local hints, not the enforcement boundary.

**GitLab.** Create a project access token whose bot has the Maintainer role and the `api` and `write_repository` scopes, stored as masked and protected `GITLAB_TOKEN`. `CI_JOB_TOKEN` cannot push the release commit or open MRs. Limit the release job to the default branch, and allow only that bot to push the release commit and tags.

**GitHub.** Authenticate the release job with the shared release GitHub App; never a personal or per-repository token. Install the App on the repository and set the variable `RELEASE_APP_CLIENT_ID` and secret `RELEASE_APP_PRIVATE_KEY`. Never add the App, agents or admin roles as a bypass actor: the ruleset keeps `bypass_actors: []` and the App cannot push to the default branch. The job pushes no commit to the default branch. Use release-please, where the App token opens the release PR that lands through the merge queue and creates the tag and release after that merge, or semantic-release configured to commit nothing (no `@semantic-release/git`, no version or changelog commit), so it only creates the tag and GitHub release. Mint the token with `actions/create-github-app-token` pinned to a commit SHA:

```yaml
- id: app-token
  uses: actions/create-github-app-token@<sha> # v3
  with:
    client-id: ${{ vars.RELEASE_APP_CLIENT_ID }}
    private-key: ${{ secrets.RELEASE_APP_PRIVATE_KEY }}
- uses: actions/checkout@v4
  with:
    token: ${{ steps.app-token.outputs.token }}
- run: npx semantic-release
  env:
    GITHUB_TOKEN: ${{ steps.app-token.outputs.token }}
```

Commits the App pushes start CI normally, unlike ones made with `GITHUB_TOKEN`. Keep the job on the default branch and the App secret away from fork pipelines.

## 5. Keep the release commit from looping CI (GitLab)

This applies only to the GitLab path, where the git plugin pushes a release commit. On GitHub no release commit reaches the default branch, so skip it.

Give the git plugin a message such as `chore(release): ${nextRelease.version} [skip ci]`. Put the marker nowhere else: it suppresses the pipeline of an MR title or ordinary commit even when quoted as prose.

## 6. Verify

1. `semantic-release --dry-run` on a branch with representative Conventional Commits: expect the right previous tag, next version and notes, with nothing published.
2. In a throwaway bare repository with a minimal history and baseline tag, run the full release without the forge plugin and check the result: on GitLab the release commit and synchronised manifests, on GitHub the tag only, with no new commit.
3. Run the first protected-branch pipeline with the real credentials. On GitLab the job's authorisation output must include `Allowed to push`. On GitHub with release-please, the App must have opened the release PR, it must have landed through the merge queue, and the tag and release must exist after the merge. With tag-only semantic-release, the tag and release must exist and no commit be pushed to the default branch. Do not change branch permissions or the ruleset to make either pass; fix the App installation, variables or workflow. If it fails, fix token identity, scopes, protection or job rules before retrying.
4. Run `reuse lint` where the repository uses REUSE (`license-picker`, `references/reuse.md`).

## 7. Stale-branch job (Beads repositories)

A repository with a Beads ledger gets the daily `stale-bead-branches` job. Copy the template from `templates/` without renaming the job: `stale-branches.github.yml` to `.github/workflows/trunk-dev-stale-branches.yml` (its `on: schedule` starts it once merged), or `stale-branches.gitlab-ci.yml` into `.gitlab-ci.yml` plus `glab schedule create --cron "17 9 * * *" --cronTimeZone UTC --ref <default-branch> --description "trunk-dev stale branches"`. The job bootstraps the ledger from `refs/dolt/data` (it pushes nothing), lists in-progress beads with a `branch` key whose `started_at` is older than `TRUNK_DEV_STALE_HOURS` (default 48) and fails when any is stale. The templates pin `bd` 1.4.0 (minimum 1.4.0).

## 8. Release candidates

When the Beads ledger sets `release.model rc`, configure candidate releases as [references/release-candidates.md](references/release-candidates.md) describes.
