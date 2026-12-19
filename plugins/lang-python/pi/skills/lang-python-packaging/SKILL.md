---
name: lang-python-packaging
description: Use for Python package layout (src layout, __init__ facades, __all__, import-linter, uv workspaces, dependency groups).
---

# Python Packaging

Module design is the `quality-code-design` skill's `python.md` reference. This skill
is the package mechanics.

- Use `src/<pkg>/` layout with a `py.typed` marker: `uv init --package shop` creates it
  with the `uv_build` backend. Tests then import the installed package, so a module
  missing from the build fails in tests.
- `__init__.py` is the facade: re-exports and `__all__`, nothing else. Logic there is
  logic that leaked out of the module owning it. Callers import from the facade, never
  from `shop._pricing`. Eager submodule imports there create import cycles.
- `__all__` is the contract: pyright reports `reportPrivateImportUsage` for any other
  name imported from a `py.typed` package.

## import-linter

```toml
[tool.importlinter]
root_package = "shop"
include_external_packages = true          # needed to forbid third-party imports

[[tool.importlinter.contracts]]
name = "Layers"
type = "layers"
layers = ["shop.api", "shop.services", "shop.domain"]

[[tool.importlinter.contracts]]
name = "Domain has no infrastructure"
type = "forbidden"
source_modules = ["shop.domain"]
forbidden_modules = ["httpx", "sqlalchemy"]
```

Run `uv run lint-imports` in the quality checks and CI.

## uv workspaces

- One `uv.lock` at the root and one shared `.venv`; members must accept a common
  `requires-python`. Members needing conflicting dependency versions are separate
  projects with `path` sources.
- `uv init` inside a workspace adds the new package to `members` itself.
- `uv run --package billing` does not install the root's `dev` group; each member's
  dependency groups are its own. The shared `.venv` hides a member's undeclared
  dependency on a sibling; `lang-python-quality` shows the `--exact` check.
- Dependency groups (`[dependency-groups]`) are for the project's own development;
  extras are for users of the package.
