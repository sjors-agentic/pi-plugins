---
name: worktrunk-worktrees
description: "Use before editing a repo that uses Worktrunk (wt): work in a linked worktree, never the canonical checkout."
---

# Worktrunk worktrees

Work inside a git linked worktree of the project, never in its canonical checkout. Create one with:

```sh
wt switch -y --create --no-cd --base <base-commit> --format json <branch>
```

Read the path from the `path` field of the JSON. `--base` takes a commit and defaults to the default branch's tip; concurrent workers pass the run's recorded base commit so every branch is cut from the same point. Pass a long timeout (see [references/pitfalls.md](references/pitfalls.md)).

- Pass file tools an absolute path under your own worktree; a relative path resolves against the session directory, which may be the canonical checkout. For shell commands set `workdir` to the worktree or use `-C <worktree>`.
- Provisioning runs in the post-start hook in the background. If a test, typecheck or dev server fails at once with missing-module or missing-type errors, read `wt config state logs --format=json`, wait for the hook, and retry before debugging source.
- `wt merge <target>` merges the current branch, so run it from the source worktree. A worker-to-epic merge passes `--no-squash --no-ff`. Nothing refuses a merge that breaks this.
- When the project has a ledger, claim the bead before creating the branch or worktree. If the claim is refused, treat the bead as taken and do not release another actor's claim.
