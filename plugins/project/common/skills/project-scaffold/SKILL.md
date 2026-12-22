---
name: project-scaffold
description: Scaffold a project with its language tools after project and governance decisions are approved.
---
# Project scaffold

Interview the user, then set the project up with each language's own tools. Never copy template trees by hand. Keep what an existing repository already has unless the user asks to change it.

For Pi configuration, installed packages, project-local skills, prompt templates, MCP servers, and reloading, load the `new-project` skill when it is installed. Do not duplicate its harness setup here.

Preferences live in other skills; load them by id: `toolchain-guide` (routes to the stack, language, CI, cache and shell skills), `architecture-guide`, `quality-code-design`, `license-picker`. Where neither this skill nor those say what to use, ask the user. Do not invent a pick.

## 1. Interview

Ask in rounds, skipping what the argument or repository already answers. `git rev-parse --is-inside-work-tree` and `git ls-files | head` tell greenfield from existing; an existing repository follows `references/brownfield.md`.

1. Shape: purpose in one sentence, project name; app, library, CLI, service, worker or desktop app; language(s); one package or a monorepo.
2. Governance and forge (`references/governance.md`): CODEOWNERS owner, security and conduct contacts, license, public or private, GitHub or GitLab, default branch `main`.
3. Capabilities (`references/capabilities.md`), only those that apply: HTTP API contract, i18n, accessibility, infrastructure (AWS CDK only for AWS projects).
4. Delivery: CI, hooks and release flow (`references/ci-hooks.md`); Renovate or Dependabot.
5. Workflow: Beads, SpecKit, journeys, parallel agents with worktrees (`references/worktrees.md`); secrets.
6. Defaults gate: offer the documented defaults when they fit; otherwise match existing tooling or ask. Ask once.

Read the plan back (name, shape, languages, layout, tools and pinned versions, capabilities, files to create) and wait for approval before writing. Leave a visible placeholder (for example `@TODO-owner`) for an unknown, non-essential answer and list it in the final report.

## 2. Create the repository

1. Create the repository and `.gitignore` with the language's documented tools; extend generated files rather than replacing them.
2. Preserve an existing toolchain manager. For a new project, offer mise, npm, Homebrew and pipx as applicable. Pin runtimes in their language files.
3. Add a `Taskfile.yml` with the quality gate as one `check` task plus `fmt` and `test`, run as `task check`. Pin `task` 3.55.0 in `mise.toml`; put safety values inline in commands and take arguments after `--`. `check` runs no formatter in write mode; the hygiene hooks may rewrite files, so rerun it (`references/taskfile.md`). Task runner choice is `toolchain-guide`; a larger monorepo may want `moon` (ask).
4. Language setup: `references/rust.md`, `python.md`, `go.md`, `typescript.md`. Several languages or packages: `references/monorepo.md`.
5. Commit an explicit formatter config per language (`references/formatters.md`), in the language's native config, one formatter per file type.
6. License through `license-picker`; a published project also gets REUSE (`license-picker`'s REUSE reference). Then a short `README.md` (what, install, usage, how to run `task check`).
7. Secrets: load `project-secrets` (fnox.toml, 1Password refs, GitHub Actions targets, AWS leases). Skip when the project has none.

Tree and file contents: `references/layout.md`.

## 3. Pi project tooling

When the `new-project` skill is installed, follow it for Pi project packages, skills, prompt templates and MCP servers. Project-local skills use `.pi/skills/<id>/SKILL.md`, prompt templates `.pi/prompts/<name>.md`; settings and MCP configuration live in `.pi/settings.json` and `.pi/mcp.json`. Review project resources before granting project trust.

## 4. Tracking and workflow (if chosen)

- Beads: load `beads-guide` and follow its setup reference after confirming the repository uses no other tracker. If another tool manages its git hooks, use `bd init --skip-hooks`.
- SpecKit: `speckit-setup` (needs `bd`). Journeys: the `journeys-guide` skill.
- GitHub branch protection, merge queues and CI lanes: `delivery-git-workflow`, `repo-setup-parallel-agents.md`.
- Worktrees: `references/worktrees.md`. Rust never sets a global `CARGO_TARGET_DIR` (`ops-no-global-cargo-target`); caches follow `ops-toolchain-cache-policy`.
- Hooks, CI jobs, release-please and Renovate defaults: `references/ci-hooks.md`. Wire hooks into `task check` so CI and local agree.

## 5. First commit and verify

1. Run `task check` until green. A tool that cannot run is "not run", never a pass. Fixer hooks may rewrite files and fail the first run; review the diff and rerun.
2. Validate the Pi config in `.pi/` (`settings.json`, `mcp.json`), when the scaffold wrote any, and confirm its packages load.
3. Stage specific files, review, commit once: `chore: scaffold <name>`. Do not push or create the remote unless asked; offer it. On a new GitHub repository, set merge settings (`references/governance.md`). If the repository will publish GitHub releases, offer to enable immutable releases and wait for approval (same file).
4. Report: what was created, versions chosen, commands to run, open decisions.

Checklist: git initialised; tools pinned; gate green; license set; `README.md`, `AGENTS.md`, `docs/stack.md`, `docs/engineering.md` written and linked from `AGENTS.md`; formatter config committed; `.gitignore` covers build output and `.env`; no secrets committed; one commit.
