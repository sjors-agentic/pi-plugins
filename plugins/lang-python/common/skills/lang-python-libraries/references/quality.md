# Python quality libraries

Choose lint, type, audit and docs tools by capability; `lang-python-quality` owns the check commands. Test tools are in [testing.md](testing.md); crypto, secrets, SBOM and image scanning are in [defaults.md](defaults.md).
Follow the install policy in `toolchain-languages` `concerns.md`: detect, recommend the install command, and ask before you add a dependency.

Checked 2026-11-16.

## Concerns
Defer to the project's configured linter and formatter. The entries below are defaults for
an unconfigured project; do not add Ruff or switch tools solely to match them.

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `lint` | `ruff check` with the project's rule set, when Ruff is configured | `uv pip show ruff` · `uv add --dev ruff` | every-pr |
| `format` | `ruff format`, when Ruff is configured | `uv pip show ruff` · `uv add --dev ruff` | every-pr |
| `types` | `pyright`, or `mypy` when the project configures it; strict for new code | `uv pip show pyright` · `uv add --dev pyright` | every-pr |
| `sast` | `ruff` `S` rules (flake8-bandit port), configured in `pyproject.toml` | `uv pip show ruff` · `uv add --dev ruff` | every-pr |
| `dep-audit` | `pip-audit` | `uv pip show pip-audit` · `uv add --dev pip-audit` | every-pr + scheduled |
| `dead-code` | `vulture`: 100% confidence gates, 80% is a review lead | `uv pip show vulture` · `uv add --dev vulture` | every-pr |
| `unused-deps` | `deptry` | `uv pip show deptry` · `uv add --dev deptry` | every-pr |
| `complexity` | `complexipy` for cognitive complexity with a snapshot baseline | `uv pip show complexipy` · `uv add --dev complexipy` | every-pr |
| `api-break` | `griffe check` (package `griffecli`) against the last release | `uv pip show griffe` · `uv add --dev griffe` | every-pr + release |
| `docs` | `sphinx-autoapi` with Sphinx, built with `sphinx-build -W` | `uv pip show sphinx` · `uv add --dev sphinx sphinx-autoapi` | every-pr |

## Language-specific

| Topic | Default | Use instead when | Avoid (why) |
| --- | --- | --- | --- |
| Hook runner | `prek` | `pre-commit` for compatible fallback; `lefthook` for an existing setup | Stacking hook frameworks for identical jobs |
| Import contracts | `import-linter` where layers are documented | Ruff `TID` rules for simple bans | Contracts nobody enforces in CI |

## Placement

Where each check runs: (a) pre-commit, (b) pull request, (c) nightly or RC, (d) skill or agent only. The places, analysis classes and overlap map are in `toolchain-languages`' `concerns.md`.

| Concern | (a) pre-commit | (b) pull request | (c) nightly or RC | (d) skill only |
| --- | --- | --- | --- | --- |
| `format` | `ruff format` | `ruff format --check` | - | - |
| `lint` | `ruff check` | `ruff check` with the project rule set; `PERF`, `FURB`, `C4`, `PIE`, `RET` are the hygiene set, `ERA` and `ARG` report only | - | `challenge_scan` Ruff lens |
| `types` | - | `pyright` (or the project's `mypy`) | - | - |
| `sast` | Ruff `S` | Ruff `S` | Semgrep CE or Opengrep, CodeQL | Bandit is superseded by Ruff `S`: do not add it |
| `dep-audit` | - | `pip-audit` | `pip-audit` rescan | - |
| `dead-code` | - | Vulture at 100% confidence over `src`, with a reviewed whitelist; report first, then gate | Vulture at 80% as a review lead, whole repository | - |
| `unused-deps` | - | `deptry` when `pyproject.toml`, `uv.lock` or imports change | - | - |
| `complexity` | - | Ruff `C901`; `complexipy` with a snapshot baseline | Lizard for other languages only | Radon and Xenon are stale: do not add them |
| `duplication` | - | `jscpd`, report only | Whole repository against a baseline | Pylint `R0801` |
| `api-break` | - | `griffe check` against the last release | - | - |
| `docs` | - | `sphinx-build -W` | - | - |

## Rules

- One tool per gate. Every finding or suppression needs an owner, reason and expiry; scan periodically because advisories change.
- Treat dead-code and duplication results as review evidence, not deletion authority; exclude generated and vendor output.
- Keep the project's configured checker; new modules stay clean under strict mode.

## Sources

- [Ruff](https://docs.astral.sh/ruff/), [Ruff security rules](https://docs.astral.sh/ruff/rules/#flake8-bandit-s), [pylint](https://pylint.readthedocs.io/), [Black](https://black.readthedocs.io/)
- [Pyright](https://microsoft.github.io/pyright/), [mypy](https://mypy.readthedocs.io/), [basedpyright](https://docs.basedpyright.com/), [pyrefly](https://pyrefly.org/), [ty](https://docs.astral.sh/ty/)
- [Opengrep](https://github.com/opengrep/opengrep), [Semgrep licensing](https://semgrep.dev/blog/2024/important-updates-to-semgrep-oss), [Bandit](https://bandit.readthedocs.io/)
- [pip-audit](https://github.com/pypa/pip-audit), [uv audit](https://docs.astral.sh/uv/reference/cli/#uv-audit), [OSV](https://github.com/google/osv-scanner)
- [Vulture](https://github.com/jendrikseipp/vulture), [deptry](https://github.com/fpgmaas/deptry), [complexipy](https://github.com/rohaquinlop/complexipy), [Griffe](https://mkdocstrings.github.io/griffe/), [Sphinx](https://www.sphinx-doc.org/), [Zensical](https://zensical.org/), [prek](https://github.com/j178/prek), [Package version registry](https://pypi.org/)
