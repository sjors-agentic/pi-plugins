# Tools and formulas

## Tools

A tool is a typed function the model calls. Use one for deterministic work the model has to
remember to do. Use one also when prose would walk the model through steps a program can run. The
tool does the work, and the skill keeps the judgment: when to call it and what to do with the result.

- Name it `<plugin>_<verb>`: `authoring_lint`, `dep_scan`.
- The first line of the description says what the tool does, in at most 120 characters. Code Mode
  lists only that line, and every request carries it. Further lines hold the detail.
- Keep the input schema small, with one short description per parameter. The harness-plugins cap
  is 1500 characters, or 3000 for a Code Mode tool (`bun run descriptions`).
- Return compact text with the summary or verdict on the first line, then the details. Put data a
  script needs in `details` or `structuredContent`.
- Report a failure as an error result: on pi, throw from `execute` or return `isError: true`. A
  failure that returns success text reads as success.
- A tool that guards integrity fails closed: when it cannot decide, it refuses and says why.
- A tool with side effects states its boundary in the description. When it asks for
  confirmation, a setting the user turns on controls the prompt.
- Wrap an existing script as a subprocess when one exists, so its logic and its tests stay where they are.
- pi registers a tool with `pi.registerTool` and a TypeBox schema, in an extension. Claude Code gets
  tools through an MCP server in `.mcp.json`. When a harness lacks the tool, the skill names the
  script or command that does the same job there.
- Keep each decision in a pure exported function over plain inputs, and test that function. The
  extension factory stays a thin adapter that reads the host context, calls the functions and
  returns the cleanup. Filter on cheap facts (tool name, path prefix) before any file read or subprocess.

## Formulas

A Beads formula is a TOML template that `bd` turns into a molecule: a root issue with one child
per step. This section covers writing the file. For pouring, bonding and working molecules, and
for the `bd` commands, load the `beads-guide` skill.

```toml
formula = "<name>"
description = "<what one run delivers>, for {{title}}"
type = "workflow"
version = 1

[vars.title]
description = "The name used in every step title"
required = true

[[steps]]
id = "design"
title = "design {{title}}"
type = "task"
labels = ["<name>:design"]
metadata = { execution_agent_type = "<agent>" }
description = "<What the step delivers and when it is done.>"

[[steps]]
id = "implement"
title = "implement {{title}}"
type = "task"
needs = ["design"]
description = "<...>"
```

- A variable has a `description`, and either `required = true` or a `default`; `enum` lists the
  allowed values. `condition = "{{var}} == yes"` drops a step for the other value.
- `needs` orders the steps. A step whose work is its children stays open until they close, so
  it needs no wait of its own.
- `metadata.execution_agent_type` names the subagent that works the step. Name an agent that the
  plugin or a global package ships. The Beads routing gate routes the step by this name.
- A fixed label per step (`<name>:<step>`) lets `bd ready --label` list one step across molecules.
- An agent reads the step description when it claims the step, so the writing style applies. Give
  the goal, what done looks like, and the decision boundaries. Say what closes the step. When other
  work can cover the step, name that work.
- Formulas live in `plugins/<name>/common/formulas/<name>.formula.toml`. A tool of the plugin copies
  them into `.beads/formulas/` in the session's store. `tests/formulas.test.ts` checks every
  formula's text against the steering rules and its agent names against the routing gate.
