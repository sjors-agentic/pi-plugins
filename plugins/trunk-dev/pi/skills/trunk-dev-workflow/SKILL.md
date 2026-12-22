---
name: trunk-dev-workflow
description: Use when branching, landing on main, opening or merging a PR/MR, adding or removing a feature flag, or semantic-release.
---

# Trunk-based delivery

For changes that land in a repository with CI or automated releases. PR mechanics, review and the landing method are in `delivery-git-workflow` (GW-7 title, GW-10 landing method); this skill adds only the trunk rules.

1. **Small batches.** Split work into independently testable changes and keep the default branch releasable.
2. **Short-lived topic branch**, merged within hours or about two days and deleted after merge. No long-lived `next` or `rc` branch to accumulate development. The one exception is the `stable` branch of a GitLab repository with release slices: it gets no commits, and only fast-forwards to a commit of `main` (`references/release-candidates.md` of `trunk-dev-release-setup`).
3. **One branch per work bead.** Claim the bead before cutting the branch; its `started_at` is the branch-age clock. Parallel or stacked work goes in child beads of an epic; a stack follows the limits in `references/stacked-prs.md` of the delivery-git-workflow skill. A re-cut branch gets a fresh bead.
4. **Open the MR/PR early** with a truthful Conventional Commit title (GW-7) and the `Flag:` line when it applies. CI must pass before merge; restore a green default branch promptly if a merge breaks it.
5. **Squash** into the default branch where GW-10 permits: the title is the release subject. `feat` is a delivered capability, `fix` a correction, `perf` a speed-up, `revert` a reversal; mark breaking changes as the release tool requires. A lead that integrates its workers' branches into its own PR branch preserves history with `wt merge <target> --no-squash --no-ff`. Land each PR on the default branch; keep no epic branch that collects reviewed PRs.
6. **Release every qualifying merge** from the default branch, with no periodic batch on `next` or `rc`. A repository whose ledger sets `release.model rc` cuts release candidates per slice instead (`references/release-candidates.md`).
7. **Test unreleased work from its exact change:** a branch install, a pinned SHA or a CI artifact tied to the SHA. A published prerelease channel is an opt-in exception for real external testers, never a second trunk.

On GitHub, land through a merge queue with two CI lanes and enqueue with `delivery_land`; never merge main into a PR branch, except a PR in a stack (`stacked-prs.md`) and the verified stale-head lint case (`pitfalls.md`); both are listed in `delivery-git-workflow`'s `repo-setup-parallel-agents.md`.

Load a skill by id for these situations: a `feat` change, a PR `Flag:` line or a default-off flag rollout, `trunk-dev-feature-flags`; semantic-release on GitHub or GitLab, `trunk-dev-release-setup`.

## Enforce it on the forge

The plugin's advisories are best-effort hints for the shell command forms they parse; nothing locally refuses a non-conventional commit or a direct push. Enforce at the server:

- Protect the default branch: no direct pushes, merge only through an MR/PR with a required passing pipeline, squash merge. Only the semantic-release bot identity may push the release commit and tags.
- Fail the pipeline when the MR/PR title (the future squash subject) is not a Conventional Commit, for example commitlint on `$CI_MERGE_REQUEST_TITLE` or the pull-request title.
- Fail it when a `feat` or breaking description has no `Flag:` line, or `Flag: none` without a reason.

## Keep skip-CI markers out of commit, MR and PR text

GitHub skips workflow runs for `[skip ci]`, `[ci skip]`, `[no ci]`, `[skip actions]` or `[actions skip]` in a commit message, and GitLab skips the pipeline for `[skip ci]` or `[ci skip]` in a commit message or MR title, even when quoted as prose. Do not put one in a commit message, title or description unless the change must not run CI. The one routine use is the release bot's own release commit. The trunk-dev plugin appends a reminder after a commit, MR or PR shell command whose text contains one; it does not stop the command.
