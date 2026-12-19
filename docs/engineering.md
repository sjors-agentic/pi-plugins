# Engineering

## Stack

- bun 1.4.5 and just 1.59.0, pinned in `.mise.toml`. Use bun for installs and scripts, never npm.
- TypeScript 7, checked with `tsc` (`bun run typecheck`); Biome for lint and format (`bun run lint`).
- `@srobroek/harness-kit` (pinned exactly in `package.json`, configured by `harness-kit.json`, `harnesses: ["pi"]`) generates each plugin's pi package, the inventories and the release plumbing. Do not copy its scripts here. The workflow reference in `release.yml` (`sjors-agentic/harness-kit/.github/workflows/release.yml@<sha> # vX.Y.Z`) and the package version are the same version: bump them together, run `bun run build`, commit as `chore(deps): bump @srobroek/harness-kit to X.Y.Z`. The shared security checks require a full commit SHA, so the reference is pinned by SHA with the version in the comment, and `harness-kit check` prints a warning for it.

## Layout

| Path | What |
| --- | --- |
| `plugins/<name>/package.json` | Source. The `agent-plugins` key declares scope, `piEntries` (extension bundles), `piScripts`, `piName` (npm suffix), `companions` and `prerequisites`. |
| `plugins/<name>/common/` | Source: `skills/`, `agents/<id>.pi.md`, `formulas/`, `rules/`. |
| `plugins/<name>/pi-src/` | Source: extension entry points, bundled to `pi/extensions/<name>.js` by `scripts/build.ts`. |
| `plugins/<name>/shared/` | Source: logic that several entries or tests of one plugin use. |
| `plugins/<name>/pi/` | Output: the published package. |
| `lib/` | Shared library, `@srobroek/pi-lib/<module>`, inlined into each bundle. |
| `scripts/` | Bundling, vendoring of the impeccable skill, content checks, release helpers. |

`scripts/build.ts` bundles with `Bun.build`; pi and its host modules (`@earendil-works/*`, `typebox`) stay external. A plugin installs from its own directory only, which is why `lib/` is inlined.

## Checks

`just verify` runs what CI runs: `typecheck`, `lint`, `test`, `build-check` (bundles current), `check` (`harness-kit check`: generated files current), the content checks `steering`, `pitfalls`, `descriptions`, `concerns` and `mcp`, `test-executables`, `release-prepare-check` and `python-tests`.

- A test that does real process or git work sets a measured `setDefaultTimeout`, or uses a cheaper fixture.
- `scripts/test-preload.ts` clears `BEADS_*`, `BD_*` and the host git config for every test.

## CI

`.github/workflows/ci.yml` is a managed caller of the shared workflows in `srobroek/ci-workflows` (pinned by SHA); change parameters there, not job logic. The `plan` job reads `.github/ci-lanes.yml` and routes lanes to the runner pool, best-effort. `lint` runs `just lint-ci` (biome, then `tsc`), `test` runs `bun test`, and `supply-chain`, `security`, `secrets-scan` and `pr-title` are shared blocks. `repo-checks` stays local: harness-kit `check`, bundles, release prepare, content checks and Python tests. `ci-gate / verdict` is the one check a ruleset should require.

## Release

`.github/workflows/release.yml` calls the harness-kit release workflow on every push to `main`. It runs `multi-semantic-release` (`bun run release`): one release per changed plugin.

1. Commit analysis (Conventional Commits, preset `conventionalcommits`). Under `plugins/<name>/`, `feat` cuts a minor, `fix`, `refactor` and `docs` a patch, `!` or `BREAKING CHANGE` a major. `lib/` is ignored (`.multi-releaserc`); a change in `lib/` ships through the plugins that you also change.
2. `harness-kit stamp` writes the version into the plugin and its `pi/package.json`; `scripts/build.ts <plugin>` rebuilds the bundle (some embed the version); the changelog is written.
3. The release commit (`chore(release): <name>--vX.Y.Z [skip ci]`) goes to `main` and the tag `<name>--vX.Y.Z` is pushed.
4. `npm publish ./pi --provenance --access public` publishes `@srobroek/pi-<name>` through npm trusted publishing: the job has `id-token: write`, uses npm 11.5.1 or later and holds no npm token.

The release job runs only when the repository variable `RELEASE_ENABLED` is `true`. Switch it on after the baseline tags exist (`bun run release:seed-tags -- --push`, once, on `main`) and the trusted publishers are set; a release without baseline tags would release every plugin from scratch.

The trusted publisher of each package must name this repository (`sjors-agentic/pi-plugins`) and the workflow file `release.yml`. `bash scripts/npm-trust.sh --dry-run` shows what binds, and `bash scripts/npm-trust.sh` binds every package listed in `plugins/*/pi/package.json` with `npm trust github <package> --file release.yml --repo sjors-agentic/pi-plugins --allow-publish --yes` (an existing binding to another repository needs `--replace`; the registry holds one per package). It needs npm 11.15 or later and your own login with 2FA, skips packages that are not on npm yet, is safe to rerun, and ends with `npm trust list` for each package. A package published for the first time needs a one-off publish first, because npm can only attach a trusted publisher to an existing package.

Republish a tag whose publish failed (a missing trusted publisher, for example): `gh workflow run release.yml -f plugin=<plugin> -f tag=<plugin>--vX.Y.Z`.

### Dry run

`just release-dry-run` runs `multi-semantic-release --dry-run` on the current branch: it prints each release that the commits since the last tag would cut, and tags, writes and publishes nothing. `bun scripts/seed-release-tags.ts` creates the missing `<name>--v<version>` baseline tags locally from each plugin's current version, which the first run needs when the repository has no tags yet (`--push` pushes them).

## Dependencies

Renovate (`renovate.json`) extends the harness-kit preset and adds managers for the exact pins in skills, docs and `.mcp.json`, the pinned repomix and Playwright MCP versions, and the vendored impeccable release. An impeccable bump needs `bun scripts/vendor-impeccable.ts` run in the PR.
