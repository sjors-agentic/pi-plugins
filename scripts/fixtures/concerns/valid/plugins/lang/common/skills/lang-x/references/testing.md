# Python testing

Checked 2026-01-10.

## Concerns

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `unit` | `pytest` | `pytest --version` · `uv tool install pytest` | every-pr + diff-pr |

## Language-specific

| Topic | Note |
|---|---|
| Fixtures | Put them in conftest. |
