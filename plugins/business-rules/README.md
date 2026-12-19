# business-rules

One skill for business rules in any project: where a rule lives (inline code, named guard, data, policy engine),
host-code guards and adapters, rule tests, the rules CI gate, the CEL gotchas a model gets wrong, and which
`cel-expr` tool to use. The default engine is CEL.

## Install

Install the Pi package from npm:

```sh
pi install npm:@srobroek/pi-business-rules
```

OpenCode:

```sh
opencode plugin add 'github:sjors-agentic/harness-plugins::path:plugins/business-rules/opencode'
```

Claude Code installs the same skill from this repository's marketplace:

```sh
claude plugin install business-rules@harness-plugins
```

## Skill

- `business-rules`: see `common/skills/business-rules/SKILL.md`.

The plugin also registers the `cel-expr` MCP server (`cel-expr-mcp`) from `common/.mcp.json`. Install the binary
yourself from a verified release.

The rules guidance is adapted from [cel-expr/skills](https://github.com/cel-expr/skills) (Apache-2.0).
