# Dependent work and stacked PRs

A merge queue can hold a PR for 40 minutes or more. A dependent task that waits for the merge
leaves its lane idle for that time. So a dependent task starts from the parent's reviewed head,
within the limits below. The `beads-guide` skill's `references/ledger.md` (STACKED DEPENDENTS)
records the same rule in the ledger.

## When a dependent task may start

- A dependent task may start once its parent PR is pr-ready. An approval names the parent's exact
  head, and every PR check passed at that head. The task does not wait for the merge.
- Branch the child from the parent's PR head, and open the child PR with the parent's branch as
  its base: `gh pr create --draft --base <parent-branch>`.
- The child's PR body names its parent on its own line: `Stacked on #<parent PR>`.
- When the child needs one of these from the parent, it waits for the parent to merge:
  - a release or tag built from the parent
  - a migration or deploy that the parent applies first
  - an artifact published from main

## Limits

- A stack is one linear chain of at most 3 unmerged PRs: the parent and two descendants. A queued
  PR counts as unmerged.
- Each PR in a stack has at most one child. When two or more tasks need one parent, use a contract
  first (below).
- Every PR in a stack belongs to the same epic or feature bead. Each child names its parent PR in
  its body and in a bead `related` edge.
- A fourth dependent waits until the bottom PR of the stack merges.

## When the parent changes

- When the parent's head changes, merge the parent branch into the child with
  `git merge origin/<parent-branch>`, then push. Never rebase or force-push a child.
- The merge gives the child a new head, and that head needs its own approval. A narrow-delta review
  is enough when the merge has no conflicts.
- Before the parent lands, retarget each child to the parent's base:
  `gh pr edit <child> --base <parent's base>`. The parent's branch then stays in place until no PR
  targets it.
- The queue can eject the parent, or a review can return `REVISE`. Then its children pause: no
  push, review or enqueue until the parent is pr-ready again. A paused writer stops at its next
  clean push and notes the pause on its bead. Then merge the parent's new head into the child.

## Land a child

- The queue takes a child only after its parent merged. Before you enqueue a child, read the
  parent PR in its `Stacked on` line: its `state` must be `MERGED`. Enqueued or approved is not
  merged.
- After the parent merges, the child's PR diff can still list the parent's changes, because the
  parent landed as a squash commit. The merge result holds only the child's change. Do not merge
  main into the child. The queue tests the combination.

## Fan-out: contract first

When two or more tasks need one interface, land a small contract-or-stub PR first. The dependents
then branch from main and run in parallel against it. Use this pattern by default for fan-out wider
than one child. The steps are in the `beads-guide` skill's `references/contracts-and-stubs.md`.

## Keep lanes full and PRs small

- While a PR waits in the queue, fill every idle lane from the whole `bd ready` set, not only the
  queued PR's dependents. Do not leave a lane asleep on a queued PR.
- Keep each PR to one reviewable change. A small parent reaches pr-ready and merges sooner, and
  so do its children.
