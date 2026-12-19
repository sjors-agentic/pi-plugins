---
name: architecture-guide
description: "Load for a project's architecture or stack: top-level dirs, lib ownership, docs/ files; repo layout via architecture-repositories."
---

# Architecture guide

Follow existing repository conventions and ownership where they differ from the defaults below. For single-language, polyglot monorepo or several repositories, or for a repository with several languages (layout, builds, CI, releases), load `architecture-repositories` too.

## Top-level directories

- `apps/` user-facing surfaces: web, admin, mobile, desktop, marketing, docs.
- `services/` long-lived backend deployables: API, RPC, webhooks, auth, billing.
- `functions/` serverless handlers, nested by platform (`aws-lambda`, `cloudflare`).
- `workers/` background jobs, queues, schedulers and consumers, nested by platform.
- `libs/` internal shared code by architectural role.
- `packages/` only for externally published or independently versioned packages.
- `schemas/` shared or public contracts.
- `data/` shared data assets with no single owner.
- `infrastructure/` shared platform and IaC.
- `tools/` maintained CLIs, generators, MCP implementations, reusable developer tooling.
- `scripts/` thin automation.
- `docs/`, `specs/`, `tests/`, `assets/`, `archive/` cross-cutting project material.

Keep deployment configuration that is not shared with the owning deployable, not in root `infrastructure/`. Keep generated outputs and caches out of source unless the project tracks them on purpose.

## Ownership

- `libs/` is organized by role: `domain`, `application`, `adapters`, `config`, `testing`, `ui`, `types`.
- `libs/domain` is pure domain logic. It must not import network, database, filesystem, framework or cloud SDK dependencies.
- Keep components local to an app. Move shared primitives and design-system code to `libs/ui` only when that reduces present total complexity (consumer count alone decides nothing). Shared UI is more stable than app-local UI: typed props, documented variants, reusable accessibility behavior.
- Owned assets live with the owner: `services/*/data` (database assets under `data/database/`, one folder per asset kind), `services/*/contracts`, and prompts and evals under the owning service or library. Notebooks stay with the owning domain.
- Root `schemas/` holds only shared or public contracts, and root `data/` only assets with no single owner. Generated clients live with their consumers or in independently versioned packages.
- Product AI agents belong to services or libraries. Never create a root `agents/` directory for product code.

## Docs files

Keep durable project knowledge under `docs/`, and read it before inferring architecture or stack from generated files. When the task needs information that no file holds, create the smallest useful file instead of putting it in agent context files. Typical names are `architecture.md`, `stack.md`, `operations.md` and `product.md`.

`docs/engineering.md` is the agent-readable engineering doc, linked from `AGENTS.md` and read before work in the repo. It holds the stack (link `docs/stack.md` instead of copying it), layout and dependency direction, standards and approved departures with reasons, how to build, test and lint, and repo conventions. `quality-code-policy` states when to update it. For durable architectural decisions, follow `quality-code-design` `references/lifecycle.md` (Durable decisions).
