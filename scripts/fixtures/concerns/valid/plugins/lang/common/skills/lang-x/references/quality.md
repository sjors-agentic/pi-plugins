# Python quality

Checked 2026-01-10.

## Concerns

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `lint` | `ruff` | `ruff --version` · `uv tool install ruff` | every-pr |
| `types` | `mypy` | `mypy --version` · `uv tool install mypy` | every-pr + scheduled |
