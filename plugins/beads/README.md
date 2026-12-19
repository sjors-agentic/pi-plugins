# beads

[Beads](https://github.com/steveyegge/beads) (`bd`) issue tracking for pi.

Requires `bd` 1.4.0 or later; the beads preflight (`bd-version-supported`) fails on an older
client or a prerelease. Installing 1.4.0 over a store that an older `bd` created needs the
operator's one-way migration consent first (see the beads-guide pitfalls).

## What it does

The plugin refuses no command and adds no advisory to a command's result. It keeps one piece of
bookkeeping: every `bash` call of a pi session starts with that session's actor,

```sh
unset BEADS_ACTOR; export BD_ACTOR='pi/<host>/<root session>/.../<this session>';
```

`<host>` is `BEADS_NODE_ID`, else the short hostname. The prefix is fixed text, not a parse of the
command: anything the command sets later wins through shell order and bd's precedence (`--actor`,
then `BEADS_ACTOR`, then `BD_ACTOR`). A distinct actor per session matters because
`bd update --claim` is idempotent for the actor that already holds the bead, so two sessions that
share an actor can both claim it.

Dropped on pi (they remain in the harness-plugins history): the embedded-store write lock and its
runner rewrite of `bd` writes, the `BEADS_DIR` store pin on bash calls, the actor advisory, the
create-slice advisory, the binary Git hooks guard, claim tracking, the stop nudge, guarded claim
release and lease heartbeats, and subagent routing. `bd-embedded-write-runner.js` still ships in the
package because the `trunk-dev` plugin's flag-cleanup bead runs under it. The Beads tools still look the
store up (`BEADS_DIR` in the checkout, or the primary checkout's from a linked worktree) and run `bd` against it.

Reopen guidance (not enforced):

- To reopen a blocked bead you still own, use the full ID and your literal actor:
  `bd update FULL_ID --status open --if-status blocked --if-assignee ACTOR`. Claim the open bead before
  doing more work.
- An `in_progress` bead with no assignee belongs to nobody, and bd refuses to `--claim` it. Reopen it with
  `bd update FULL_ID --status open --if-status in_progress --if-assignee ''`, then `bd update FULL_ID --claim`.

## Skills

The plugin ships one skill, `beads-guide`, registered on OpenCode through `ctx.skill.transform`
from `skills/` (a user skill of the same name wins). Its body is a table that maps each situation
to one reference beside it, so the per-request skills listing carries one entry:

| Reference | Covers |
| --- | --- |
| `references/setup.md` | Init, remotes, a ledger outside the checkout, `BEADS_DIR`, a federated ledger |
| `references/preflight.md` | The read-only readiness checks of `preflight.py` |
| `references/ledger.md` | Acceptance, metadata, graph plans, dependencies, hierarchy, bulk mutation |
| `references/contracts-and-stubs.md` | Soft blocks: contract, producer, consumer and swap beads |
| `references/evidence.md` | The evidence a close needs, with `work_check.py` |
| `references/hygiene.md` | The ledger audit: a read-only `hygiene.py` pre-pass, then one `ledger-auditor` subagent per lens that needs judgment; fixes apply in one `bd batch` after approval |
| `references/pitfalls.md` | Recurring failures and their fixes |

## Without a Beads store

In a directory without a Beads store, OpenCode and pi leave out the Beads tools and skills.
There they would only add text to every request. A directory has a store when the session
resolves one the way its shell pin does (`sessionStore` in `lib/src/beads-pin.ts`), in this
order:

1. On OpenCode, the plugin options name a store (`options.store`, see Project ledger store).
2. The environment sets `BEADS_DIR`. A pin that this plugin set and the process inherited
   from a pinned shell does not count.
3. The checkout resolves a `.beads`: its own, or the primary checkout's from a subdirectory
   or a linked worktree.
4. The environment sets `BEADS_DB`, and no `.beads` is found. The store is the `.beads`
   that `BEADS_DB` names or sits in.

A store chosen in step 3 or 4 that holds a regular-file `RETIRED` marker hides the tools
and the skill. A retired checkout store still wins over
`BEADS_DB`. A store you name in `BEADS_DIR` or `options.store` is not checked for the marker.

The actor prefix runs either way. `beadsSurfaceFor` in `shared/surface.ts` decides.

- **OpenCode** registers tools and skills per plugin instance, not per session. The plugin
  therefore decides once, at setup, for its directory (`ctx.location.directory`). Without a
  store it registers no skills, no `beads_overview` or `beads_formulas` tool, and no
  `/beads-overview` command, which exists only to call `beads_overview`. A store created
  later shows after OpenCode restarts.
- **pi** never changes the active tool list. Each Beads tool has a `prepareLoadout` hook.
  pi runs it every time it prepares the tool declarations, which it does on every turn.
  Without a store, the hook hides the three Beads tools' declarations. They stay in the
  user's loadout and in the transcript, but requests leave them out. Before each run the
  plugin looks the store up afresh, so a store made with `bd init` shows on the next
  prompt. Inside a run, the hook does not trust a cached miss. It checks the `.beads`
  paths of the last lookup again, with one `stat` each, so a store made mid-run shows on the
  next turn. It also drops the package's own skills from that run's skill list.
- **Claude Code** has no runtime API to hide a tool or a skill, so nothing changes there.

The plugin hides `beads_preflight` as well, so a directory without Beads gets no Beads tool
at all. Setup stays one step away. On pi the skills still load by hand (`/skill:<name>`),
and the setup guidance is among them. On OpenCode, a restart after `bd init` brings them
back. No session-start advisory points to setup, because each existing advisory needs a
store. A new one in every directory without Beads would be the same noise that hiding
removes.

## Formulas

The plugin ships one Beads formula, `beads-feature`. It models one feature of an epic as
a molecule with seven steps:

1. `design`
2. `tests`, only with `tdd=yes`, the default
3. `implement`, which holds the feature's tasks
4. `docs`, for the whole project's docs
5. `review`, which holds one child bead per finding and repeats until a pass finds nothing
6. `signoff`, a human gate, only with `signoff=yes`, the default
7. `deliver`

Each step routes to a shipped agent through `metadata.execution_agent_type` and carries a
`feature:<step>` label.

Bond it under the epic with `bd mol bond beads-feature <epic> --type parallel --pour --ref <slug> --var title="<feature>"`.
bd titles the root from `title`. The formula header and the HIERARCHY section of the `beads-guide`
skill's `references/ledger.md` give the route; the `speckit-ledger` skill covers user stories under a SpecKit run.

The `beads_formulas` tool, on OpenCode and pi, copies the formula into `.beads/formulas/`.
It installs into the session's pinned store unless `workspace` names another root.
It keeps an identical copy and refuses a divergent one unless `force` is true. It also
refuses symlinked paths. OpenCode asks its `beads_formulas` permission for the workspace
first. In Claude Code, copy `formulas/beads-feature.formula.toml` from the plugin directory.

## Release slices

A ledger that runs `bd config set release.model rc` plans each release in slices, `rc.N`
(the `beads-guide` skill's `references/release-slices.md`). The `beads_slice` tool, on
OpenCode and pi, works on such a ledger and refuses any other:

- `check` lists every rule finding as `{ beadId, rule, message, fix }`. It writes nothing.
- `move` with `id`, `to` (`rc.N` or `backlog`) and an optional `raiseEpic` relabels the bead
  and moves its edge between cut beads, one write at a time.
- `move` refuses a slice later than the bead's epic. With `raiseEpic`, it moves the epic first.
- `move` refuses a slice whose cut is closed: that slice is released.
- `move` asks once for every bead it changes, the epic and the cut beads included. On pi, `"beads": {"sliceConfirm": false}` in the user settings skips this dialog (see "Pi settings"). It reads
  the ledger again after approval, until the last
  write, and writes nothing when the plan changed.
- When a write fails, `move` stops. It names the bead whose write failed and returns the
  writes that ran and the commands that repair the rest.
- `cut` with `slice` (`rc.N` or `final`) reports the slice's blockers. With `tag` and `url`
  as well, it confirms the tag on `origin`, records both on the cut bead and closes it. The
  tag must be `<prefix><release.current>-rc.N`, or `<prefix><release.current>` for the final cut.
  The prefix is the ledger's `release.tag_prefix` (default `v`; for example `rc/v` for tags like
  `rc/v3.0.0-rc.2`). The resulting tag must be a name that `git check-ref-format` accepts for a
  tag, and it may hold no whitespace and not start with `-`. The value is read as is: leading
  or trailing whitespace is refused, not trimmed. `cut` refuses any other value, and refuses a
  cut whose prefix changed while it waited for approval. It checks
  the blockers again after the approval, right before it writes. The release tool creates the
  tag and the release.

The tool runs `bd` with the session's store and actor.
OpenCode asks its `beads_slice` permission before a write. Pi asks the user to confirm and
lists every bead and command; a Pi session with no UI gets the planned commands and no write, unless the user settings set `"beads": {"sliceConfirm": false}` (see "Pi settings"). The `release-slices` check of the
`beads-guide` skill's `preflight.py` runs the same rules on every host, Claude Code included.

## Ledger overview

The `beads_overview` tool, on OpenCode and pi, returns a read-only overview of the ledger. By default it returns compact one-line JSON for the agent to summarise: no map, no empty fields, and at most 10 entries per list. A `more` field counts what it left out. `format: "markdown"` returns the rendered overview with Mermaid diagrams instead, and `format: "json"` returns the whole result.

The `/beads-overview` command runs it on OpenCode, pi and Claude Code, and the agent writes a short summary from the JSON. `--map` shows the Markdown with its diagrams. On Claude Code the command runs `skills/beads-guide/overview.py --compact` with `python3`.

The Markdown overview has these sections, in this order. The compact JSON has the same sections without the map:

1. A header with the repo, the time, the scope and counts by state.
2. **Needs you**: open human gates whose other blockers are closed, each with its `bd gate resolve` command.
3. **Agents at work**: in-progress beads by claiming actor. Each row has the molecule step, the time since the last heartbeat, and the agent branch and open PR.
4. **Blocked**: features and loose beads that wait on a bead outside themselves. The section also lists beads marked blocked, stale claims and deferred beads. It leaves out a feature's own step order and its human gate.
5. **Map**: a Mermaid flowchart of epics, features and tasks. Solid edges join parent and child. Dashed `blocks` edges join a blocker to the bead it blocks. A feature node shows its current step. `--steps` adds a node per step.
6. **Features**: one card per feature, grouped by epic. A card shows the step strip, the tasks and the open review findings. It also shows the agent, the blockers and the gates.
7. **Other open beads**: tasks under no feature.
8. **Recently done**: beads closed in the last 24 hours.

Closed beads appear only under **Recently done** and in the counts.

Scopes:

| Scope | Covers |
| --- | --- |
| `current` (default) | The epic of each bead the session's actor holds in progress. Without a claim under an epic, the epic of the bead that the `<harness>/agent/<bead-id>` branch names. Without either, the top bead of each claim outside any epic. With none of these, the tool lists the open epics and the script exits 3. |
| `<bead-id>` | That bead and everything under it. |
| `epics` | Every open epic. |
| `all` | The whole ledger, including beads with no parent. |

In the `epics` and `all` scopes, only active features get a card. A feature is active when it is in progress or blocked, waits on a gate, has a stale claim or has a step done. The other features of each epic go on one line.

Options, as tool fields and command flags:

| Tool field | Flag | Effect |
| --- | --- | --- |
| `type` | `--type T` | Only beads of type `T` (repeatable). The output is a flat table with a parent column. |
| `label` | `--label L` | Only beads with every given label (repeatable). The output is a flat table. |
| `steps` | `--steps` | Draw molecule steps as map nodes. |
| `closed` | `--closed` | Keep closed beads in the tables and the map. |
| `stale_hours` | `--stale H` | Hours after which a claim without a local lease is stale. The default is 2. |
| `max_nodes` | `--max-nodes N` | Map cap, default 60. Past it the map drops tasks and says how many. Past it again, it draws one diagram per epic. |
| `prs` | `--no-prs` | `prs: false` skips the PR lookup. |
| `format` | `--map`, `--json` | `compact` (default), `markdown` (the rendered overview with the map) or `json` (the whole result). The script alone defaults to Markdown and takes `--compact`. |
| `limit` | `--limit N` | With compact output, entries kept per list and per feature group. The default is 10; 0 keeps all. |

A claim's freshness comes from its lease when this machine granted the lease (`bd heartbeat --help`). A lease that has expired marks the claim stale. On another machine bd shows only the status and assignee, so the overview uses the bead's last update, marked `~`.

The script reads `bd --readonly export` and git refs. When in-progress beads have agent branches, it also looks up open PRs. It runs one `gh pr list` call for a GitHub `origin`, or `glab mr list` for GitLab, with a 5-second timeout. When the CLI is missing, fails or times out, the overview leaves out PR numbers and says so in a note. The script writes nothing.

An agent's own call returns the JSON only, for its own orientation. A `/beads-overview` run shows the user a summary, or the Markdown with `--map`.

## Options

### Pi settings

On pi, the `beads` key of the user settings file `~/.pi/agent/settings.json` holds:

```json
{ "beads": { "sliceConfirm": false } }
```

- `sliceConfirm` (default `true`): `beads_slice` asks the user before a `move` or `cut` write. With
  `false`, it skips the dialog and writes. This is for an unattended run, which cannot answer the
  dialog. It applies in a session without a UI too, as `"delivery": {"confirm": false}` does. With the
  default, a session without a UI refuses the write and returns the planned commands. The re-check of
  the blockers after approval and every refusal stay as they are.
- Only the user file is read. A project's `.pi/settings.json` cannot turn the dialog off, because
  repository content must not loosen a gate. This matches `delivery`.
- Only an explicit `false` turns it off. An unreadable file or a bad `beads` key warns and keeps asking.

## Install
Install the Pi package from npm:

```sh
pi install npm:@srobroek/pi-beads-enforcer
```

```sh
opencode plugin add 'github:sjors-agentic/harness-plugins::path:plugins/beads/opencode'
```

## pi

`pi/extensions/beads.js` (source `pi-src/beads.ts`) is a pi extension. It prefixes every `bash` call with the session's actor, and it adds the subagent handoff check and the
`beads_preflight`, `beads_formulas`, `beads_overview` and `beads_slice` tools and the `/beads-overview`
command. In a directory without a Beads store, the model's runs see none of the four tools (see
Without a Beads store). It injects no context: install
[`npm:pi-beads-companion`](https://www.npmjs.com/package/pi-beads-companion) beside it for
`bd prime` and the selected issue.

Every `bash` call gets the session's actor prefix described under "What it does". Every pi session gets
its own actor, the interactive root session included. pi runs a foreground subagent inside the
parent's process, so the process environment cannot tell the child's writes from the parent's, but each
session's `parentSession` header can. The actor lists the session ids from the root down.

### `beads_preflight`

The tool runs the checks of `preflight.py` in the `beads-guide` skill and returns its JSON report:
`{ ok, summary, checks: [{ id, status, detail, fix }] }`. Its parameters follow the script's
flags: `only` (a list of check ids), `include_slow`, `timeout` (seconds) and `apply`. The
checks see what the session's `bash` calls see, including its actor. The logic
is `shared/preflight.ts`, a port of `preflight.py`. The script itself ships in the skill, so a change to either copy must reach the other.

### Subagents

A foreground pi-subagents child loads none of the parent's extensions. List this extension
for every child in pi's `settings.json` (user `~/.pi/agent/settings.json` or the project's
`.pi/settings.json`):

```json
{
  "subagents": {
    "defaultSubagentOnlyExtensions": ["/absolute/path/to/beads/pi/extensions/beads.js"]
  }
}
```

An agent whose frontmatter sets `subagentOnlyExtensions` replaces this default, so add the
path to that list as well. A background child can load the extension twice, through ambient
discovery and through this list. In that case the second copy skips any call that the first
copy already gated. See the `extensions` and `subagentOnlyExtensions` fields in the
[pi-subagents agent docs](https://github.com/nicobailon/pi-subagents/blob/main/docs/agents.md).

#### Verify a tracked foreground handoff

For work assigned to a bead, call one native Pi `subagent` with `async: false`. Start its `task` with `Bead: FULL_ID` on a line by itself. Put the work instructions on the next line. Use the same ledger for the coordinator and worker. Leave the marker off standalone investigations. An issue mentioned elsewhere in a brief does not start tracking.

The parent enforcer selects the ledger at dispatch and adds a fresh event ID and checkpoint instructions to the brief. Before returning, the worker records its result, evidence and next action on the assigned bead under its own actor. The parent checks the direct child's session identity and runs the packaged `beads-guide/work_check.py progress` with `python3`. Missing proof produces a tool error. Inspect the session and ledger before retrying: the worker's changes may already exist. A verified progress record does not prove acceptance or authorize closure.

#### Verify a tracked background handoff

For one local native worker on POSIX, set `async: true`, start the brief with the same marker and supply `options.acceptance: { level: "verified", verify: [...] }`. Include the worker's required verification commands in that list. The enforcer appends a required `beads-progress` command; it does not replace those commands. The worker must satisfy the runner's verified acceptance policy as well as post the progress checkpoint.

The launch receipt means pending, not verified. Before reporting successful completion, pi-subagents runs the command against the dispatch ledger and event. The verifier reads the direct child's session header from a fresh assignment directory under the parent session directory. Missing, ambiguous or mismatched identity fails verification. Inspect the worker output and ledger before retrying a failed run.

This path requires fresh context and the local single-worker session layout used by pi-subagents 0.90.0. Custom session directories, separate agent contracts, workflows, remote execution and other hosts are outside this check. The enforcer does not parse completion notices or count a progress checkpoint as permission to close a bead. Unmarked calls keep their existing behavior.

# Project ledger store

Run `bd` from the project checkout, or set `BEADS_DIR` to the ledger's `.beads` directory when the ledger lives outside it (`references/setup.md` of `beads-guide`). The plugin pins nothing on bash calls, so a stale `BEADS_DIR` in the environment chooses the ledger: check `bd where` before a first write.
