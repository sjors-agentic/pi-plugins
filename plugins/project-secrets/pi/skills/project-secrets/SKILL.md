---
name: project-secrets
description: "Use for secrets, credentials, API keys, fnox, 1Password, .env, vault or rotate: store, use, inspect and rotate project secrets."
---

# Project secrets

Use this skill when the project uses or chooses fnox. If the project already uses another secret manager, follow its existing workflow instead of introducing fnox or 1Password. Committed `fnox.toml` keeps references, not values; configured providers supply values to commands through `fnox exec`. Do the smallest setup that fits. The agent stores values it generates or a tool provides and asks the user only for values the user has (`references/store.md`).

## Never

- Put a value in the transcript. These commands print values, so never run them: `fnox get`, `fnox export`, `fnox env`, `fnox list --values`, `op read`, `cat .env`, `echo $KEY`.
- Run `op` directly, except the forms in `references/store.md` and an approved `op vault create`. Never run `--reveal`, `op item get`, `op read`, `op inject` or `op run`. With fnox, use `fnox exec` and `fnox provider discover`.
- Write a value literally in a command or a file, or let it reach tool output.
- Commit values, `.env`, `fnox.local.toml`, age identities or tokens.
- Ask the user to paste a value into chat, or pass a value as an argument.

## Fewer approvals

Each new 1Password session asks the user again. With a 1Password-backed fnox provider, keep it to one approval per session: consume only with `fnox exec` (each direct `op` call opens a new session), run from the project root (a different directory, `-c` or profile is a separate cache entry), group commands that need the same secrets in one `fnox exec`, and do not change fnox config files mid-session (it clears the cache). If an approval fails or times out, stop and report the secret name. Never retry in a loop.

## Find your task

| Task | Read |
| --- | --- |
| Run a command with secrets | `references/use.md` |
| List the declared secrets, or diagnose a failure | `references/inspect.md` |
| Store or add a credential; find a 1Password item | `references/store.md` |
| Choose where a secret lives, or configure a project or shared vault | `references/vaults.md` |
| Rotate, revoke or remove a secret | `references/rotate.md` |
| Environments, staging or production | `references/profiles.md` |
| `fnox.toml` layout, offline cache | `references/fnox-config.md` |
| GitHub Actions | `references/ci-github.md` |
| Agent-side MCP | `references/mcp.md` |

Read the reference for your task only.
