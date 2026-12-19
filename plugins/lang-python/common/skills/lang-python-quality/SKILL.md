---
name: lang-python-quality
description: Use to run Python uv lock --check, ruff, mypy or pyright, and pytest -x checks with the project toolchain.
---

# Python Quality

Run checks from the project root (the directory with `pyproject.toml`), using the
project's configured package manager, linter, formatter, type checker, and test runner
when present. The commands below are fallback defaults for an unconfigured project;
do not add or switch tools solely to match them. For package execution, use `uv run`
with `uv.lock` or `poetry run` with `poetry.lock`.

| Step | Command |
| --- | --- |
| Lockfile | `uv lock --check` when using uv; otherwise use the project's lockfile validation |
| Lint | `uv run --locked ruff check .` (when Ruff is the project's configured linter) |
| Format check | `uv run --locked ruff format --check .` (when Ruff is the project's configured formatter) |
| Type check | `uv run --locked mypy` or `uv run --locked pyright`, whichever the project configures |
| Test | `uv run --locked pytest -x` (when pytest is the project's configured runner) |
| Dependencies | `uv run --locked deptry .` when configured; `uv run --locked lint-imports` when contracts exist |
| Audit | `uv run --locked pip-audit` when installed |
| API breaks | `uv run --locked griffe check PACKAGE -a REF` for a published library |
| Docs | `uv run --locked sphinx-build -W docs docs/_build` when docs exist |
| Fix | The project's configured fix command; Ruff defaults: `uv run ruff check --fix PATHS`, then `uv run ruff format PATHS` |

- After an edit that spans modules or changes a signature, run the type check once
  before handing back.
- `uv run` syncs the environment first and may rewrite `uv.lock`. In checks and CI
  use `uv run --locked …` (error instead of relocking); never commit a lockfile
  change the task did not ask for.
- Type checking is strict for code you write: `[tool.mypy] strict = true` or
  `[tool.pyright] typeCheckingMode = "strict"`. When the project is laxer, keep new
  modules clean under strict and say so, rather than flipping the project setting.
- `pytest -x` stops at the first failure; rerun only the failures with `pytest --lf -x`.
- A pytest run that collects no tests (exit code 5) did not test anything; report
  it, do not call it a pass.
- Fix mode on `.` rewrites files outside the task. Pass the touched paths, review the
  diff, and revert incidental rewrites.
- A missing project file or tool means that step did not run. Report it as not run,
  never as a pass. The tool tables are in `lang-python-libraries`
  ([testing.md](../lang-python-libraries/references/testing.md),
  [quality.md](../lang-python-libraries/references/quality.md)); installing a missing
  tool changes `pyproject.toml` and `uv.lock`, so ask first.

## Workspaces

In a uv workspace (`[tool.uv.workspace]` in the root `pyproject.toml`), one `uv.lock`
at the root covers every member. Run `uv lock --check` once at the root, then narrow
the rest to the member the task touched:

```sh
uv run --locked --exact --package billing python -m pytest -x packages/billing/tests
uv run --locked --exact --package billing python -m mypy packages/billing/src
```

`--package` runs in that member's context, and `--exact` first removes from the shared
`.venv` whatever the member does not declare. Without `--exact`, an import of a
sibling's dependency still passes because an earlier `uv sync --all-packages`
installed it. Two traps:

- With `--package`, only that member's own dependency groups are installed, not the
  root's `dev` group. When pytest or mypy live only in the root group, drop
  `--exact` for that run and say the member's dependencies were not isolated.
- Call tools as `python -m pytest`, not `pytest`: when the environment lacks the
  tool, a bare name silently runs a global binary from `PATH` instead of failing.

Run the whole workspace (`uv sync --locked --all-packages`, then each step from the
root) before handing off a change to shared code.

## CI

Same steps, same order, one step per row, `uv sync --locked --all-packages` first (add
`--all-groups` when checks need groups beyond `dev`). Keep configured deptry and import
contracts in the gate. Dead-code and security policy (`Vulture`, `Ruff` `C901`/`S`,
`complexipy` threshold 15 with its snapshot baseline, `pip-audit`) is in
`project-scaffold`'s `references/python.md` and `references/ci-hooks.md`. Workflow
structure and action pinning are `ci-github-actions`.
