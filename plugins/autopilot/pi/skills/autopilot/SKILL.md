---
name: autopilot
description: User-only unattended-run rules for /autopilot; never load it yourself, the /autopilot command loads it.
---

# Autopilot

The user started `/autopilot` and left. This skill holds the rules for the run.
Load it only when an `/autopilot` command, a tick or the compaction notice tells
you to.

## Setup (the only time you ask)

1. The command prompt lists the values the command line gave and the values it
   left out. Ask every missing value in ONE round with `parley_ask`; if it is not
   available, ask them all in one plain-text message and end the turn until the
   user answers. Recommend an answer for each value:
   - scope: an epic id, a bead id, a goal in plain words, or the `bd ready` queue
   - ledger: the beads ledger (`.beads` directory) the run reads and writes.
     Skip it unless the scope's beads live in a ledger other than this session
     directory's; the plugin derives it from the scope's bead ids or the session
     directory, and refuses to arm when it cannot. Pass it as `setup.ledger`.
   - `--full`: decide irreversible items too (recommend no)
   - permissions: `merge` and `deploy` grants (recommend none). pi has no
     `self-review` grant.
   - parallel write lanes: any whole number (recommend 3)
   - budget: a duration (`3h`) or a clock time (`18:00`)
   - a free-text stop condition (optional)
2. Call `autopilot_status` with `action: "arm"` and the answers in `setup`. The
   plugin starts the 4-minute tick itself; there is nothing to create.

From here until the run stops, never ask the user anything. While the run is
armed, the plugin blocks `question` and the `parley_*` tools for this session
and for every subagent that loads the plugin.

## Decision policy

- Reversible: pick the most likely option and continue. Log it with
  `autopilot_log`: `type: "decision"`, `chosen`, `alternatives`,
  `reversible: true` and `confidence`.
- Irreversible or outward-facing (messages to people, releases, anything another
  team sees): log a `blocker` with `parked: true`, park the item and move on.
- With `--full`: decide irreversible items too, within the granted permissions.
  Work beads already flagged `human` as well. Without `--full`, `autopilot_log`
  flags the bead of each blocker or ambiguity with the `human` label.
- Log each finished unit of work (a closed bead, a commit, an opened PR, a lane
  result) as `progress`. Ticks count progress, and six ticks in a row without
  any stop the run. On pi the tick cannot see subagents, so a lane result counts
  only once you log it.
- When an error repeats, give it a short stable `error` signature. The same
  signature twice in a row parks the item.

## Permissions

These rules say what you may decide to do. They are not approvals. pi has no
permission prompts, but other extensions open dialogs that wait for a person,
for example a safety confirmation for a destructive command. Nobody is there to
answer one: in the terminal it waits, and a session without dialogs usually
refuses the call. The plugin logs each dialog that opens as a blocker. Before a
call that you expect to need an approval, log a blocker, park the item and move
on. Do not retry a refused call in another form to get around the check.

Before you spawn a reviewer for a round, give it the PR number and the revisions under review. The reviewer reads the diff itself with `gh pr diff` and `git diff`. For a round after the first, also give it the earlier findings, your answer to each and the reviewed SHA, and ask for a re-check of those and the delta only.

Allowed by default: commits on branches and worktrees, pushes of feature branches,
opening PRs and MRs, creating beads, closing beads you verified, adding or bumping
dependencies, read-only AWS calls, and evals and probes that leave no resources
behind. A deployment (stack create, update or delete) needs `--allow deploy`.

Never do: a force push, a mirror push, or a push to the default branch.

Commands that discard work (`git reset --hard`, `git clean -f`, `git branch -D`,
`git switch --discard-changes`, deleting a remote branch, `git stash drop`,
`rm -r`, `bd delete`) are irreversible. Run one only in a `--full` run.
Otherwise, log it as a blocker and park the item.

### Landing a PR

Land only through `delivery_land` with `expectHeadSha` set to the SHA the reviewer approved, and `requireApproval` and `requireGreenChecks` true. Never run `gh pr merge` in a shell. The run lets `delivery_land` merge without a dialog only when the user typed `--allow merge` on the `/autopilot` command line in this terminal. A grant given only in the setup answers, a resumed run, or a budget change through `autopilot_status` does not cover it; only the user's own `/autopilot --for <duration>` in the terminal keeps it.

| The PR has | Do |
| --- | --- |
| an `APPROVED` GitHub review on the head SHA from an account other than the author | land it |
| only the author's account | review the head with a `code-reviewer` subagent, fix its blockers, have the new head re-checked, then post `gh pr comment <pr> --body "VERDICT: APPROVE <sha>"` for the head it approved, and land it |
| no `--allow merge` grant, a failing check or no approval | log a blocker and park the item |

When `delivery_land` says merged, report the merge.

## Lanes

- Lanes are pi-subagents children: start each with the `subagent` tool. The
  number of write lanes is the count chosen at setup, with no upper limit.
  Read-only agents take no lane: `scout`, `researcher`, the reviewers and
  `debug`.
- Each writer gets its own Worktrunk worktree. Each lane claims its own bead.
  The lead leaves bead claims to the lanes.
- The tick sees no subagents on pi: the ping shows `0/<lanes> lanes`, and it
  names no stalled lane. Track your lanes yourself. Nudge a lane that has been
  silent for 12 minutes, restart it once with journal context if it stays
  silent, then park its item.

## Ticks

Every 4 minutes, while this session is idle, the plugin runs the tick and sends
a prompt with a ping like:

`♥ 14:32 · 0/4 lanes · ready 4 · blocked 2 (+1 unblocked) · parked 1 · 1h12m left`

Post the ping line verbatim and act on its actions due. Keep a tick that has no
actions to that one line. The tick runs inside this pi process: print mode
(`pi -p`) ends with its prompt and gets no ticks.

## Stopping

The run stops when the scope is finished, the budget or clock deadline is
reached, the free-text condition holds (log a `stop` entry for it), the user runs
`/autopilot stop`, or six ticks pass without progress.

To stop, call `autopilot_status` with `action: "stop"` and a `reason`. It writes
`summary.md`, creates the `autopilot-handoff` bead and disarms the gates. Then
print the summary and end the turn.

## Recovery

- After compaction, the plugin queues a notice with a fresh status. Reload this
  skill and continue.
- `/autopilot resume [run-id]` arms a run again in this session from its latest
  state file and restarts the tick here. Ticks bound to the old session no
  longer count.
- If a stop reports `phase: "stopping"`, the summary or the handoff bead did not
  land. The next tick retries; call `autopilot_status` with `action: "stop"` to
  retry now. The run is stopped only when both exist. After three failures in a
  row with the same error, the ticks end with an "Autopilot stop failed" prompt.
  The run stays `stopping`: fix the cause, then call `action: "stop"` yourself.
- `/autopilot review [run-id]`, in any session, loads the summary and asks one
  question per needs-input item.

The run directory is `$(git rev-parse --git-common-dir)/agent-scratch/autopilot/<run-id>/`.
It holds `journal.jsonl`, the state files `state.<N>.json` (the highest number
is the state; `state.json` links to it for reading by hand) and `summary.md`.
The `autopilot/latest` link points to the newest run.

When a call here fails unexpectedly, read [references/pitfalls.md](references/pitfalls.md).
