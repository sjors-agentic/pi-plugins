# agent-mechanic

A lean `mechanic` subagent for mechanical edits: renames, bulk edits, formatting and
moving code, where the caller has already decided the change.

## Agent

`mechanic`, a pi-subagents agent (`common/agents/mechanic.pi.md`):

- does exactly the described change, with no redesign or unrelated cleanup;
- finds every occurrence first, including imports, tests, docs and string references;
- runs only the focused check the caller names;
- stops and reports anything that is not purely mechanical;
- never commits or pushes, and touches no file outside the assigned change;
- replies with `VERDICT: DONE|PARTIAL|BLOCKED`, the changed paths and the check result,
  in at most 120 words.

It loads `quality-code-design` and `quality-test-audit`, and may load a `lang-*`, `quality-*` or
`toolchain-*` skill, only for how to do the change in that language. It inherits no other skill.

## Tools

`mechanic` carries no `tools` list, so its tool selection is unset: the child gets pi's configured defaults plus the extensions it loads explicitly. Tools only an ambient parent extension provides are absent in a foreground child; MCP servers configured in `mcp.json`, such as `context7`, are present. An explicit `tools` list must name `mcp:context7` for the whole server, or `mcp:context7/<tool>` for one tool. It expects `symbol_search`, `module_report`, `project_report`, `read_symbol`, `read_enclosing`, `ast_grep_search`, `ast_grep_outline`, `lens_diagnostics`, `pi_lens_activate_tools`, `ast_grep_replace`, and `lsp_navigation` from required companion `pi-lens`. `pi-subagents` is also required for the subagent runtime.

pi-lens keeps `ast_grep_*` tools inactive until `pi_lens_activate_tools` runs; they are available starting the next turn. Call `lsp_navigation` rename, rename_file and codeAction with `apply: false` to get the planned edits, check every target path is inside your working directory, then apply them with the edit/write tools.

## Install

Install the pi package from npm:

```sh
pi install npm:@srobroek/pi-agent-mechanic
```

## Works with

This package works with these pi packages. Install them next to it.

| Package | Required | For | Install |
| --- | --- | --- | --- |
| `pi-subagents` | yes | the subagent tool | `pi install git:github.com/nicobailon/pi-subagents` |
| `pi-lens` | yes | code-intelligence and structural-edit tools for the subagent | `pi install npm:pi-lens` |
