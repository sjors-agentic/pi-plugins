# journeys

Author, validate and maintain user journeys: documents that describe what a user
does and observes end to end, validated against the running product.

## Install
Install the Pi package from npm:

```sh
pi install npm:@srobroek/pi-user-journeys
```

The package ships the skills, the two subagents and two tools. The skills run the copied
`journeys.py` helper and copy the formulas by hand when the tools are not loaded.

## Skills

The plugin ships these skills from `common/skills/`:

- `journey-init`: scaffold a `user-journeys` directory. Ships the templates
  (`FORMAT.md`, `README.template.md`, `journey.template.md`, `run.template.md`)
  and `scripts/journeys.py`, which it copies into the journeys directory.
- `journey-write`: author or amend journeys from feature evidence.
- `journey-verify`: validate journeys against the running product, only the journeys a
  diff affects, or as a fleet-scale campaign with a fix loop. Ships the two Beads formulas
  under `formulas/`.
- `journeys-guide`: routes to the skills above and holds the consolidation rules (flush
  delta logs, prune runs and regenerate the index, with human approval).

## Journeys and E2E specs

Journeys stay the agent-validated source of truth. After a journey passes, its stable steps may
become a deterministic E2E spec tagged with the journey id; `journey-write` and `journey-verify`
describe the workflow. The tool for each surface is in the `e2e` row of `surfaces.md` in the
`toolchain-languages` skill.

## Agents

The plugin adds two pi-subagents agents (`common/agents/<id>.pi.md`):

- `journey-scribe`: writes and amends journey documents; never drives the product or edits
  product code. It loads the `journey-init`, `journey-write`, `journey-verify` and
  `journeys-guide` skills.
- `journey-validator`: drives one journey end to end and records a run. It gets no skills: it
  follows `FORMAT.md` and its own definition. `journey-verify` launches the validator, so the
  validator does not load it.

Both load this package's extension through `subagentOnlyExtensions`, for the journeys tools.
The validator's prompt tells it that its pi tools include no MCP or browser tool. For a profile that drives the product
through one, set the validator's `tools` in `subagents.agentOverrides` (an override replaces the
whole list, so it must also name the tools the validator needs, such as `read`, `bash`, `edit`,
`write`, `journeys_index` and `journey_install_formulas`) and add that tool (for example
`mcp:<server>`). Without it, the validator reports those steps as `blocked`.

The `journey-write` and `journey-verify` skills name the agents, so the parent spawns them by id.

## Tools

- `journeys_index` runs the bundled `journeys.py` with `command` `index`, `lint` or
  `prune` on `journeysDir`, from the session directory. Lint checks structure, not
  semantic readiness. `prune` takes a nonnegative `keep` (default 20), deletes only
  with `yes=true`, and prunes one journey directory when `journey` is set (all of
  them otherwise). A run that times out (10 minutes) or is cancelled reports
  `complete: false` and its reason instead of an exit code.
- `journey_install_formulas` copies the bundled formulas into
  `<repoRoot>/.beads/formulas/`. Both required formulas are checked first; symlinked
  paths and divergent destinations are refused. `force=true` overwrites divergent
  formula files only.

Calls that write ask the user to confirm in pi's terminal UI first: `journeys_index` for `index` and
`prune` (always, with `yes` or without), and every
`journey_install_formulas` call. Only lint skips confirmation. `yes=true` decides whether a prune
deletes, not whether it asks: every `prune` call is confirmed, dry run or not. A session without a UI
refuses every `prune` call, and `journey_install_formulas`; `journeys_index` `index` still runs there, because it
rewrites only the derived `INDEX.md`.

Each validator records its journey's run and findings. The coordinator alone
updates the shared `INDEX.md` and `TRACKER.md` and commits journeys-directory
changes per wave. The filesystem safety checks are preflight checks and give no
lock against concurrent writers.
