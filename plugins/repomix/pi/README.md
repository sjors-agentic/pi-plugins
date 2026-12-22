# repomix

Packs a local directory, or a remote repository at a ref, into one file with
[repomix](https://github.com/yamadashy/repomix), for questions that need many files at
once: an external repo's layout and APIs, a whole module for review, a diff between two
versions, or a doc set. The pack goes to a file and only its path and metrics come back,
so it never lands in the context.

## Install
Install the Pi package from npm:

```sh
pi install npm:@srobroek/pi-repomix
```

Install repomix globally with the installer you prefer, for example `mise use -g
npm:repomix@1.19.0`, `npm i -g repomix`, `brew install repomix`, or `pipx install
repomix`. Without it on PATH, the tool runs `npx --yes repomix@1.19.0`, because npx
downloads code. Set `confirmPack` (below) to confirm each pack first.

## Tool

`repomix_pack` takes `directory` (default: the session directory) or `remote`
(`owner/repo` or an https URL) with an optional `ref`, plus `include` and `ignore` globs,
`compress`, `style` (`xml`, `markdown` or `plain`), `lineNumbers` and `timeoutSeconds`
(default 300). It writes `repomix-<target>-<id>.<ext>` to `$TMPDIR/srobroek/repomix/` and
returns the path, the file, token and character totals, the ten largest files, and the
files the secret scan left out. Packs older than a day are removed on the next run.

Every run:

- passes `--config` an empty JSON file, so neither the target's `repomix.config.*` (a JS
  or TS config is code) nor your global repomix config is loaded. A target's
  `.repomixignore` and `.gitignore` still apply.
- runs in an empty directory under the temp dir.
- never passes `--no-security-check` or `--remote-trust-config`.
- passes `--no-file-summary` and `--no-git-sort-by-changes`, so two packs of one repo at
  different refs diff cleanly.

`repomix_pack` packs without asking. Set `"repomix": {"confirmPack": true}` in `~/.pi/agent/settings.json` to
confirm every pack, which a session without a UI then refuses.

## Skill

`repomix` lists when packing beats grep and read, the recipes for each case, how to read
a pack in slices, and when `compress` loses information. It also carries a CLI recipe.

## Optional: the repomix MCP server

The plugin does not configure the repomix MCP server. In pi's `.pi/mcp.json` or the user MCP configuration, `repomix --mcp` exposes its tools. `--sandbox` confines file access to the working directory but disables remote packing.
