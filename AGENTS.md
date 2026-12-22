# AGENTS.md

Plugins for the pi coding agent. Each `plugins/<name>/` is published to npm as `@srobroek/pi-<piName or name>`. Stack, layout, CI and releases: [docs/engineering.md](docs/engineering.md).

## Sources and output

- Sources: `plugins/<name>/package.json`, `common/` (skills, agents, formulas), `pi-src/` (extensions), `shared/` (logic that several extensions of one plugin use), and `lib/` (code that several plugins use).
- Output, never edited by hand: `plugins/<name>/pi/` (the published package), `INVENTORY.md` and `inventory.json`. Edit the source, run `bun run build`, commit both.
- A pi agent is `common/agents/<id>.pi.md`. A skill is `common/skills/<name>/SKILL.md`. The vendored impeccable skill keeps `*.pi.md` variants because `scripts/vendor-impeccable.ts` writes them.

## Commands

- `task install`, `task build`, `task verify` (everything CI runs). Use bun, never npm. `mise install` gets `bun` and `task`.
- `bun test`, `bun run typecheck`, `bun run lint` (Biome), `bun run check` (`harness-kit check`: generated files are current).
- Content checks: `steering`, `pitfalls`, `descriptions`, `concerns`, `mcp` (a skill or agent may name only an MCP server that a plugin registers in `common/.mcp.json` or `registerMcpServer`). A skill records recurring failures in `references/pitfalls.md`.
- A test that does real process or git work sets a measured `setDefaultTimeout`. Signal only PIDs you started, never `pkill -f`. Write executables in tests through `writeExecutable` from `@srobroek/pi-lib/executable-fixture`.

## Threat model

[THREAT_MODEL.md](THREAT_MODEL.md) is the baseline for reviews, audits and tests. Hostile or tampered receipts and exports are out of scope: do not add tests for them.

## Conventions

- `lib/` is imported as `@srobroek/pi-lib/<module>` and inlined into each bundle. No plugin imports another plugin.
- Keep decision logic in pure exported functions and test them directly. `pi-src/` files are thin adapters over the pi extension API.
- Descriptions of skills, agents and tools are sent on every request: keep them short (`bun run descriptions`).
- Exact version pins in docs and `.mcp.json` (`uvx pkg@1.2.3`, `npx -y pkg@1.2.3`) keep the shapes Renovate's custom managers match.
- Commit email for this repository: `s.robroek@vxsan.com`.

## Commits and releases

Conventional Commits with the plugin as scope: `feat(beads): ...`. Only `feat`, `fix`, `refactor` and `docs` commits under `plugins/<name>/` cut a release of that plugin; `!` or `BREAKING CHANGE` cuts a major. The commits reach `main` through PRs, and a release PR that release-please opens ships them. Details and the dry run: docs/engineering.md.
