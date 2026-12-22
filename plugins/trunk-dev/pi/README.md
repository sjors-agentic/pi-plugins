# trunk-dev

Trunk-based delivery for pi. The plugin refuses no command. It adds skip-CI and merge-request advisories, then creates a feature-flag cleanup bead after flagged merges.
Its skills cover the release workflow (semantic-release as one option, alongside release-please where supported), feature flags, and trunk-based delivery.

The `trunk-dev-workflow` and `trunk-dev-feature-flags` skills carry the workflow rules; the skip-CI text
check is code (below). The pi extension and its tests share the parser and decision functions in `shared/`.
The parser reads only statically visible shell commands. It does not evaluate shell text, so wrappers, expansions, and aliases may be outside its view.

## Install
Install the Pi package from npm:

```sh
pi install npm:@srobroek/pi-trunk-dev-policy
```

Needs `git`. The flag-cleanup bead also needs `gh` or `glab`, `bd`, `bun`, and
`@srobroek/pi-beads-enforcer` installed beside this one.

## Commit and push guidance

The plugin no longer checks `git commit` subjects or pushes to `main`/`master`. The
`trunk-dev-workflow` skill carries the rule as guidance: use Conventional Commit
subjects, and land changes through an MR/PR. Protected branches, required pipelines and
forge title checks enforce the policy.

## Advisories

The extension appends notes to a completed `bash` result that is not an error. They never block.

| Advisory | Fires on |
| --- | --- |
| Skip-CI | A `git commit` whose words or here-document contain `[skip ci]`, `[ci skip]`, `[no ci]`, `[skip actions]` or `[actions skip]` (GitHub Actions; GitLab reads only the first two); a `gh pr merge` `--subject`/`--body` with a GitHub marker (it becomes the merge commit message); a `glab mr` `--title` with `[skip ci]` or `[ci skip]`. A PR title or body and an MR description are not read. The forges skip the pipeline even for a marker quoted as prose. |
| Title | `glab mr create`/`gh pr create` with a literal title that is not a Conventional Commit. |
| Flag line | A `feat` or breaking create without a `Flag:` line, or with `Flag: none` and no reason. `Flag: none -- <reason>` is valid. A body from a file, stdin or an expansion gets a reminder to review it. |
| Squash | `glab mr merge`/`gh pr merge` without `--squash`/`-s` in a release repository. |
| Branch age | A branch push whose merge base with the default branch is more than two days old. |

## Flag-cleanup bead

When a flagged `feat` request merges, trunk-dev creates one chore,
`chore: remove feature flag <name>`, due on the recorded removal date, with
`metadata.trunk_dev_flag`, the PR URL, and a `discovered-from` link to the landed bead.
The `Flag:` line must be `Flag: <name> (default off; owner <alias>; remove by YYYY-MM-DD)`.

A merge is observed as a `gh pr merge <n>`/`glab mr merge <n>` `bash` call that exited 0. The request is then read back with `gh pr view`/`glab mr view`,
and only one the forge reports as merged counts, so an `--auto` merge creates nothing. An
open cleanup bead for the flag (by metadata or a `remove … flag` title) suppresses a
duplicate.

The write follows the beads package's conventions: `bd --actor <actor> create …` runs
under its `bd-embedded-write-runner`, which holds the embedded store's
single-writer lock for the life of `bd`, with `BEADS_DIR` pinned and
`BEADS_DOLT_SHARED_SERVER` cleared. The actor is `BEADS_ACTOR`, else `BD_ACTOR`, else
`pi/trunk-dev`. The hook waits 30 s and never kills the writer. When the runner
cannot be found or refuses, the result carries the exact `bd create` command to run
through the shell tool, where the beads actor prefix applies (the command names none). Every other failure is silent.

## Skills


A user skill of the same name wins:

| Name | When |
| --- | --- |
| `trunk-dev-workflow` | Branching, opening, merging or landing an MR/PR: small batches, short-lived branches, required CI, squash release units, exact-SHA previews, forge enforcement, skip-CI markers. |
| `trunk-dev-feature-flags` | Adding a `feat`, writing the `Flag:` line, rolling out or removing a flag. Code and storage details live in `quality-code-design`'s `feature-flags.md`; AWS specifics live in `aws-guidance`. |
| `trunk-dev-release-setup` | Setting up release automation with semantic-release as one option, release-please where supported, or another project-chosen tool; the daily stale-branch CI job for Beads repositories (templates in `templates/`). |

## Extension

One extension, `pi/extensions/trunk-dev.js` (source `pi-src/trunk-dev.ts`), carries every feature.

| Feature | pi hook | Behavior |
| --- | --- | --- |
| Advisories | `tool_result` on `bash` | Appends skip-CI, then the title, flag-line, squash and branch-age advice, as one text block on a result that is not an error. The structured result is kept. |
| Flag-cleanup bead | `tool_result` on `bash` | Follows a `gh pr merge <n>`/`glab mr merge <n>` that exited 0, as described under Flag-cleanup bead. |

The extension registers no `tool_call` handler, so it never refuses a commit, push or merge.
It has no session reminders, no `delivery_land` merge source and no `disable` option.

pi passes no options to an extension. This one reads only `gitWrappers`, from the `trunk-dev` key of pi's user settings, `~/.pi/agent/settings.json` (or `settings.json` under `PI_CODING_AGENT_DIR`), for example `{ "trunk-dev": { "gitWrappers": ["git", "<wrapper>"] } }`. The extension ignores a project's `.pi/settings.json`, so a repository cannot change which commands the advisories treat as git. Without the key, the advisories treat only `git` as git. A `trunk-dev` value that is not an object leaves only `git` and warns at session start. So does a `settings.json` that is unreadable or not valid JSON.

pi-subagents' foreground children do not load the parent's extensions ([required host extensions](https://github.com/nicobailon/pi-subagents/blob/main/docs/agents.md#required-host-extensions)). List this extension for every child in `~/.pi/agent/settings.json`:

```json
{
  "subagents": {
    "defaultSubagentOnlyExtensions": ["npm:@srobroek/pi-trunk-dev-policy"]
  }
}
```

An agent that sets its own `subagentOnlyExtensions` replaces this default, so it must list the package too.

## Options

```json
{ "trunk-dev": { "gitWrappers": ["git"] } }
```

`gitWrappers` lists the commands the advisories treat as git: git itself and any wrapper that
takes git's own arguments. The default is `["git"]`, a list replaces it, and each entry matches
the command word's basename. `git` in the advisories (and in [Commit and push guidance](#commit-and-push-guidance))
means a command on this list.
