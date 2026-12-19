---
name: architecture-repositories
description: Use when choosing single-language, polyglot monorepo or polyrepo, or laying out a repository with several languages.
---

# Single-language, polyglot and multi-repository layouts

Directory names and contract placement follow `architecture-guide`. Draw repository, workspace, deployment and release boundaries separately, by deployment, ownership and access, not by language.

| Criterion | One language, one repository | Polyglot monorepo | Several repositories |
| --- | --- | --- | --- |
| Deployables and cadence | One product or ecosystem | Independent deployables, own cadence | Strong release autonomy |
| Contracts | Native package interfaces | Contract and consumer land in one PR | Published, rarely changing |
| Ownership | One small team | Shared governance, ownership per directory | Autonomous teams |
| CI cost | Lowest | Needs selective jobs and caching | Smaller pipelines, platform setup repeated |
| Access | One trust level | Everyone reads everything | Source visibility must differ |

Default for a TypeScript web app with Python Lambda functions that share contracts and owners: one polyglot monorepo laid out by deployable, with native workspaces per language and an independent deploy pipeline per deployable. Choose separate repositories only when source access or team autonomy requires it.

## Lay out by deployable

```text
apps/web/                       TypeScript (bun workspace member)
functions/aws-lambda/orders/    Python (uv project or workspace member)
services/api/                   long-lived backend deployable
libs/                           internal shared code by role, per language
packages/api-ts/                generated clients, when versioned independently
schemas/                        shared contracts: OpenAPI, protobuf (buf.yaml), JSON Schema
infrastructure/<stack>/         shared CDK or Terraform; deployable-specific IaC stays with the deployable
```

- Organize by deployable, never by a top-level `typescript/` and `python/` split.
- Each language keeps its native workspace: bun (or pnpm, not both), uv, a Cargo workspace. Go starts with one module. Use `go.work` only for local development across modules, and check each module in CI with `GOWORK=off`.
- Keep one authoritative lockfile per resolution domain and install it frozen in CI. Give a Lambda function its own uv project and `uv.lock` when its dependencies conflict with the others or must stay minimal.
- Package each Lambda from its own dependency closure, never from the shared dev environment. Build native wheels for the Lambda architecture, and test the packaged artifact, because a workspace does not stop a member importing another member's undeclared dependency.
- Build container images with a per-service context.
- Format and lint with each language's own tools. One shared `prek` or pre-commit config routes hooks by file type.

## Share contracts, not code

- Keep the contract source in `schemas/` (or the owning service's `contracts/`): OpenAPI for HTTP, protobuf with Buf v2 config for RPC, JSON Schema for events and files. One authoritative contract per interface, never the same model hand-kept in three languages. API style choice is in `toolchain-api`.
- Generate a native client per language into its consumer or a versioned package, with pinned generator versions and options. Commit the output. In CI, regenerate and fail on `git status --porcelain -- <generated dirs>` output (`git diff --exit-code` misses new untracked files). Never hand-edit generated files.
- A contract change selects every consumer's checks. Never import across language or package boundaries through relative paths.

## Tasks, CI and releases

- Use the repository's existing version manager and task runner (for example `mise`, `just`, Task) as one thin entrypoint. Graduate to moon or Nx only when a cross-language task graph pays off. Do not rebuild every ecosystem's dependency handling inside another language's tool.
- Select CI jobs by what changed (`dorny/paths-filter`). Inputs include contracts, shared libraries, lockfiles and CI config, not only the changed directory. Branch protection and the always-running gate job are in `ci-github-actions`.
- CODEOWNERS per deployable, plus `schemas/`, `infrastructure/` and CI config. Release each deployable or package on its own with `trunk-dev-release-setup`, and link versions only for components that ship together on purpose.

## Avoid

- Copying models or helpers between languages instead of generating from one contract.
- One CI job that builds and tests every language on every change.
- Generated code without a drift check or with unpinned generators.
- Forcing incompatible Lambda functions into one Python resolution.
