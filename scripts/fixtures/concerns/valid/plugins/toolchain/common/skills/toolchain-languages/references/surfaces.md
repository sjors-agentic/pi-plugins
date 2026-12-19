# Surfaces

Checked 2026-01-10.

## web

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `e2e` | `playwright` | `playwright --version` · `npm i -D @playwright/test` | every-pr + scheduled |
| `visual` | Built-in: playwright screenshots | Built-in | diff-pr |

## api

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `e2e` | `hurl` | `hurl --version` · `brew install hurl` | every-pr + scheduled |
