# Adoption Policy

The policy for adopting a plugin, skill or MCP server on pi.

## Decisions

- `Use existing`: already installed or configured. The scan's `local` source
  lists installed plugins (`plugin:`) and skills (`skill:`); MCP servers show as
  counts, so confirm with the user. A plugin that a catalog only lists is
  `Adopt`, not `Use existing`.
- `Adopt`: install at project scope (see *Scopes*). Install user-wide only when
  the user asks for it.
- `Trial`: useful but risky or unclear. Try it in a throwaway project or
  worktree without changing this project's source or the user's global config,
  and only after approval.
- `Reject`: unsafe, stale, unlicensed, duplicate, incompatible, or too weak.
- `Build`: nothing that exists fits well enough.

## Scopes

| Artifact | Project scope (default) | User-wide (ask separately) |
| --- | --- | --- |
| Pi package | add `npm:@srobroek/pi-<name>` to `packages` in `.pi/settings.json` | `pi install npm:@srobroek/pi-<name>` |
| MCP server | add it to `.pi/mcp.json` | `~/.pi/agent/mcp.json` |
| Skill | copy the skill directory to `.pi/skills/<name>/` | `~/.pi/agent/skills/<name>/` |

A command that runs package code (`npx -y`, `bunx`, `uvx`, `docker run`, an
install script) needs its own confirmation that names the package and version.

## Catalog adoption

When a tool should be reusable across projects:

1. Prefer the upstream package or repository over copying its files.
2. Do not vendor third-party skill trees into this repository when the
   upstream publishes a catalog or package.
3. A Claude Code marketplace entry is a pointer to source. Pi does not
   install from it; adapt the skill or find the plugin's pi package.

## Vetting rubric

Score each serious candidate on:

- **Popularity**: downloads, stars, Smithery use count, dependents.
- **Maintenance**: recent commits or releases, an identifiable maintainer,
  issue response.
- **Code quality**: readable source, tests or CI, schemas, typed config, error
  handling.
- **Security**: license, required secrets and their scope, destructive tools or
  write access, telemetry, network calls, how it installs (a published package
  or a script piped into a shell).
- **Fit**: overlap with installed plugins and skills, local versus hosted,
  simplicity, pi compatibility.

Reject:

- prompt-only wrappers around tools pi already exposes cleanly;
- broad secret requirements without a strong reason;
- hidden or piped install scripts;
- missing licenses;
- duplicates of a better-maintained installed plugin or skill.
