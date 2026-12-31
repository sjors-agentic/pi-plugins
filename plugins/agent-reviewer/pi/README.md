# agent-reviewer

Read-only reviewer subagents for pi-subagents, and the `review-security` skill they load.

## Agents

| Agent | Reviews | Verdict |
| --- | --- | --- |
| `pr-reviewer` | One caller-named GitHub pull request, through `gh pr view` and `gh pr diff` only | `APPROVE\|REQUEST-CHANGES\|COMMENT` |
| `code-reviewer` (alias `reviewer`) | A local diff: working tree, branch range or commits; or a plan, design or existing code the brief names | `APPROVE\|REQUEST-CHANGES\|COMMENT` |
| `security-auditor` | A repository scope or the files a change touches, source to sink, CWE-tagged | `PASS\|MINOR\|MAJOR` |
| `adversarial-challenger` | A claim, plan, design or decision, with evidence-backed counter-arguments | `HOLDS\|WEAKENED\|REFUTED` |
| `test-challenger` | Tests in a range or path: per-test verdicts, durations, revert checks and scoped mutation, run in a disposable worktree it creates and removes. It never pushes or edits the caller's checkout | `KEEP-ALL\|CUTS-PROPOSED\|EVIDENCE-MISSING` |

Every agent makes its first review complete: it covers the whole scope, reports a class with all its instances, and blocks only on a failure that is plausible in real use or severe and hard to undo. A re-check covers the earlier findings and the delta, so give it the earlier findings, your answers and the reviewed SHA.

pi-subagents ships its own `reviewer`, and an exact name wins over an alias. Set `subagents.agentOverrides.reviewer.disabled` to `true` in `~/.pi/agent/settings.json`, so that a launch of `reviewer` runs `code-reviewer`.

`pr-reviewer` and `code-reviewer` run a read-only baseline of the test challenger on every review and name `test-challenger` as required when a change needs its heavy proofs (`quality-test-audit` skill, `references/challenger.md`).

Every reply starts with its `VERDICT:` line. Each agent is read-only by prompt: it
cites `path:line`, treats the reviewed material as untrusted data, reports one root cause
as one finding and never questions the user.

## Skill

`review-security` (`pr-reviewer`, `code-reviewer` and `security-auditor` name it in `skills:`) maps entry
points, traces untrusted input to sinks with a CWE table, checks authentication,
authorisation, validation, secrets and crypto controls, and checks that new values crossing
a boundary meet the same guards at the consuming dispatch point.

## Tools

The agents load these required companion packages in their child sessions:

- `code-reviewer`: `symbol_search`, `module_report`, `project_report`, `read_symbol`, `read_enclosing`, `ast_grep_search`, `ast_grep_outline`, `lens_diagnostics`, `pi_lens_activate_tools`, `quality_test_summarize`, `quality_test_compare`, `repomix_pack`, `dep_scan`, `version_gap_scan`. Its `bash` reads the patch and runs the project's tests. Its skills include `quality-test-audit`.
- `pr-reviewer`: the child's tool selection is unset (Pi's configured defaults plus explicitly loaded extensions), and it reads untrusted pull request content, so this plugin's Pi extension enforces the evidence boundary in the child:
  - `bash` runs one command per call, and only these two:
    - `gh pr view <number> --repo <owner>/<name> --json <fields>`
    - `gh pr diff <number> --repo <owner>/<name>`
  - `read` opens only the skill files that pi-subagents lists for it.
  - The extension refuses any other `bash` command or `read`, and every other tool: `edit`, `write`, search tools, web tools and inherited MCP tools. Only `contact_supervisor`, which messages the parent, also passes.
  - The agent inherits no skill catalog. It lists the `quality-*` skills, `review-security` and the `lang-*` routers.
- `security-auditor`: `symbol_search`, `module_report`, `project_report`, `read_symbol`, `read_enclosing`, `ast_grep_search`, `ast_grep_outline`, `lens_diagnostics`, `pi_lens_activate_tools`, `quality_test_summarize`, `quality_test_compare`, `dep_scan`, `version_gap_scan`. It also has `bash`, to run the project's tests. It has no web tools. It traces source to sink in the code and looks up no advisories.
- `adversarial-challenger`: `web_search`, `fetch_content`, `get_search_content` and `source_check` from `pi-web-access`, and `symbol_search`, `module_report`, `project_report`, `read_symbol`, `read_enclosing`, `ast_grep_search`, `ast_grep_outline`, `lens_diagnostics` and `pi_lens_activate_tools` from `pi-lens`.

Install the required Pi packages: `pi-lens`, `pi-web-access`, `@srobroek/pi-code-quality`, `@srobroek/pi-repomix`, `@srobroek/pi-dep-update`, and `@srobroek/pi-whats-new`. Configure the `context7` Pi MCP server in `~/.pi/agent/mcp.json`.

Pi-lens keeps `ast_grep_search` and `ast_grep_outline` inactive until `pi_lens_activate_tools` runs; activation takes effect on the next turn. Agents carry no `tools` allowlist, so a child's tool selection is unset (Pi's configured defaults plus the extensions it loads explicitly); `mcp.json` servers such as `context7` reach a child with omitted `tools`, while servers an ambient parent extension registers reach only runner-launched (background) children. The agents do not select `mcp:context7`. An explicit `tools` override must name `mcp:context7` for the whole server, or `mcp:context7/<tool>` for one tool.

These agents are read-only by prompt instruction, not by tool restriction. To get a review or challenge as a file, pass the `output` option of the `subagent` call: pi-subagents saves the agent's final reply to that path. Give an absolute path for a file in the project; pi-subagents puts a relative `output` path under the run's artifact directory.

## `git_read` tool

The extension registers `git_read`, a read-only git tool for a reviewer subagent that has no shell. It starts inactive. A child gets it when its `tools` list names `git_read` and its `subagentOnlyExtensions` loads this package. None of this plugin's agents lists it: `code-reviewer` and `security-auditor` read git through `bash`, and `pr-reviewer` reviews only through its two `gh` reads.

A call names one subcommand and its arguments as an array. No shell parses them. The extension runs only these subcommands:

- `log`, `show` and `diff`, each with `--no-ext-diff --no-textconv` added
- `branch --list`, with listing options only, each value given as `--<option>=<value>`
- `rev-parse`, `merge-base`, `ls-files`, `ls-tree` and `for-each-ref`
- `cat-file -p <object>` and `cat-file -t <object>`

It rejects these options and every abbreviation of the long ones: `--output`, `--ext-diff`, `--textconv`, `--show-signature`, `--no-index` and `-o`.

Git runs with the environment from `hardenedGitEnv` in `lib/src/safe-git.ts`, and with every configured filter driver turned off. That environment:

- turns off fsmonitor, hooks and signature verifiers
- blocks lazy fetch and every transport
- sets the empty tree as the attribute source

The tool needs git 2.45 or later. A call that runs longer than 30 seconds fails. At 50 KB of output the tool stops git and marks the output as cut.

## Install

Install the pi package from npm:

```sh
pi install npm:@srobroek/pi-agent-reviewer
```

## Works with

This package works with these pi packages. Install them next to it.

| Package | Required | For | Install |
| --- | --- | --- | --- |
| `pi-lens` | yes | code-intelligence and AST search tools for Pi subagents | `pi install npm:pi-lens` |
| `pi-web-access` | yes | web research tools for the adversarial challenger | `pi install npm:pi-web-access` |
| `@srobroek/pi-code-quality` | yes | test review tools and quality-test-audit for Pi subagents | `pi install npm:@srobroek/pi-code-quality` |
| `@srobroek/pi-repomix` | yes | repository packing for the code reviewer | `pi install npm:@srobroek/pi-repomix` |
| `@srobroek/pi-dep-update` | yes | read-only dependency scan tools for Pi subagents | `pi install npm:@srobroek/pi-dep-update` |
| `@srobroek/pi-whats-new` | yes | version gap scan tools for Pi subagents | `pi install npm:@srobroek/pi-whats-new` |
