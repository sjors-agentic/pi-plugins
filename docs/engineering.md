# Engineering

## Stack

- bun 1.4.5 and task 3.55.0, pinned in `.mise.toml`. Use bun for installs and scripts, never npm.
- TypeScript 7, checked with `tsc` (`bun run typecheck`); Biome for lint and format (`bun run lint`).
- `@srobroek/harness-kit` (pinned exactly in `package.json`, configured by `harness-kit.json`, `harnesses: ["pi"]`) generates each plugin's pi package, the inventories and the release plumbing. Do not copy its scripts here. Bump it with `bun run build`, and commit as `chore(deps): bump @srobroek/harness-kit to X.Y.Z`.

## Layout

| Path | What |
| --- | --- |
| `plugins/<name>/package.json` | Source. The `agent-plugins` key declares scope, `piEntries` (extension bundles), `piScripts`, `piName` (npm suffix), `companions` and `prerequisites`. |
| `plugins/<name>/common/` | Source: `skills/`, `agents/<id>.pi.md`, `formulas/`, `rules/`. |
| `plugins/<name>/pi-src/` | Source: extension entry points, bundled to `pi/extensions/<name>.js` by `scripts/build.ts`. |
| `plugins/<name>/shared/` | Source: logic that several entries or tests of one plugin use. |
| `plugins/<name>/pi/` | Output: the published package. |
| `lib/` | Shared library, `@srobroek/pi-lib/<module>`, inlined into each bundle. |
| `scripts/` | Bundling, vendoring of the impeccable skill, content checks, npm trust setup. |

`scripts/build.ts` bundles with `Bun.build`; pi and its host modules (`@earendil-works/*`, `typebox`) stay external. A plugin installs from its own directory only, which is why `lib/` is inlined.

## Checks

`task verify` runs what the PR lane of CI runs (`task verify-heavy` swaps `test` for the nightly lane): `typecheck`, `lint`, `test`, `build-check` (bundles current), `check` (`harness-kit check`: generated files current), the content checks `steering`, `pitfalls`, `descriptions`, `concerns` and `mcp`, `test-executables` and `python-tests`.

- A test that does real process or git work sets a measured `setDefaultTimeout`, or uses a cheaper fixture.
- Test lanes (`lib/src/test-lane.ts`): `bun test` is the PR lane. `bun run test:nightly` (`task test-nightly`) adds the tests that cost minutes or need the real `pi` (`nightlyDescribe`). The heavy tier runs the nightly lane once, in place of `test` (`task verify-heavy`). A test that needs a program calls `requireTool` or `requireBd`, which fail in the lane that selected the test when the program is missing; never `skipIf`. `bd` comes from `.mise.toml`.
- `scripts/test-preload.ts` clears `BEADS_*`, `BD_*` and the host git config for every test.

## CI

`.github/workflows/ci.yml` is a managed caller of the shared workflows in `sjors-agentic/ci-workflows` (pinned by SHA); change parameters there, not job logic. The `plan` job reads `.github/ci-lanes.yml` and routes lanes to the runner pool, best-effort. `lint` is the shared lint block (prek on the change, then `task lint-job`: a frozen install, biome and `tsc`, then harness-kit `check`, bundles, content checks and Python tests; `task lint-job` runs them locally), `test` runs `bun test` in two shards (see below), `static-checks` is the shared secrets-scan, supply-chain and security job, and `pr-title` is a shared block. `ci-gate / verdict` is the one check a ruleset should require.

`test` is a local job, not the shared test block: the shared block (the `ci-workflows` version pinned in `ci.yml`) hashes test files into shards and has no bun `--shard` or `--timings`. Its `affected: auto` selects Bun tests with `--changed=<base>` on an unsharded pull request run, and runs everything on a sharded Bun run (`ci-workflows@v3.1.0`, `actions/test/README.md`), so a sharded job like this one selects its own tests, as follows. Two shards run `bun test --shard=k/2 --timings=.github/test-timings.json`; `task test-timings` rewrites the timings file after the suite changes a lot. A pull request whose diff is only modified `plugins/<p>/{pi-src,shared}` JavaScript or TypeScript files runs `bun test --changed=<base>` (Bun follows imports from the changed files to their tests) plus the tests that read plugin files without importing them (`scripts/`, `tests/config.test.ts`, `tests/renovate.test.ts`). `docs/` and root Markdown run only those readers. Any other change, and any added or deleted file, runs everything (`scripts/select-tests.ts` decides). The merge queue, pushes to `main` and manual runs run everything; the merge queue also selects the full test lane (`TEST_LANE=nightly`: real `bd` and `pi`).

## Release

`.github/workflows/release.yml` runs release-please on every push to `main`. Nothing pushes to `main` except merged PRs: a release goes through a release PR.

1. **Release PR.** release-please reads the Conventional Commits since each plugin's last tag and opens one PR, `chore: release main`, for every plugin with a release. Under `plugins/<name>/`, `feat` cuts a minor, `fix`, `refactor` and `docs` a patch, `!` or `BREAKING CHANGE` a major; `chore`, `ci`, `test`, `build` and `style` cut nothing. The PR bumps `plugins/<name>/package.json` and `.release-please-manifest.json` and writes each `CHANGELOG.md`. `lib/` is not a package: a change there ships through the plugins that you also change.
2. **Regenerate.** Two jobs keep the derived files current on the release branch. `build` runs `task build` with a read-only token and hands the result over as a patch. `push` applies the patch to a fresh checkout of the same commit and pushes it as the release App. The derived files are `pi/package.json`, `pi/CHANGELOG.md`, `INVENTORY.md`, `inventory.json` and the bundles that embed the version. The build runs repository code and never holds the App token. The push refuses any path outside the generated set (`INVENTORY.md`, `inventory.json`, `plugins/<name>/INVENTORY.md`, `plugins/<name>/pi/`) and fails when the release branch moved since the build. The App's push starts CI on the PR, so `task check` and `task build-check` see current files. `always-update` makes release-please rewrite the branch on every push to `main`, and both jobs run again.
3. **Gate.** The heavy tier (`task verify-heavy`) runs on the release PR (`ci.yml`, the `heavy` lane). `release/rc-gate` (`.github/workflows/rc-gate.yml`) turns green only when it passed on the PR head. Roll out in two steps: require `ci-gate / verdict` first, then add `release/rc-gate` to the required checks of the `main` ruleset after the first release PR shows both `release/rc-gate` and `heavy / heavy-gate` green on the same head.
4. **Merge.** Squash-merge the release PR. release-please tags each released plugin `<name>--vX.Y.Z` and creates its GitHub release. `release.yml` then runs the heavy tier once more on the merge commit. It calls `.github/workflows/publish-pi.yml` for each released plugin, which refuses a tag that does not point at that commit. Its publish step is the shared `sjors-agentic/ci-workflows/actions/publish-npm` action. It checks the tag against `.github/release-families.yml` and the package version against the tag, then runs `npm publish --provenance --access public --tag latest`. That publishes `@srobroek/pi-<name>` through npm trusted publishing (the job has `id-token: write`, npm 11.5.1 or later, no npm token). It passes `protect-latest: true`, so the action refuses to publish a version that would move the registry's `latest` backward, which an explicit `--tag latest` would otherwise allow. A package's first publish is not done by this workflow: npm attaches a trusted publisher only to an existing package, so publish it once by hand first. `publish-dry-run.yml` runs the same action with `dry-run` on pull requests that touch the release path.

The release App (`RELEASE_APP_CLIENT_ID`, `RELEASE_APP_BOT_LOGIN` and `RELEASE_APP_PRIVATE_KEY`, set on the organization) opens the PR and pushes to its branch. A PR opened with `GITHUB_TOKEN` would run no CI, and this repository does not let Actions create PRs. The App needs `contents`, `pull requests`, `issues`, `checks` and `statuses` write access.

The release job runs only when the repository variable `RELEASE_ENABLED` is `true`.

### Tags and config

- `release-please-config.json` lists every plugin as a package (`plugins/<name>`, release type `node`), `.release-please-manifest.json` holds the released versions, and `.github/release-families.yml` tells rc-gate the tag family of each plugin. `tests/config.test.ts` checks that all three list every plugin, that the manifest matches each `package.json`, and that the tag format holds. A new plugin needs an entry in each file.
- The tag format is `<name>--vX.Y.Z`, unchanged from the semantic-release flow, so the first release PR continues the existing versions. release-please parses a tag as `<component><one separator character>v<version>`, so the config sets the component to `<name>-` and the separator to `-`. The cost is a trailing hyphen in the PR body, the changelog link text and the GitHub release name (`<name>-: v1.2.3`); the tags and the npm packages are unaffected.
- `npx release-please release-pr --dry-run --repo-url=sjors-agentic/pi-plugins --target-branch=<branch> --token=$(gh auth token)` previews the release PR a branch would cause. It writes nothing.

### Republish

The trusted publisher of each package must name this repository (`sjors-agentic/pi-plugins`) and the workflow file `release.yml`: the publish job is called from that file. `bash scripts/npm-trust.sh --dry-run` shows what binds, and `bash scripts/npm-trust.sh` binds every package listed in `plugins/*/pi/package.json` with `npm trust github <package> --file release.yml --repo sjors-agentic/pi-plugins --allow-publish --yes` (an existing binding to another repository needs `--replace`; the registry holds one per package). It needs npm 11.15 or later and your own login with 2FA, skips packages that are not on npm yet, is safe to rerun, and ends with `npm trust list` for each package. A package published for the first time needs a one-off publish first, because npm can only attach a trusted publisher to an existing package.

Republish a tag whose publish failed (a missing trusted publisher, a failed heavy run after the tag, or a tag the publish refused): `gh workflow run release.yml -f plugin=<plugin> -f tag=<plugin>--vX.Y.Z`. The heavy tier runs on that tag first, so a tag that fails it publishes nothing. The publish action reads `.github/release-families.yml` from the tagged checkout, so a tag that predates that file fails closed instead of publishing; that is the recovery cutoff for historical tags.

## Dependencies

Renovate (`renovate.json`) extends the harness-kit preset and adds managers for the exact pins in skills, docs and `.mcp.json`, the pinned repomix and Playwright MCP versions, and the vendored impeccable release. An impeccable bump needs `bun scripts/vendor-impeccable.ts` run in the PR.
