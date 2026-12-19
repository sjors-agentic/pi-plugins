# Secrets in GitHub Actions

Ask which approach the user wants.

## A. One service account, fnox reads at run time (preferred)

Only the token lives in GitHub; secrets stay in 1Password and rotate there.

1. The project secrets must be in a non-Private vault (`proj-<name>` or `dev-shared`). Service accounts cannot reach Private, Personal, Employee or the default Shared vault, cannot change their vaults after creation, and are rate limited.
2. The user creates a read-only service account (`op service-account create "<project> ci" --vault proj-<name>:read_items --expires-in 90d`; add `dev-shared` only if CI needs shared keys). The token prints once, so it is theirs to handle.
3. The user stores it as repository secret `OP_SERVICE_ACCOUNT_TOKEN` (`gh secret set OP_SERVICE_ACCOUNT_TOKEN`, pasted at the prompt) and keeps a copy in 1Password.
4. Workflow (pin actions to SHAs, see `ci-github-actions`; verify the 1Password action's name and inputs on its README):

   ```yaml
   - uses: jdx/mise-action@<sha>                # installs fnox pinned in mise.toml
   - uses: 1Password/install-cli-action@<sha>   # `op`, which fnox's 1password provider runs
   - run: fnox --non-interactive exec --if-missing error -- bun test
     env:
       OP_SERVICE_ACCOUNT_TOKEN: ${{ secrets.OP_SERVICE_ACCOUNT_TOKEN }}
   ```

   Run `fnox check --all` early and `fnox ci-redact` before steps that might print values. CI does not use the local sync cache.
5. Forks get no secrets on `pull_request`; set `FNOX_IF_MISSING: ignore` only in a fork-safe job. Never run fork code in `pull_request_target` with this token.

## B. Plain GitHub secrets

When a deploy action needs `${{ secrets.X }}` or the repo must not hold a 1Password token, `fnox push` can write GitHub secrets (declare `[targets.<name>]` with `type = "github-actions"`, optionally `environment`, and `push = ["<name>"]` on the secret). It is experimental in fnox and changes a remote repository: ask first and show `fnox push --dry-run`. Use environments with required reviewers for production values.
