# fnox.toml for a project

## Files

| File | Commit? | Holds |
| --- | --- | --- |
| `fnox.toml` | yes | providers, secret references, targets, leases |
| `fnox.<profile>.toml` | yes | one environment (loaded only for that profile, `-P`/`FNOX_PROFILE`) |
| `fnox.local.toml` | no | the encrypted sync cache and personal overrides |

Load order: global config, `fnox.toml`, profile files, `fnox.local.toml`; closer directories load last. `fnox config-files` lists the loaded files, `fnox list --sources` shows which file defines each secret.

## Committed `fnox.toml`

```toml
# Provider names are distinct. Never `op` or `host` (the global config owns them).
[providers.proj]               # per-project vault
type = "1password"
vault = "proj-myapp"           # omit the provider if the project uses only `shared`
# account = "my.1password.com" # only when several 1Password accounts are signed in

[providers.shared]             # cross-project vault
type = "1password"
vault = "dev-shared"

[secrets]
# `value` is "<item>" (field password), "<item>/<field>", or a full op://vault/item/field,
# which ignores the provider's vault. API Credential items keep the value in `credential`.
STRIPE_KEY   = { provider = "proj",   value = "myapp stripe/credential", env = "exec", if_missing = "error" }
SENTRY_TOKEN = { provider = "shared", value = "sentry/credential",       env = "exec", if_missing = "warn" }
LOG_LEVEL    = { default = "info", env = true }   # not secret: fine in the shell
```

Reference only items that exist: anyone who runs `fnox activate` retries a secret that resolves to nothing at every prompt.

`env` is `true` (shell and `fnox exec`), `"exec"` (only `fnox exec`) or `false` (neither; leases and other secrets can still use it). `if_missing` is `error`, `warn` or `ignore`. Top-level `env` and `if_missing` take the closest file's value, so set them on each secret.

The 1Password provider cannot write, so `fnox set` only records a reference (see `references/store.md`).

## Local sync cache (opt-in, offline only)

Add one only for reads that must work offline or survive a restart without 1Password; the global daemon already caches resolved values. Declare an age provider in `fnox.local.toml`, encrypted to a key the user creates:

```toml
# fnox.local.toml (gitignored)
[providers.local-age]
type = "age"
recipients = ["age1..."]          # age-keygen -y <key file>
key_file = "~/.config/fnox/age.txt"
```

```sh
age-keygen -o ~/.config/fnox/age.txt           # once per machine, by the user (mode 600)
fnox sync -p local-age --local-file            # writes the cache
fnox sync -p local-age --local-file --force    # refresh after a vault change
```

Run it from the project directory without `-c`. CI skips the cache. Sync only items that exist.

## Values stored in git (no vault)

When CI or collaborators need committed ciphertext, declare a project age provider named `proj-age` with the CI key and the user's public key as recipients. The agent stores generated or tool-issued values with `fnox set NAME --provider proj-age` (`references/store.md`); the user types user-only values at a hidden prompt. Ciphertext in `fnox.toml` is safe to commit.
