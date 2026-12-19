---
name: agentic-authoring
description: Use when writing, reviewing or auditing a skill, agent, AGENTS.md, rule, plugin, extension, tool, gate, command or Beads formula for Claude Code or pi.
---

# Agentic authoring

Agentic tooling is the text and code that steers a model: skills, agents, steering files, rules,
plugin and extension code, tools, gates, commands and formulas. Edit the source, never an installed
or generated copy. Machine-wide configuration lives in chezmoi (use the `chezmoi-editor` skill when
it is installed), and a project owns its own `AGENTS.md`, `.pi/` and `.claude/`.

## Choose the surface, then the reference

Decide where the guidance lives before you write it. The [surface choice](references/surface-choice.md)
reference maps each need to a surface: steering, a rule, a skill, a tool, a gate, a command or an agent.

| Writing | Reference |
| --- | --- |
| a skill: `SKILL.md`, its references and scripts | [skills](references/skills.md) |
| a subagent definition | [agents](references/agents.md) |
| `AGENTS.md`, `CLAUDE.md` or a rule | [steering](references/steering.md) |
| a tool the model calls, or a Beads formula | [tools and formulas](references/tools.md) |
| a gate that blocks a call, and its refusal | [gates](references/gates.md) |
| an audit of existing steering | [audit](references/audit.md) |

## Writing style

The style applies to every kind, and to this skill:

- Write in a normal tone. Current models follow a plain instruction; capitals and `CRITICAL` or `MUST`
  markers make them overtrigger.
- Give the reason in one clause when it is not obvious. The model then applies the rule to cases the text does not list.
- Describe the goal and the constraints, and let the model plan the steps.
- Put deterministic work (parsing, counting, validating) in a script or a tool. The text says when
  to run it and how to read its output.

[references/style.md](references/style.md) has the rest (verification, decision boundaries, positive
examples, short descriptions), with examples and the vendor guidance behind them.

## Lint

Run `authoring_lint` on the skills, references, agents, rules and `AGENTS.md` files you changed. On
pi, auto-lint adds its errors to the result of each `write` or `edit` of such a file. Errors break a
repository check, so fix them. Fix each warning unless the word is quoted or is itself the subject.

## Beads and SpecKit

For Beads work, molecules and the `bd` commands, load the `beads-guide` skill. For SpecKit specs,
plans and tasks, load the speckit skills (`speckit-setup`, `speckit-ledger`, `speckit-bugfix`).
