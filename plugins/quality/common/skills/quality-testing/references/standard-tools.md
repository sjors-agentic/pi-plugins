# Standard tools before custom checkers

Read when a static check could replace a test, or before you write a checker of your own:
an AST walker, a regex scanner, a custom harness. Look for a standard tool first. A
hand-rolled checker needs a stated reason, such as no standard tool covering the rule.

| Rule to enforce | Standard tool |
| --- | --- |
| Import and layer rules | import-linter |
| Style, bug patterns, project conventions | ruff or eslint rules |
| Code patterns | ast-grep or semgrep |
| Dependencies and licences | cargo-deny |
| Workflows | actionlint and zizmor |
| Test conventions | pytest plugins |

The language's concerns table (through the `toolchain-languages` skill's
`references/concerns.md`) lists more.
