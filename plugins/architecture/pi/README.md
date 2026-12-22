# architecture

Architecture guidance as skills, plus an `architect` subagent that writes design and research documents.

| Skill | When |
| --- | --- |
| `architecture-guide` | Top-level directories (`apps/`, `services/`, `functions/`, `workers/`, `libs/`, `packages/`, `schemas/`, ...), placing libs by role, owner-local assets and data, generated clients, UI primitives and product agents, and durable project knowledge under `docs/` |
| `architecture-repositories` | Single-language repository, polyglot monorepo or several repositories; layout by deployable with native workspaces per language, shared contracts with generated clients, task runners and build tools, CI selection, ownership and per-component releases |

## Agent

`architect`, a pi-subagents agent (`common/agents/architect.pi.md`), designs systems, modules and APIs
and turns a hard change into an ordered implementation plan. It starts its reply with
`VERDICT: DESIGNED|PARTIAL|BLOCKED`.

It writes design and research documents where the caller names them. Its prompt, not a
permission, limits its writes to those documents, and it never edits product code, builds
or commits. It may launch `scout` for recon across several files when delegation is
authorized. It loads the `architecture-*`, `quality-code-design`, `lang-*` quality and testing,
`toolchain-guide` and `aws-guidance` skills.

## Tools

`architect` adds `symbol_search`, `module_report`, `project_report`, `read_symbol`, `read_enclosing`, `ast_grep_search`, `ast_grep_outline`, `lens_diagnostics`, `pi_lens_activate_tools`, `web_search`, `fetch_content`, `get_search_content`, `source_check`, `repomix_pack`, `dep_scan`, `version_gap_scan`, and `mcp:context7` to its existing tools. Pi-lens keeps `ast_grep_search` and `ast_grep_outline` inactive until `pi_lens_activate_tools` runs; activation takes effect on the next turn. `lsp_navigation` and `ast_grep_replace` are not granted.

`architect` also has `bash` for read-only inspection such as `git log`. It has `write` and `edit` for its design and research documents:

- Name an absolute path in the task, and it writes the document there.
- Pass the `output` option instead, and pi-subagents tells it to write its full reply to that path. Give an absolute path. pi-subagents puts a relative `output` path under the run's artifact directory.
- A document has no word cap. The reply keeps the cap.

Required packages: `pi-subagents`, `pi-lens`, `pi-web-access`, `@srobroek/pi-repomix`, `@srobroek/pi-dep-update`, and `@srobroek/pi-whats-new`. Configure the `context7` MCP server in `~/.pi/agent/mcp.json` for `mcp:context7`.

## Install

Install the pi package from npm:

```sh
pi install npm:@srobroek/pi-architecture
```

## Works with

This package works with these pi packages. Install them next to it.

| Package | Required | For | Install |
| --- | --- | --- | --- |
| `pi-lens` | yes | code-intelligence and AST search tools for the architect | `pi install npm:pi-lens` |
| `pi-web-access` | yes | web research tools for the architect | `pi install npm:pi-web-access` |
| `@srobroek/pi-repomix` | yes | repository packing for the architect | `pi install npm:@srobroek/pi-repomix` |
| `@srobroek/pi-dep-update` | yes | read-only dependency scan tools for the architect | `pi install npm:@srobroek/pi-dep-update` |
| `@srobroek/pi-whats-new` | yes | version gap scan tools for the architect | `pi install npm:@srobroek/pi-whats-new` |
