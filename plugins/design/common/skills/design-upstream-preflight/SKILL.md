---
name: design-upstream-preflight
description: Use before a design skill or agent routes to an upstream skill or CLI, to install and probe only what that route needs.
---

# Design Upstream Preflight

Run this when a design skill or agent is loaded, before its first routed step.
Check only the rows the current route reaches. The `design` package ships the `impeccable`
skill itself (vendored, see its NOTICE); every other row comes from its upstream author.

## Impeccable: plugin-provided

The `impeccable` skill is installed with this plugin: load it by name and
never install it. Its commands run its launcher, `scripts/impeccable` in the directory that
holds its SKILL.md (`scripts/impeccable.cmd` on Windows). The launcher finds the engine on
`PATH` or in the `~/.impeccable` cache.

1. Probe the launcher with downloads off. -> it prints `impeccable-engine <version>`: the
   skill's script steps work, with no download. A cached engine counts, even with no CLI on
   `PATH`.
   - POSIX shell: `IMPECCABLE_ALLOW_DOWNLOAD= "<skill-base-dir>/scripts/impeccable" engine-probe`
   - Windows `cmd`: `set "IMPECCABLE_ALLOW_DOWNLOAD=" && "<skill-base-dir>\scripts\impeccable.cmd" engine-probe`
2. Exit 127: report the missing engine and its install, `mise use -g npm:impeccable`. Until
   it is installed, use the skill's guidance and `reference/` files and skip its script steps.
3. Download the engine only when the user agrees in this session: then run the launcher with
   `IMPECCABLE_ALLOW_DOWNLOAD=1`. -> it fetches the checksummed engine into `~/.impeccable`.
4. For the `design_impeccable_scan` tool, probe `impeccable --version` separately. -> it
   answers: the tool runs that CLI, with no download. No answer: the tool falls back to npx,
   which may download impeccable, so it asks the user first and refuses, naming
   `mise use -g npm:impeccable`, in a session that cannot ask.

## Upstream rows

A `../<id>/SKILL.md` path in the last column is a skill: read that file, relative to this skill's directory.

| Routed name | Upstream repo | Prerequisite probe | Needed when |
|---|---|---|---|
| `ss-lint`, `ss-review`, `ss-tokens`, `ss-score`, `ss-motion` | `bitjaru/styleseed` | `node --version` | `design-system-audit` StyleSeed route, only after the user opts in; `../motion-design/SKILL.md` React `motion.X` authoring |
| `accessibility` | `addyosmani/web-quality-skills` | none | `accessibility-audit` |
| `html-wireframe`, `html-prototype` | `plannotator/effective-html` | `python3 --version` to serve | `../design-prototype/SKILL.md` |
| `frontend-slides` | `zarazhangrui/frontend-slides` | `python-pptx`, only for PPT conversion | `../design-prototype/SKILL.md` deck row |
| `web-asset-generator` | `alonw0/web-asset-generator` | `Pillow` | `../design-prototype/SKILL.md` asset row |
| `superdesign` | `superdesigndev/superdesign-skill` | authenticated account with credits | `../design-prototype/SKILL.md` hosted row, after the user confirms |

## Procedure

1. Check what is installed. -> a row is installed when its routed skill appears in your
   available skills list, or its CLI answers its prerequisite probe.
2. Install each missing row the route needs, from its listed repo: clone the repo once with
   `git clone --depth 1 "https://github.com/OWNER/REPO" "$HOME/.local/share/design-upstream/REPO"`,
   then add the clone's skills directory to the `skills` array of
   `~/.pi/agent/settings.json`. Run `/reload` to list the new skills.
3. Probe each prerequisite. -> the probe exits zero. Python packages: run
   `python3 -c 'import PIL'` or `python3 -c 'import pptx'`; on failure run the upstream
   script through `uv run --no-project --with pillow python SCRIPT` or
   `--with python-pptx`. With no `uv`, STOP and report the missing prerequisite.
4. Load the routed skill. -> a skill in your available skills list loads by name. When
   the harness lists a newly installed skill only from the next session, find
   `skills/NAME/SKILL.md` under the install path and read that file.
5. Report each install, its path, and any prerequisite still missing. -> the user knows
   whether the skill loads natively now or from the next session.

## Rules

MUST Install only the rows in the table, from the listed repo.
NOT Install `impeccable` with `impeccable install` or a clone: the plugin ships it,
  and a second copy shadows the plugin's.
NOT Run the impeccable launcher with `IMPECCABLE_ALLOW_DOWNLOAD=1` before the user agrees.
MUST STOP and report when an install or probe fails. Never substitute your own guidance
  for the routed upstream.
ASK Before installing `superdesign`: it needs an account and
  spends credits.
NOT Install a row the current route does not reach.
NOT Install a Python package globally with `pip`.
