# autopilot

Runs a pi session unattended. `/autopilot` asks its setup
questions in one round and then arms the session. After that, the session asks
no more questions. The session records decisions and blockers in a journal. A
4-minute tick keeps the session moving. The run stops on an explicit or an
implicit condition and leaves a debrief and a handoff bead. It needs
[pi-subagents](https://www.npmjs.com/package/pi-subagents): the run's write lanes and
reviewers are its `subagent` children.

## Commands

| Command | Does |
| --- | --- |
| `/autopilot [scope] [flags]` | Starts a run. The scope is an epic or bead id, a goal in plain words, or nothing for the `bd ready` queue. |
| `/autopilot resume [run-id]` | Arms an unfinished run again in this session, from its latest state file. |
| `/autopilot review [run-id]` | Loads a stopped run's summary and asks one question per needs-input item. |
| `/autopilot stop` | Stops the run in this session and writes the debrief. |

Flags:

- `--full` or `--no-full`
- `--allow merge,deploy` or `--allow none`
- `--lanes N`
- `--for 3h` or `--until-time 18:00`
- `--until "<condition>"`, or `--until ""` for no condition

The setup round asks for each value that the command-line flags leave out.
`--allow merge`, `--allow deploy` and `--full` govern what the agent decides to
do on its own and what the plugin itself does. Only `--allow merge` reaches
`delivery_land`, which asks the run before it opens its merge dialog. The
number of parallel write lanes has no upper limit. The setup round recommends 3
lanes, and `--lanes N` skips that question. Read-only subagents, such as
`scout` and the reviewers, take no lane.

Only the user starts a run: only the command arms the hooks.

## Rules while a run is armed

The extension enforces these rules for the lead session and every subagent child
that loads it (see [Install](#install)):

- The plugin denies these tools:
  - `question`
  - `parley_ask`
  - `parley_wait`
  - `parley_end`
- When a turn ends with a question to the user, the plugin re-prompts the
  session to decide, log the decision and continue. A turn the user aborted is not re-prompted. After two re-prompts in a
  row, the plugin logs an issue and waits for the next tick.
- pi has no permission rules. A dialog that another extension opens while a run is
  armed is journaled as a blocker; the plugin cannot answer or close it. The plugin
  answers `delivery_land`'s merge dialog itself, as described under [Merge](#merge).
- After compaction, the plugin sends a notice with the rules and a fresh
  status, after the current turn.

The plugin keeps armed runs in its storage, so a run survives a server restart.
Every state change holds a lease file in the run directory, so two plugin
instances take turns. The lease does not decide which write wins. Each state
write creates a new numbered file, `state.<N>.json`, and never replaces an
existing one. When two writers race for the same number, one of them wins and
the other fails, and the losing call starts again from the latest state. So a
second plugin instance, or a writer that stalled and lost its lease, never
overwrites a newer state. When a run file is missing, the plugin treats it as absent. When
a run file is unreadable or corrupt, the plugin reports the error and logs a
blocker. The plugin never reads such a file as an empty run.

Each tick carries a token and the session that the run is bound to. After
`/autopilot resume`, the old timer's ticks are stale: they do nothing and the
old timer stops. Resume binds a new token and starts the timer in the resuming
session.

A tick that decides to stop does the stop itself, so a failed delivery of the
stop prompt cannot leave the run `running` with no ticks. A stop first moves the
run to `stopping`, and the plugin then writes
`summary.md` and the handoff bead. If either write fails, the run stays
`stopping`. The next tick or status call retries the missing one. The plugin
looks up the handoff bead by title before it creates one, so it never creates
two. When that lookup fails, the plugin creates nothing and retries later.
A stop can fail three times in a row with the same error. The plugin then logs
a blocker and ends the ticks with a "stop failed" prompt to the lead. The run
stays `stopping` with its hooks armed until a manual `stop` call finishes it.

## Tools

`autopilot_status` rebuilds the run state with no model. It reads these
sources:

- `bd`
- git
- the journal

The tool then evaluates the stop conditions. It returns JSON, the ping line and
the actions due. Its actions are:

- `status`
- `arm`
- `tick`
- `fallback`
- `stop`

The plugin's tick timer calls `autopilot_status` with `tick`. `fallback`
restarts that timer.

`arm` on a running run changes only the budget and `until`. A new `for` or
`until_time` replaces the deadline, counted from now, and the change is
journaled. A change to any other field is refused, and nothing changes. The
fixed fields are:

- scope
- `full`
- lanes
- allow
- ledger

A budget change needs the run to belong to the caller's lineage: its lead, or a
session under it. A change through `autopilot_status` drops the in-memory
`delivery_land` merge grant, which [Merge](#merge) describes. Autopilot
journals the drop. To keep the grant, the user types the change in the lead
session's terminal UI. The command takes one budget flag and nothing else:

- `/autopilot --for <duration>`
- `/autopilot --until-time HH:MM`
- `/autopilot --until <text>`

That moves the grant to the new deadline. Neither path revives a grant whose
deadline is over.

`autopilot_log` appends one validated journal entry. Each entry has one of
these types:

- decision
- blocker
- issue
- ambiguity
- stop
- progress
- action

Without `--full`, `autopilot_log` also labels a blocked bead `human`.

A merge goes through `delivery_land`; the plugin has no merge tool. See [Merge](#merge).

## Tick

Arming a run, and `/autopilot resume`, start the plugin's in-process timer for
the lead session. The timer ticks every 4 minutes until the run stops, and a
tick runs no model: it calls `autopilot_status` with `tick`. The tick sends
nothing while the session is busy. Otherwise, the tick sends a ping:

```text
♥ 14:32 · 2/4 lanes · ready 4 · blocked 2 (+1 unblocked) · parked 1 · 1h12m left
```

The plugin unrefs the timer and shares it across the process, so two plugin
instances never tick one run twice. Each timer carries the token and session
the run is bound to. A resume elsewhere makes the old timer's ticks stale, and
it stops. The tick skips while the session is busy, and `pi -p` exits after its
prompt, so a print-mode run gets no ticks. pi lists no child sessions to an extension, so the ping counts 0 busy lanes. The stall ladder
(nudge, restart, park) and "a finished subagent" as progress do not apply, and
"everything left is blocked or parked" never stops a run. Run files from an older version may name an automation; the plugin reads them
and ignores that field.

## Stop conditions

Explicit conditions:

- The scope has no open beads left.
- The run reaches its wall budget or clock deadline.
- The free-text condition holds.
- The user runs `/autopilot stop`.

Implicit conditions:

- Six ticks in a row pass without progress. Progress means one of these:
  - a closed bead
  - a commit
  - a logged progress entry

The stop condition "every remaining bead is blocked or parked" does not apply on pi.

Some failures park an item and the run goes on:

- A bead that the agents attempt 3 times without closing.
- An item that hits the same error signature twice in a row.

## Run directory

`$(git rev-parse --git-common-dir)/agent-scratch/autopilot/<run-id>/` holds:

- `journal.jsonl`: the append-only journal
- `state.<N>.json`: the run state, one file per write. The highest number is
  the state, and the plugin keeps the latest five. A corrupt latest file is a
  blocker; the plugin never falls back to an older one.
- `state.json`: a symlink to the latest `state.<N>.json`, for reading by hand.
  The plugin never reads it.
- `summary.md`: the debrief, written at stop

`autopilot/latest` links to the newest run. At stop, the plugin also creates a
bead with the label `autopilot-handoff`. That bead links the run directory and
lists the items that need input. The plugin's own `bd` writes take the embedded
store's write lock, as the beads plugin's writes do.

## Install

Install the pi package from npm:

```sh
pi install npm:@srobroek/pi-autopilot
```

Or load the file with `pi -e plugins/autopilot/pi/extensions/autopilot.js`.
parley's pi package (`npm:@srobroek/pi-parley-rounds`) asks the setup round in one panel, and the
beads pi package (`npm:@srobroek/pi-beads-enforcer`) gates the lanes' `bd`
calls. Both are optional.

A foreground pi-subagents child loads none of the parent's extensions. For the
gates to cover the lanes, list this extension for every child in pi's
`settings.json`:

```json
{
  "subagents": {
    "defaultSubagentOnlyExtensions": ["/absolute/path/to/autopilot/pi/extensions/autopilot.js"]
  }
}
```

## Merge

`delivery_land` asks a running run on the pi process's event bus before it opens its merge
dialog. The run allows the merge only when the user typed `--allow merge` on the `/autopilot`
command line in this session's terminal UI. The grant is held in memory, never read from a file.
It allows only while the run is running and within its budget. It allows only a land that names one
full head and needs an approval and green checks for it. Any other land in a run is denied without
a dialog and journaled. A resumed run, or a merge grant given only in the setup answers, does not
cover it.

A merge rests on one of two records: a GitHub review from another account, or the PR author's
`VERDICT: APPROVE <sha>` comment. There is no plugin-run review: a verdict that a merge rests on
would have to come from a reviewer session that the host keeps, and pi gives an extension no such
session API. `/autopilot --allow self-review` and an arm with `self-review` are refused.

## Runs across sessions

Every pi session runs in its own extension runtime. Plugin storage is one JSON file per key under
`$PI_CODING_AGENT_DIR/autopilot/storage/` (default `~/.pi/agent`), which every pi process reads. A
subagent child finds its run through its session headers: each child's `parentSession` names its
parent's session file, up to the armed lead. Each `question` or `parley_*` call
reads the armed runs from storage again, so a child sees a run that its lead
armed after the child started. The gate fails closed in two cases:

- A parent header that cannot be read counts as an unknown lineage. Its asks
  are blocked while any run is armed.
- Storage that cannot be read blocks every ask.

The skill ships as `SKILL.md`. It describes the timer tick, the missing child view and the merge
rules above.

## Works with

This package works with these pi packages. Install them next to it.

| Package | Required | For | Install |
| --- | --- | --- | --- |
| `pi-subagents` | yes | the subagent tool that runs the run's write lanes and reviewers | `pi install git:github.com/nicobailon/pi-subagents` |
| `@srobroek/pi-parley-rounds` | no | parley_ask, which asks the setup round's questions in one panel | `pi install npm:@srobroek/pi-parley-rounds` |
| `@srobroek/pi-beads-enforcer` | no | the bd gates and per-session actors the lanes' bead claims rely on | `pi install npm:@srobroek/pi-beads-enforcer` |
