# agent-coder

A lean `coder` subagent for any code development task: implementing, fixing,
refactoring, debugging and investigating failures, writing and running tests,
running builds and linters, profiling, dependency upgrades, and answering questions
about the code. A parent session picks it for development work and keeps `general`
for non-code tasks; `general`'s requests carry every tool and skill.

## Agent

`coder`, a pi-subagents agent (`common/agents/coder.pi.md`):

- reads the brief, the relevant code and the repository's AGENTS.md, and finds the
  repo's check commands;
- reproduces or measures a failure, slowdown or question before tracing it to a cause
  backed by command output or file lines;
- makes the scoped change in the surrounding code's style, with no unrelated cleanup;
- runs focused checks for the touched code, and one type checker after changes spanning
  files or a signature;
- asks before it installs a dependency, publishes, pushes or opens a pull request, unless
  the caller authorizes it;
- launches no subagents. When it needs helpers, it calls `contact_supervisor` once with
  `reason: "need_decision"` and one `DELEGATE <agent>: <task>` line per helper; the
  supervisor runs them and answers with one reply (`subagent_reply`);
- replies with `VERDICT: DONE|PARTIAL|BLOCKED`, the answer or root cause when asked,
  the changed paths and each check's result, in under 120 words.

It loads the `quality-code-design`, `quality-code-policy` and `quality-test-audit` skills and
inherits no others. When the caller names a repository URL or a checkout outside its project
root, it works in a unique temporary checkout and uses the `repomix` skill for broad lookups.

## Tools

`coder` carries no `tools` list, so its tool selection is unset: the child gets Pi's configured defaults plus the extensions it loads explicitly. A tool that only a parent extension provides, MCP included, is absent, because foreground children load no parent-only extensions and ambient MCP servers reach only runner-launched (background) children. Install these companion packages so the tools the agent's prompt expects exist:

- Code intelligence (`pi-lens`): `symbol_search`, `module_report`, `project_report`, `read_symbol`, `read_enclosing`, `ast_grep_search`, `ast_grep_outline`, `lens_diagnostics`, `pi_lens_activate_tools`, `ast_grep_replace`, and `lsp_navigation`.
- Test reports (`@srobroek/pi-code-quality`): `quality_test_summarize` and `quality_test_compare`.
- Dependency work (`@srobroek/pi-dep-update` and `@srobroek/pi-whats-new`): `dep_scan`, `dep_apply` and `version_gap_scan`.
- Web research (`pi-web-access`): `web_search`, `fetch_content`, `get_search_content` and `source_check`.
- MCP (`context7`): no longer selected by the agent (a selection lives only in the `tools` list). With `tools` omitted a foreground child still gets it from `mcp.json`. An explicit `tools` override must name `mcp:context7` for the whole server, or `mcp:context7/<tool>` for one tool.

Required companion packages: `pi-subagents`, `pi-lens`, `pi-web-access`, `@srobroek/pi-code-quality`, `@srobroek/pi-dep-update`, `@srobroek/pi-whats-new` and `@srobroek/pi-repomix`.

pi-lens keeps `ast_grep_*` tools inactive until `pi_lens_activate_tools` runs; they are available starting the next turn. Call `lsp_navigation` rename, rename_file and codeAction with `apply: false` to get the planned edits, check every target path is inside your working directory, then apply them with the edit/write tools.

## Install

Install the pi package from npm:

```sh
pi install npm:@srobroek/pi-agent-coder
```

## Works with

This package works with these pi packages. Install them next to it.

| Package | Required | For | Install |
| --- | --- | --- | --- |
| `pi-subagents` | yes | the subagent tool | `pi install git:github.com/nicobailon/pi-subagents` |
| `pi-lens` | yes | code-intelligence tools for the subagent | `pi install npm:pi-lens` |
| `pi-web-access` | yes | web search and fetch tools for the subagent | `pi install npm:pi-web-access` |
| `@srobroek/pi-code-quality` | yes | read-only test report analysis tools | `pi install npm:@srobroek/pi-code-quality` |
| `@srobroek/pi-dep-update` | yes | dependency scan and apply tools | `pi install npm:@srobroek/pi-dep-update` |
| `@srobroek/pi-whats-new` | yes | version gap scan tool | `pi install npm:@srobroek/pi-whats-new` |
| `@srobroek/pi-repomix` | yes | repository packing for external repositories | `pi install npm:@srobroek/pi-repomix` |
