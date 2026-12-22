# chezmoi

The `chezmoi-editor` skill: edit chezmoi-managed files at their source, because the next
`chezmoi apply` overwrites a live target from source. Resolve the source path with
`chezmoi source-path <target>`. The plugin refuses no write; it only supplies the skill.

## Install
Install the Pi package from npm:

```sh
pi install npm:@srobroek/pi-chezmoi-editor
```

The plugin ships no extension or hook.

The plugin ships the `chezmoi-editor` skill
(`common/skills/chezmoi-editor/SKILL.md`). The
skill links to `references/conventions.md` for source-file naming prefixes.
