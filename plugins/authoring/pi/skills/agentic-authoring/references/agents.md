# Agents

An agent is a subagent definition: frontmatter that sets its description, tools and model, and a
body that becomes its system prompt. The parent sees the description when it picks an agent; the
body loads when the agent is spawned.

## Where agents live

- Claude Code reads `agents/<name>.md` from a plugin, `.claude/agents/` or `~/.claude/agents/`.
- pi runs agents through pi-subagents, from a package's `agents/` or the user's agent directory.
- In pi-plugins, write `plugins/<name>/common/agents/<id>.pi.md` by hand. harness-kit copies it to
  `plugins/<name>/pi/agents/<id>.md` without translation; that copy is output.

## Frontmatter

- The description says what the agent does, when the parent spawns it and where its job ends, in at
  most 150 characters in pi-plugins (`bun run descriptions`). An agent that only a pipeline spawns by
  name needs a few words.
- Give the agent the tools its role needs and no more. A reviewer reads, and an implementer also writes.
  A shipped pi agent carries no `tools` list (`scripts/pi-agents.test.ts` checks): its prompt states
  the limits, and `subagentOnlyExtensions` loads the extensions whose tools it needs.
- In pi-plugins, pin no model. On pi, the model comes from `subagents.agentOverrides.<name>.model` in
  the user's settings.
- Each skill in the `skills:` list of a pi agent ships in the agent's plugin or in a global pi
  package, as `scripts/pi-agents.test.ts` checks. The pi-subagents runner drops an unknown name without a message.

## Body

- Open with the role in one sentence and the scope boundary in another.
- Give the task and its decision boundaries. Say what the agent settles alone, what goes back to
  the parent, and what belongs to another agent.
- Put the constraints of the task in the body or in the spawn prompt. No hook supplies them.
- Leave out generic advice on being an agent, which the harness gives already. Leave out
  instructions to verify or to spawn a verifier.
- End with the output contract: the first line of the reply (a verdict from a fixed set), sections
  that appear only when non-empty, evidence as `path:line`, and a length cap. Tell the agent to
  reference code and diffs by location instead of reprinting them.

## Template

```markdown
---
name: <id>
description: "<what it does>; <when to spawn it>; <where its job ends>."
subagentOnlyExtensions: npm:<package>
skills: <skill>, <skill>
inheritProjectContext: true
inheritSkills: false
---

You are <role>. <Scope boundary.>

## Task

<The goal, the inputs the parent passes, and the decision boundaries.>

## Output

Begin your reply with `VERDICT: PASS`, `VERDICT: PARTIAL` or `VERDICT: FAIL` and one line of why.
Then list findings as `path:line` with one line each; leave out a section that is empty. Stay under
<N> words.
```
