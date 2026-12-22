# agent-researcher

A `researcher` subagent that answers one scoped research question from the
codebase, its docs and the web, with cited observations kept apart from inferences.

## Agent

`researcher`, a pi-subagents agent (`common/agents/researcher.pi.md`), takes a question in its brief, or a bead id that
holds one. It:

- reads the narrowest relevant repository paths first and uses `web_search`, `fetch_content`,
  `get_search_content` and `source_check` for external sources, preferring primary sources
  over summaries;
- launches no subagents: for a lookup too broad to do itself, it calls `contact_supervisor`
  once with `reason: "need_decision"` and one `DELEGATE <agent>: <task>` line per helper,
  and waits for the one reply;
- cites every material claim with a path and line range or a URL, and marks each as
  an observation, interpretation or inference, with a confidence;
- with a bead id, claims the bead, records the finding with `bd comment` and leaves
  the bead open for the dispatcher; without one, returns the answer only;
- edits nothing, changes no bead links, and makes only read-only `gh`/`glab` calls.

Its reply starts with `VERDICT: DONE|BLOCKED` and ends with a fenced `json` block
(`verdict`, `answer`, and optional `bead_id`, `uncertainty`, `notes`). The `answer` holds a
Markdown report: summary, findings, contradictions, missing evidence and sources.

It loads the `repomix`, `quality-code-design`, `toolchain-guide` and `aws-guidance` skills and
inherits no others. The beads routing id `execution_agent_type=researcher` names this agent.

## Tools

`researcher` carries no `tools` list, so its tool selection is unset: the child gets pi's configured defaults plus the extensions it loads explicitly, and it is read-only by prompt. Tools only a parent extension provides, MCP included, are absent in a foreground child; ambient MCP servers reach only runner-launched (background) children. Its prompt expects `web_search`, `fetch_content`, `get_search_content`, and `source_check` from `pi-web-access`. It adds `symbol_search`, `module_report`, `project_report`, `read_symbol`, `read_enclosing`, `ast_grep_search`, `ast_grep_outline`, `lens_diagnostics`, and `pi_lens_activate_tools` from `pi-lens`. Broad external repositories go through the `repomix` skill, with `@srobroek/pi-repomix`.

Required companion packages: `pi-subagents`, `pi-web-access`, `pi-lens`, and `@srobroek/pi-repomix`. The agent does not select `mcp:context7`, because pi-subagents can express an MCP selection only inside the `tools` list, which would reintroduce an allowlist. A foreground researcher with omitted `tools` still gets `context7` from `~/.pi/agent/mcp.json` (tested with pi-subagents 0.90.0 and pi's built-in MCP adapter, not pi-mcp-adapter): the child had `mcp__context7__resolve_library_id` and `mcp__context7__query_docs`. Only servers that an ambient parent extension registers with `pi.registerMcpServer()` are absent in a foreground child. A user override that sets an explicit `tools` list must add `mcp:context7` (whole server) or `mcp:context7/<tool>` (one tool).

pi-lens keeps `ast_grep_*` tools inactive until `pi_lens_activate_tools` runs; they are available starting the next turn. The prompt tells the agent not to use `lsp_navigation` mutations or `ast_grep_replace`.

`researcher` has no `write` or `edit`. Its definition sets `output: research.md`, so pi-subagents saves its final reply as `research.md` under the run's artifact directory. To save the report in the project, pass an absolute path as the `output` option of the `subagent` call.

## Install

Install the pi package from npm:

```sh
pi install npm:@srobroek/pi-agent-researcher
```

## Works with

This package works with these pi packages. Install them next to it.

| Package | Required | For | Install |
| --- | --- | --- | --- |
| `pi-subagents` | yes | the subagent tool | `pi install git:github.com/nicobailon/pi-subagents` |
| `pi-lens` | yes | code-intelligence tools for the subagent | `pi install npm:pi-lens` |
| `@srobroek/pi-repomix` | yes | the repomix_pack tool | `pi install npm:@srobroek/pi-repomix` |
| `pi-web-access` | yes | web research tools | `pi install npm:pi-web-access` |
