# Worktrunk pitfalls

## `wt switch` killed mid-provisioning

- **Symptom:** `wt switch` ends with a tool timeout or `SIGTERM`, and the worktree exists but has missing modules, missing ignored directories or a dirty `git status`.
- **Cause:** `wt switch` runs the pre-start hook in the foreground, and a short shell timeout kills it with SIGTERM. The worktrunk plugin raises a shorter timeout on a `wt switch` bash call to 600 seconds, and leaves a call with no timeout alone.
- **Fix:** Pass a timeout of 600 seconds or more on every `wt switch` call. Afterwards run `git status` in the new worktree and read `wt config state logs --format=json`. If the worktree is half provisioned, remove it with `wt remove` and create it again; do not repair it by hand.
