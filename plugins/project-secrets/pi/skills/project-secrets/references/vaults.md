# Where a secret lives

Applies when the project uses fnox. If it uses another secret manager, follow that manager's vault and access policy.

| Situation | Where it lives |
| --- | --- |
| Machine-wide value already configured by the user | Nothing in the project |
| One user, one machine, one project | A private vault or provider configured by the user |
| CI or collaborators need a shared credential | A user-configured shared vault or provider |
| A project has its own service account or distinct access | A user-configured project vault or provider |
| Local-only generated value | OS keychain (`references/store.md`) |

A machine-wide key is not a project secret; it belongs in the user's global configuration. Ask which provider and vault the user has configured; do not invent names. CI secrets must sit in a vault the project's service account can access: confirm that before placing them.

## Create a project vault

1. Ask the user; never create a vault unasked.
2. After approval, create it with the provider's documented process (1Password: `op vault create`).
3. Declare it in the project `fnox.toml` with names the user supplied. A project provider must not reuse a global name such as `op` or `host`:

```toml
[providers.project]
type = "1password"
vault = "<user-configured-vault>"
```

4. The user creates any service account and confirms which vaults it can access.
