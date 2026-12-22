# worktrunk

[Worktrunk](https://github.com/max-sixty/worktrunk) (`wt`) support for pi. It refuses no shell call.

It does two things:

- Raises the timeout of a short `wt switch` call so foreground hooks finish.
- Ships the `worktrunk-worktrees` skill.

## Install

```sh
pi install npm:@srobroek/pi-worktrunk-merge-policy
```

Needs `wt` and `git` on `PATH`.

## Merge guidance

The plugin does not check `wt merge` calls. The `worktrunk-worktrees` skill carries the rule as
guidance: a worker-to-epic merge passes `--no-squash --no-ff` to keep per-commit history, and
`wt merge` runs from the source worktree.

## Skill

`worktrunk-worktrees`: the worktree discipline. Create with `wt switch`, cut from the recorded base
commit, use absolute paths, wait for provisioning, merge from the source worktree.

## Extension

One extension, `pi/extensions/worktrunk.js` (source `pi-src/worktrunk.ts`).

| Feature | pi hook | Behavior |
| --- | --- | --- |
| `wt switch` timeout | `tool_call` on `bash` | Raises a `timeout` shorter than 600 s to 600 s on a `wt switch` call, so foreground hooks are not killed mid-provisioning. pi's bash tool has no default timeout, so a call without one is left alone. |

pi has no worktree-strategy hook. pi-subagents allocates its child worktrees itself, running
`wt -C <root> switch --create <branch> --base <commit> --no-cd --no-hooks --format json` with
`spawnSync` from its extension process, not through the bash tool. pi fires `tool_call` only for tool
calls, so the timeout hook does not see that allocation.

pi-subagents' foreground children do not load the parent's extensions ([required host extensions](https://github.com/nicobailon/pi-subagents/blob/main/docs/agents.md#required-host-extensions)). List this extension for every child in `~/.pi/agent/settings.json`:

```json
{
  "subagents": {
    "defaultSubagentOnlyExtensions": ["npm:@srobroek/pi-worktrunk-merge-policy"]
  }
}
```

An agent that sets its own `subagentOnlyExtensions` replaces this default, so it must list the package too.
