# Dependent work and stacked PRs

A merge queue can hold a PR for 40 minutes or more. A dependent task that waits for the merge
leaves its lane idle for that time. So a dependent task starts from the parent's reviewed head,
within the limits below. The `beads-guide` skill's `references/ledger.md` (STACKED DEPENDENTS)
records the same rule in the ledger.

## When a dependent task may start

- A dependent task may start once its parent PR is pr-ready. An approval names the parent's exact
  head, and every PR check passed at that head. The task does not wait for the merge.
- Branch the child from that approved head, and open the child PR with the parent's branch as its
  base: `gh pr create --draft --base <parent-branch>`. When the parent's live head
  (`gh pr view <parent> --json headRefOid`) differs from the approved head, wait until the new head
  is pr-ready.
- The child's PR body names its parent on its own line: `Stacked on #<parent PR>`.
- When the child needs one of these from the parent, it waits for the parent to merge:
  - a release or tag built from the parent
  - a migration or deploy that the parent applies first
  - an artifact published from main

## Limits

- A stack is one linear chain of at most 3 unmerged PRs: the parent and two descendants. A queued
  PR counts as unmerged.
- Each PR in a stack has at most one child. When two or more tasks need one parent, none of them
  stacks: use a contract first (below).
- Every PR in a stack belongs to the same epic or feature bead. Each child names its parent PR in
  its body and in a bead `related` edge.
- A fourth dependent waits until the bottom PR of the stack merges.
- The orchestrator of the epic admits children. No other dispatcher stacks on the same parent.

## When the parent changes

- No PR in a stack rebases or force-pushes while it has an open child or parent in the stack.
- When the parent is pr-ready at a new head, merge that head into the child with
  `git merge <new parent head SHA>`, then push.
- Each merge gives the child a new head. That head needs green CI and its own approval from an
  independent reviewer. A narrow-delta review is enough when the merge had no conflicts.
- Before the parent lands, retarget each child to the parent's base:
  `gh pr edit <child> --base <parent's base>`. The parent's branch then stays in place until no PR
  targets it.
- The queue can eject the parent, or a review can return `REVISE`. Then its children pause until
  the parent is pr-ready again. Take each child PR out of review with `gh pr ready <child> --undo`.
  Its writer stops at its next clean push and records that SHA and the pause on its bead. Nobody
  reviews or enqueues a paused child.

## Land a child

1. Read the child's `gh pr view <child> --json body,baseRefName` and the parent named in its
   `Stacked on` line, `gh pr view <parent> --json state,baseRefName`. The parent's `state` must be
   `MERGED`, and both PRs must name the same base. An approved or queued parent is not merged.
2. Check the child against the landed base. The parent landed as a squash commit, so a child that
   edits the parent's lines conflicts with it (add/add). Run
   `git merge-tree --write-tree origin/<base> HEAD`.
   - Exit 0: `git diff origin/<base> <tree>` with the printed tree lists only the child's change.
     Go to step 3.
   - A conflict: merge the base into the child with `git merge origin/<base>`. Resolve each
     conflict in the parent's lines to the child's side, because the child already holds the
     parent's change. Check that `git diff origin/<base>...HEAD` lists only the child's change. Push,
     wait for green CI, and get an independent approval of the new head.
3. Enqueue the approved head.

Merging the base into a PR branch is allowed only here: for a stacked PR whose merge with the
base conflicts. Every other PR takes main by rebase, or not at all where a queue tests it.

## Fan-out: contract first

When two or more tasks need one interface, land a small contract-or-stub PR first. The dependents
then branch from main and run in parallel against it. Use this pattern by default for fan-out wider
than one child. The steps are in the `beads-guide` skill's `references/contracts-and-stubs.md`.

## Keep lanes full and PRs small

- While a PR waits in the queue, fill every idle lane from the whole ready set,
  `bd ready --limit 0`, not only the queued PR's dependents. Do not leave a lane asleep on a queued
  PR.
- Keep each PR to one reviewable change. A small parent reaches pr-ready and merges sooner, and
  so do its children.
