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
- Re-read the parent when you open the child PR. When it already merged, never recreate the
  parent's branch. Instead:
  1. Get P, the head the parent landed with: `gh pr view <parent> --json headRefOid`. When its
     branch is gone, fetch `refs/pull/<parent>/head`.
  2. Make sure the child holds P. Run the merge of step 2 of "Land a child", and check the
     child's change as that step says.
  3. Push, and open the child PR against the parent's base. Its CI and approval then follow as for
     any PR, with no second merge.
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

- No PR in a stack rebases or force-pushes: not while it has an open child or parent, and not
  after its parent landed.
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
   `Stacked on` line, `gh pr view <parent> --json state,baseRefName,headRefOid`. The parent's
   `state` must be `MERGED`, and both PRs must name the same base. An approved or queued parent is
   not merged. The parent's `headRefOid` is P, the head it landed with. When your clone lacks
   P, fetch it with `git fetch origin refs/pull/<parent>/head`. When
   `git merge-base --is-ancestor <P> HEAD` fails, merge P into the child first.
2. Bring the landed parent into the child, every time. The parent landed as a squash commit, so
   the base no longer holds the parent's commits. A plain merge, and the queue's own merge, would
   use the old merge base. A child's edit to the parent's lines then conflicts (add/add), and a
   file the child deleted can come back with no conflict at all. Merge through a commit that
   records the base as holding P:

   ```sh
   git fetch origin
   x=$(git commit-tree "origin/<base>^{tree}" -p origin/<base> -p <P> -m "<base> after #<parent> landed")
   git merge "$x" -m "Merge <base> after #<parent> landed"
   ```

   Resolve a conflict as in any merge. Then compare `git diff origin/<base> HEAD` with
   `git diff <P> <child head before the merge>`. They show the same change, apart from your
   conflict resolutions. Push, wait for green CI, and get an independent approval of the new head.
3. Enqueue the approved head, or land it where the repository has no queue.

A PR in a stack takes the base by merge, never by rebase. This covers a child in step 2, and any
stack PR whose merge with the base conflicts or whose branch protection requires an up-to-date
branch. A PR whose `Stacked on` parent landed takes its first update after that landing through
step 2, even when it is now the bottom PR. The original bottom PR, and any PR after its step 2,
merges `origin/<base>` directly, because its history then holds the base. Every other PR follows
the repository's own rule.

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
