`bd prime` and `bd COMMAND --help` are the source for `bd` commands. This file states only what they do not cover, and it outranks `bd prime` on batched creation.

# REVIEW ACCEPTANCE
Set acceptance criteria at creation for every bead that will be reviewed: `bd create ... --acceptance "CRITERIA"`, or `acceptance_criteria` in a graph plan. A reviewed bead without criteria cannot be judged complete.

# METADATA
Put facts in bead `metadata`, not in comments or the description: git anchors (`repo`, `branch`, `base_sha`, `worktree`, `pr`, `merge_sha`). Keep rationale in the description. Put the agent or model a bead needs in `metadata` too, if it matters.

# MULTILINE TEXT
Pass multiline text through a file: `bd create|update ... --body-file notes.md` (or `--stdin`) for a description, `bd comments add ID --file notes.md` for a comment. A `\n` inside a quoted argument is stored as a literal backslash-n.

# BATCHED CREATION
Create more than one bead with a single `bd create --graph plan.json`. Never loop plain `bd create` and never fan it out across parallel subagents, although `bd prime` suggests that fan-out. Each call is its own Dolt commit (`bd batch --help` calls this severe write amplification).

# WORK AND DELIVERY
- Name the delivery requirement in the description, apart from the acceptance criteria: PR merge, an accepted result without a PR, deployment or sign-off. List every step when there are several. The coordinator closes only when it is met (see [evidence.md](evidence.md)).
- Before starting a change, find the governing bead and read its acceptance criteria, owner and unresolved prerequisites. Record an investigation's finding on the bead it serves. Search before creating a linked issue.
- When work splits, reopens, finishes or reveals a prerequisite, check the edges (`bd dep list ID`, `bd dep list ID --direction up`) and update the ones whose meaning changed. A finished child does not close its feature or epic.
- Release only your own claim: `bd unclaim ID --if-assignee "<your actor>"`. Never run `bd reclaim --any-replica` without `--id`.

# DEPENDENCY SEMANTICS
Add a `blocks` edge only when the consumer needs an artifact, contract, schema or decision that the producer creates, or when both beads write the same region and cannot be sequenced otherwise. Titles, epic order, review order and a shared topic are not blockers: use `related` or `tracks`. When in doubt, do not block. Use `discovered-from` for a mid-work follow-up.

A dependency on another workstream's implementation is not a blocker when a contract covers it: block the consumer on the contract bead, link it `related` to the implementation, and file a `stub` swap bead. Read [contracts-and-stubs.md](contracts-and-stubs.md) before planning that.

# HIERARCHY
Split an epic that ships as more than one change into features: one `beads-feature` molecule per feature, tasks under its `implement` step (steps and commands are in the formula header). Install the formula with `beads_formulas`. Bond each feature under its epic, never pour and reparent, with `bd mol bond beads-feature <epic> --type parallel --pour --ref <slug> --var title="<feature>"`. Give each feature its own `--ref`: a reused ref merges the second bond into the first without an error. Never link an epic to its own features or steps with `blocks`, nor two features with each other; bd marks every child of a blocked parent blocked. Put cross-feature order on task edges. Route by metadata, never by `assignee`: a preset assignee blocks `bd update --claim` for everyone else. `bd ready --label feature:<step>` lists one step type across features.

# RELEASE SLICES
When `bd config get release.model` prints `rc`, read [release-slices.md](release-slices.md) before creating, moving or closing a bead.

# GRAPH PLAN SCHEMA
Verified shape of `bd create --graph`:

- Top level is `nodes` plus an optional `edges`. A top-level `issues` key is dropped.
- A node's local identifier is `key`, never `id`. Fields: `key`, `type`, `priority`, `title`, `description`, `acceptance_criteria`, `parent_key`, `parent_id`, `labels`, `metadata`. Plain `acceptance` is dropped.
- `parent_id` attaches a node to an existing bead. `parent_key` names another node of the same plan and fails for an existing bead.
- Dependencies go in the top-level `edges`: `{"from_key": "a", "to_key": "b", "type": "blocks"}` between nodes, `from_id`/`to_id` for existing beads. A per-node `deps` array reports success and creates zero edges.
- Unknown fields are dropped with a warning, so a typo costs the field.

```json
{
  "nodes": [
    {"key": "child", "parent_id": "omp-plugins-m8tf", "type": "task", "title": "Child"},
    {"key": "part", "parent_key": "child", "type": "task", "title": "Part"}
  ],
  "edges": [{"from_key": "part", "to_key": "child", "type": "blocks"}]
}
```

Dry-run first and read the counts, for example `would create 3 issue(s) and 1 edge(s) (2 parent-child link(s))`. A missing edge count is the only signal for the dropped-dependency trap. A dry run checks structure only; a live create can still reject a parent-child blocking path.

# BULK MUTATION
`bd batch` changes existing beads in one transaction (grammar: `bd batch --help`). Select IDs with `bd list`, `bd ready` or `bd query` first, and use `--json` with `jq` when text output is ambiguous:

```sh
bd list --status open -q | awk '/stale/ {print "close", $2, "stale filtered"}' | bd batch
```

It cannot set metadata, labels, description or acceptance, add comments or claim (`bd update ID --claim`), and has no `parent=` key (use `dep add FROM TO parent-child`).

# SYNC
On a ledger with a Dolt remote, run `bd dolt pull` before a read that decides assignment and `bd dolt push` after delivery. Retry a failed sync up to three times, then report the failure verbatim and treat the ledger as not synchronised. Never fall back to a manual `dolt` command.
