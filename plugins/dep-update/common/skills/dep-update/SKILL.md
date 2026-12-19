---
name: dep-update
description: "Use when asked to upgrade dependencies: classifies bumps by semver safety and applies patch/minor ones one at a time."
---

# Dependency Update / Upgrade Advisory

This skill only moves versions a repo already declares. For choosing a project's initial
dependencies, use the toolchain skills. To research what changed without upgrading, use the
`whats-new` skill.

## Workflow

1. Run the `dep_scan` tool (param: optional `path`). It enumerates deps and
   classifies every bump. For Rust and Go, use the endpoints in
   `references/recipes.md`.
2. Run the CVE scanners below.
3. For MINOR-CHECK and MAJOR-ADVISORY, fetch changelog prose in the order given
   in `references/recipes.md` and cite every source by URL or git tag.
4. Present the plan, then run the apply loop.
5. Summarize: N applied, M skipped, K advisory majors, J CVEs needing action.

## Plan format

Five groups in this priority order, sorted by name within each group:

```
CVE-FLAGGED     <name>  <current> → <latest>  [CVE-XXXX-XXXX] <scanner> <advisory-url>
PATCH-SAFE      <name>  <current> → <latest>  [cite]
MINOR-CHECK     <name>  <current> → <latest>  [cite]
MAJOR-ADVISORY  <name>  <current> → <latest>  breaking: <summary>  [cite]
UNRESOLVABLE    <name>  <declaration> → <latest>  reason: <unresolved version or registry failure>
```

Manifest ranges alone do not establish installed versions; resolve the declared
version before classifying it. Classes for `A.B.C` against latest `X.Y.Z`:
`C<Z` PATCH-SAFE · `B<Y` MINOR-CHECK · `A<X` MAJOR-ADVISORY · equal omitted.
Unresolved declarations are `UNRESOLVABLE`, not minor upgrades. Resolve exact versions before planning or applying a bump.
A scan stopped by cancellation or its deadline returns `complete: false` and marks every unqueried dependency `UNCHECKED`: report those as unchecked, never as current.

## Apply loop

Present each PATCH-SAFE and MINOR-CHECK dep alone, in plan order, showing the
changelog cite for MINOR:

```
name: old → new (PATCH|MINOR)  [cite]
```

Then run the `dep_apply` tool (`ecosystem`, `name`, `version`, optional `path`).
The user's permission rules decide whether it runs, asks (one prompt naming that
exact bump, `<name>@<version>`) or is denied; do not ask a separate chat `[Y/n]` first. A rejection
with feedback, or a permission rule that denies `dep_apply`, comes back as a tool
error: record the bump as skipped and follow the feedback. A plain rejection ends
the step: stop the loop and wait for the user.

- Issue one `dep_apply` call per bump: no batching, no yes-to-all.
- Never approve a permission prompt on the user's behalf. Loading this skill is a workflow handoff, not approval for a bump.
- After cancellation, a deadline, an output limit or a package-manager failure, inspect manifests and lockfiles; partial changes can remain.
- Keep majors, Rust and Go out of the loop: name them, cite them, stop.
- Apply every bump with `dep_apply`; never write a lockfile or manifest by hand.
- Report coverage as observed: ecosystems detected, lockfiles read, scanners that ran and scanners that were absent. An unrun scanner never reads as clean.

## CVE scanners

| Ecosystem | Scanner | Ephemeral runner |
|-----------|---------|------------------|
| python | `pip-audit`; optional `uv audit` | `uvx pip-audit` (pin the version for repeatable CI). `uv audit` exists as a preview option: validate the pinned uv version's preview policy before making it a gate. |
| node | `bun audit` / `pnpm audit` / `npm audit` / `yarn npm audit` | Use the project package manager's audit command; do not install a persistent scanner. |
| rust | `cargo-audit` or configured `cargo deny check` | None: `cargo install`/`cargo binstall` are persistent installs. Use the project-pinned tool; deny also checks licences/source policy, so avoid redundant mandatory scans. |
| go | `govulncheck` | Project-pinned `go tool govulncheck ./...`, or the pinned binary; never resolve `@latest` inside a scan. |
| any | OSV-Scanner v2 (supplemental) | Project-pinned `osv-scanner scan source -r .`; or `go tool osv-scanner scan source -r .` when its v2 module is already pinned in `go.mod` (not published to npm). |

Guard each with `command -v`; missing → report "scanner not available: `<name>`" plus the runner.
For Go `tool` directives, check the project pin and `go tool` availability instead of
requiring a standalone binary. Pin scanner versions during setup, not this scan.
A missing scanner is a reported coverage gap, not a task: provisioning one
permanently is separate work on the user's ask. The plugin appends an advisory to
the result of a shell call that installed a scanner persistently; it does not stop
the install.

## Tools

| Tool | Purpose |
|------|---------|
| `dep_scan` | Enumerate deps, query PyPI/npm, classify bumps. Transitive lockfile entries are counted (`transitive (not queried): N`), not listed or queried; for their names, read the lockfile or run the package manager's tree command. |
| `dep_apply` | Apply one bump via the package manager under the user's permission rules, then verify the manifest. |

`references/recipes.md` holds what the tools do not: the Go proxy and crates.io
endpoints, the advisory-only apply commands, and the changelog fetch order.

## Out of scope

The detector reads root `package.json` (+ `package-lock.json` for resolved versions), `Cargo.toml`, `go.mod`, `Gemfile`, and `composer.json`.
Python declarations come from `pyproject.toml` (PEP 621, dependency groups, Poetry tables), else `requirements.txt`; `uv.lock`/`poetry.lock` only supply resolved versions, and undeclared lock entries are transitive (never bumped). Local path/editable sources are skipped.
Python apply: `poetry add` when `poetry.lock` or `[tool.poetry]` exists; else `uv add` (`--frozen` when there is no `uv.lock`); a requirements-only project gets a manual instruction, never an install.
`Cargo.lock`, `go.sum`, `Pipfile.lock`, Ruby/PHP lockfiles, other Node lockfiles, and workspace child manifests are not scanned.
Report these coverage gaps; do not describe declaration ranges as installed versions. It does not cover:

- Docker image tag lookup (`FROM` lines, Hub/GHCR tags)
- GitHub Actions pinning (`uses:` version pins in workflow YAML)

Those are not dependency-upgrade work under this skill's contract. Do not
implement them here and do not invent a scanner for them.
