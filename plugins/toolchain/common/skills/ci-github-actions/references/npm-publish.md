# Publishing to npm

Publish from CI through trusted publishing (OIDC). Publish from a laptop only to create a new package.

## A new package

A workflow cannot create a package, so a person publishes its first version by hand: npm supports trusted publishing only for an existing package. Until then the workflow's OIDC publish fails with `E404 Not Found - PUT`. semantic-release tags the version before it publishes and does not retry, because the tag already exists.

1. Log in and check: `npm login --auth-type=web`, then `npm whoami` (it must print your username). A stale `_authToken` in `~/.npmrc` also gives `E404` on `PUT`, since npm reports a missing permission as not found.
2. Publish the tagged version from a clean checkout of the tag: `npm publish <dir> --access public --provenance=false`. Provenance works only inside a supported CI provider; elsewhere npm stops with `EUSAGE Automatic provenance generation not supported for provider: null`.
3. Link the package to its workflow:

   ```sh
   npm trust github <package> --repo <owner>/<repo> --file <workflow>.yml --allow-publish
   npm trust list <package>
   ```

   - Needs npm 11.15+ and 2FA on the account; a granular token that bypasses 2FA does not work.
   - `--file` is the caller workflow, not a reusable workflow it calls.
   - One trust configuration per package: run `npm trust revoke --id <id> <package>` before changing it.
   - For many packages, pass `--yes` and loop with a 2-second sleep between calls.

## Later versions

- The workflow needs `id-token: write` and npm 11.5.1+ in the job. Store no `NPM_TOKEN`: npm uses a stored token before OIDC.
- Keep `publishConfig.provenance: true`. Check with `npm view <package> version` and the provenance badge.

## When it fails

| Error | Cause | Fix |
|---|---|---|
| `E404 Not Found - PUT` in CI | Package does not exist yet, or the trust names another workflow file | Publish by hand once, then check `npm trust list` |
| `E404 Not Found - PUT` on a laptop | No valid login | `npm login --auth-type=web`, then `npm whoami` |
| `EUSAGE ... provider: null` | Provenance outside CI | `--provenance=false` for the manual publish |
| `E403` | Version already exists, or no write access to the scope | Bump the version, or have a scope owner add you |
