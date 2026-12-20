# Beads pitfalls

## A bead landed in the wrong ledger

- **Symptom:** `bd create` succeeds, but the new id has another repository's prefix, or `bd show <id>` in the target repo says the bead does not exist.
- **Cause:** With `BEADS_DIR` set, `bd` uses that ledger. Without it, `bd` uses the ledger of the directory it runs in, which may be another repo.
- **Fix:** Run `bd` from the target repo (the shell tool's `workdir`) with no foreign `BEADS_DIR` in the environment, and run `bd where` before a first create. To move a misplaced bead, create it again in the right ledger and close the stray one with a reason.

## A repo with `.beads/RETIRED` has no ledger

- **Symptom:** `.beads/RETIRED` exists, or `bd create` was about to run there.
- **Cause:** The regular-file `RETIRED` marker opts the repo out of Beads.
- **Fix:** Create no bead in any ledger for work in that repo. For the PR rules, see the retired-ledger entry in the delivery-git-workflow skill's `references/pitfalls.md`.

## A `bd` write fails with a lock or busy message

- **Symptom:** `bd` fails with a message that names a lock, a busy store or a held write.
- **Cause:** Another writer holds the store.
- **Fix:** Retry the same command up to three times with a short wait, then report the message verbatim. Never delete a lock file or start a Dolt server.

## A claimed bead is back in `bd ready`

- **Symptom:** `bd show <id>` reports `open` with no assignee for a bead you claimed, or `bd heartbeat <id>` fails.
- **Cause:** A claim holds a five-minute lease. Nothing renews it for you; an idle session's lease lapses, and `bd reclaim` returns the bead to ready.
- **Fix:** Run `bd show <id>`. If no other actor holds it, claim it again with `bd update <id> --claim`.

## A dependent waits for its parent's merge

- **Symptom:** The parent PR is approved at its head with green CI, or sits in the merge queue. Its dependent stays out of `bd ready`, and lanes sit idle.
- **Cause:** The dependent still has a `blocks` edge on the parent, and the parent closes only at its merge.
- **Fix:** When the stack limits allow, stack the dependent: record `stacked_on` and the `stacked` label, then swap the edge to `related` in one `bd batch` (STACKED DEPENDENTS in [ledger.md](ledger.md)). Keep the edge when the dependent needs a release, a deploy or an artifact from main.

## A stub count reads zero for a list of statuses

- **Symptom:** `bd count --label stub --status open,in_progress` prints `0`, but `bd list` with the same filters lists stub beads.
- **Cause:** `bd count` returns 0 for a comma-separated status list (bd 1.3.1 and 1.4.0). Upstream: [gastownhall/beads#8502](https://github.com/gastownhall/beads/issues/8502).
- **Fix:** Count with `bd list --label stub --status open,in_progress,blocked,deferred --limit 0 --json | jq length`.

## Nest a molecule under an epic that blocks on one of its steps

- **Symptom:** `bd update <root> --parent <epic>` fails with "adding dependency would create a cycle".
- **Cause:** The epic blocks on a step of its own child molecule, so the parent-child link would close a loop.
- **Fix:** Run `bd dep remove <epic> <step>`, then `bd update <root> --parent <epic>`. Never add a `blocks` edge from an epic to a step of its own molecule.

## Every child of an epic left `bd ready`

- **Symptom:** `bd ready` omits steps or tasks with no open blocker of their own. `bd blocked --json` lists each as blocked by its parent epic.
- **Cause:** bd marks every child of a blocked parent blocked, so one open `blocks` edge on the epic freezes all its children.
- **Fix:** Replace the edge with `related` (`bd dep remove <epic> <other>`, then `bd dep add <epic> <other> --type related`) and put the real order on task edges.

## The hygiene scan read another repository's ledger

- **Symptom:** `store` in the scan output is not the `.beads` you meant, or the slice has ids with an unexpected prefix.
- **Cause:** `bd` resolves `BEADS_DIR` before the working directory, so a stale export wins.
- **Fix:** Compare `store` with `bd where`. For another repository, run the scan from its root with `BEADS_DIR` unset.

## A check found nothing in a ledger that has the defect

- **Symptom:** `bd find-duplicates` or `bd dep cycles` is empty although a known duplicate or cycle exists.
- **Cause:** bd 1.4.0 refuses cycles and ancestor blocks at write time, so only older ledgers hold them. `bd duplicates` matches identical content only; similar titles need `bd find-duplicates`.
- **Fix:** Check the scan's `warnings` for a failed bd command first. For a known pair, run `bd find-duplicates --threshold 0.3`.

## bd refuses a ledger that an older bd created

- **Symptom:** After bd 1.4.0 is installed, a command on an existing ledger, a read included, is refused. The message names `bd migrate schema` and often `BD_ALLOW_MIGRATE`.
- **Cause:** bd 1.4.0 moves a ledger to a new schema, one way: no bd 1.3.x can use it afterwards (the bd 1.4.0 release notes, "Before you install").
- **Fix:** Stop work on that ledger and report the refusal text. Never run `bd migrate schema` or `bd migrate --force`, and never set `BD_ALLOW_MIGRATE` or `BD_ALLOW_REMOTE_MIGRATE`. The upgrade order across every client of the ledger is the operator's.
