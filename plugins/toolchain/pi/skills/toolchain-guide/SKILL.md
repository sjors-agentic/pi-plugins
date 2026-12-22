---
name: toolchain-guide
description: "Load before answering which stack, dependency, package manager, linter, test runner, logger, scanner, infra or CI cache."
---

# Toolchain guide

Defaults below. For anything a row in the routing table covers, read that skill's file
(listed too; the path is relative to this skill's directory) in this turn and
answer from it.

## Stack, package manager, task runner

- Keep an existing project's tools unless the task is setup, migration or standardization.
- New project: choose for its constraints. Options are bun, npm, uv, pip, Poetry, mise, nvm, pyenv, Task, make.
- Add, remove and upgrade dependencies with the package manager CLI (`bun add`, `uv add`, `cargo add`, `go get`), never by hand-editing dependency tables.
- Task (go-task, `Taskfile.yml`, pinned in `mise.toml`) for the task surface: safety values inline in the command, arguments after `--`. `mise` for language and tool versions, `moon` for task orchestration in larger monorepos. Each is an independent choice.
- TypeSpec is the source of every serialized or published contract you own. Emitters, exceptions and the pinned tool versions (install via mise) live in `toolchain-api`.

## Frontend

- React + Vite for SPAs and product UIs; Vue + Vite when Vue fits the team or domain better.
- Next.js for SSR or full-stack React; Astro for marketing, static and docs sites.
- Framework-native UI kits: shadcn/ui or Base UI for React, PrimeVue or Nuxt UI for Vue.
- Store-first client state and TanStack Query for server state, unless the codebase has a stronger convention.

## Infrastructure

- Terraform or OpenTofu is the baseline for shared infrastructure.
- CDK only when application code and AWS constructs are tightly coupled.
- Kubernetes and Helm only when the project already has, or clearly needs, platform orchestration.

## Other conventions

- Workers, queues and scheduled jobs: document delivery guarantee, ordering, concurrency, retry policy, idempotency and dead-letter behavior where correctness depends on them.
- Other actors editing the same checkout is normal: do not clean up, commit, stash or revert their changes. If one repeatedly overwrites your edits, move to a linked git worktree.
- Before `wt step prune`, run `wt step prune --dry-run` and record each candidate tip with `git rev-parse`.
- Language plugins add `lang-<language>-libraries` skills with library standards; design guidance is in `quality-code-design`.

## Routing

| Situation | Read file |
| --- | --- |
| Per-language libraries or tools, choosing a language, or about to write your own code for a common concern | `../toolchain-languages/SKILL.md` |
| REST/OpenAPI, gRPC, Connect, GraphQL, events, webhooks, MCP; API design rules and tests | `../toolchain-api/SKILL.md` |
| Logging, tracing, metrics, quality and security scanners for a service, worker or CI | `../toolchain-quality-observability/SKILL.md` |
| GitHub Actions workflows: required checks, matrices, caches, action pinning, attestation | `../ci-github-actions/SKILL.md` |
| Toolchain download or compiler caches, worktree build output, cache roots and sizes | `../ops-toolchain-cache-policy/SKILL.md` |
| Config that would set `CARGO_TARGET_DIR` or `build.target-dir` machine-wide | `../ops-no-global-cargo-target/SKILL.md` |
