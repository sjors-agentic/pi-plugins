---
name: journeys-guide
description: "Use for user journeys: set up a journeys dir, write, verify, run campaigns, consolidate checkpoints."
---

# Journeys guide

The skills below are hidden from the skill list, so read each one as a file, at the path in
the table (relative to this skill's directory). Before you answer or act, read the matching
file in this same turn, and every other row the task spans. Consolidation is the only task below that this guide
covers itself.

| Situation | Read file |
| --- | --- |
| The repo has no user-journeys directory yet: investigate, interview, scaffold the format | `../journey-init/SKILL.md` |
| Authoring or amending journeys from feature evidence | `../journey-write/SKILL.md` |
| Validating journeys against the running product: all, only those a diff touches, or a fleet-scale campaign with a fix loop | `../journey-verify/SKILL.md` |
| Advancing a journey checkpoint: flush delta logs, prune runs, regenerate the index | this guide, below |

## Helper

The journeys directory holds its own `journeys.py`. Use the `journeys_index` tool (commands `index`, `lint`, `prune`) when it is available. It asks for UI confirmation and refuses in a headless run or subagent. Then run `python3 <journeys-dir>/journeys.py <command> <journeys-dir>` instead.

## Consolidate a checkpoint

Consolidation keeps journey files small and trusted (`FORMAT.md`, "Consolidation checkpoints"). An agent prepares and proposes; only a human blesses. Never consolidate as a side effect of another skill. Read `FORMAT.md`, `README.md` and `INDEX.md` in the journeys directory first.

Propose it for a journey only when its latest run is `pass` at the current version (or the user waives this) and there is something to flush or prune, or a `draft` is ready to become `active`.

Per journey:

1. Build a packet: the journey body (or a summary), version, prior checkpoint, the proposed new checkpoint (today), the exact Δ entries to flush through that date (same-day included), the latest run result and date, the proposed promotion, the prune dry-run deletion list, and open findings for this journey (grep the tracker for `journey: J<id>`). Open findings are a reason to defer.
2. Ask the human to bless each packet, in batches. No blanket approvals for unseen packets. Compare the journey, runs, findings and prune selection to the packet immediately before applying. Any change (including a new Δ entry or a date rollover) invalidates it: keep all entries and the old checkpoint, and ask again.
3. On approval, in one guarded edit:
   - flush only the approved Δ entries dated on or before the new checkpoint, never by date alone. If any remaining entry is dated on or before it, defer.
   - set `last_reviewed:` to the approved date, and promote `draft` → `active` only if agreed.
   - prune only the approved journey: run `prune <journeys-dir> --journey <dir-name> --keep <runs_keep>` without `--yes` first and show the deletion list, then again with `--yes`. `runs_keep` is in README frontmatter. Never omit `--journey` under a per-journey approval.
   - reindex and lint.
4. Commit: `journey(J<id>): consolidate — last_reviewed <date>`.

Report which journeys were consolidated (entries flushed, runs pruned) and which were deferred and why.
