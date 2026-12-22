# modes

Three pi-subagents agents for work beyond building a feature: finding a root cause,
restructuring code without behaviour changes, and deciding what to build. The package ships
the agents only: it has no extension, no `/mode` command and no tool guard.

## Agents

| Agent | Does |
| --- | --- |
| `debug` | Diagnoses a failure to a confirmed root cause. Experiments in a scratch git worktree; never edits your checkout. Returns the root cause, a proposed fix and a failing regression test. |
| `refactor` | Behaviour-preserving refactoring in small verified steps. Does not edit tests, fixtures or snapshots. |
| `concept` | Frames a problem, explores options, prototypes the riskiest, records a decision. Edits only design docs and scratch. |

Nothing enforces these limits: each agent's prompt states them, and the agent has to hold to
them.

- `debug` uses `edit` and `write` only inside a `debug-<slug>` worktree under
  `~/.local/share/pi/worktree/<project>/` and in `~/.pi/debug/`. It runs git that writes only
  inside that worktree.
- `refactor` leaves test, spec, fixture, testdata and snapshot files unchanged.
- `concept` edits only `docs/design/`, `docs/adr/`, `docs/decisions/` and `~/.pi/concept/`.
  In `bash` it runs only read-only git and `python3 -m http.server`.

Each agent loads pi-lens, pi-web-access and context-mode through `subagentOnlyExtensions`,
uses `systemPromptMode: append`, and inherits the project's context files. None carries a
`tools` list, so a child gets pi's configured defaults plus the extensions it loads
explicitly. A tool that only a parent extension provides is absent in a foreground child. A
foreground child with omitted `tools` still gets the servers of `~/.pi/agent/mcp.json`;
an explicit `tools` list must name `mcp:<server>` for a whole server, or
`mcp:<server>/<tool>` for one tool.

Required companion packages: `pi-subagents`, `pi-lens`, `pi-web-access` and `context-mode`.

## Install

```sh
pi install npm:@srobroek/pi-agent-modes
```

## How they chain

`concept` ends in a decision record and tells the user to plan the work. `debug` ends in a
proposed fix. `refactor` runs only on a green baseline: on a red one it launches `debug` or
tells the user.

## Works with

This package works with these pi packages. Install them next to it.

| Package | Required | For | Install |
| --- | --- | --- | --- |
| `pi-subagents` | yes | the debug, refactor and concept agents and their helper launches | `pi install git:github.com/nicobailon/pi-subagents` |
| `pi-lens` | yes | code-intelligence read tools for the mode agents | `pi install npm:pi-lens` |
| `pi-web-access` | yes | web search and fetch tools for the mode agents | `pi install npm:pi-web-access` |
| `context-mode` | yes | the indexing and search tools of the mode agents | `pi install npm:context-mode` |
