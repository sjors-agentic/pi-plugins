# pi-plugins

Plugins for the [pi coding agent](https://github.com/earendil-works/pi): skills, agents, formulas and extensions that add tools and gates. Each plugin in `plugins/<name>/` is published to npm as `@srobroek/pi-<name>` (a few use another suffix: `piName` in the plugin's `package.json`). [INVENTORY.md](INVENTORY.md) lists every plugin with its version.

## Install

```sh
pi install npm:@srobroek/pi-lang-typescript
```

Pi records the package in `~/.pi/agent/settings.json` (user) or `.pi/settings.json` (project). A plugin's own README lists the companion packages it needs, for example `pi-subagents` for its agents.

## Develop

`mise install` provides `bun` and `just`. Then:

```sh
just install   # bun install --frozen-lockfile
just build     # bundle the extensions, generate the pi/ packages
just verify    # everything CI runs
```

Install the git hooks once with `prek install --hook-type pre-commit --hook-type commit-msg`.

The sources are `plugins/<name>/{package.json,common,pi-src,shared}` and `lib/`. `plugins/<name>/pi/` is the generated package: edit the source, rebuild, commit both. [AGENTS.md](AGENTS.md) has the conventions and [docs/engineering.md](docs/engineering.md) the toolchain, CI and release flow.

## Release

Commits follow Conventional Commits with the plugin as scope (`feat(beads): ...`). release-please collects the commits that reach `main` into one release PR. Merging that PR releases each changed plugin on its own: a version bump, a changelog entry, a `<name>--vX.Y.Z` tag and an npm publish with provenance through npm trusted publishing (OIDC, no token). [docs/engineering.md](docs/engineering.md#release) has the flow and the dry run.

## License

Apache-2.0. See [LICENSE](LICENSE).
