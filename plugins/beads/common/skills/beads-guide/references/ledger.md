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
Add a `blocks` edge only when the consumer needs the producer's code: code, a contract or schema, or an artifact the producer builds. The merge-required outputs in STACKED DEPENDENTS also keep `blocks`. Titles, epic order, review order, a shared topic, a shared region, and a decision or research finding are not blockers: use `related` or `tracks`, which keep the consumer in `bd ready`. A consumer that implements an open decision names the decision bead in its acceptance; its writer reads that bead first and, while it is open, takes other ready work. A consumer that needs a PR's code before it merges stacks on it (STACKED DEPENDENTS below). When in doubt, do not block. Use `discovered-from` for a mid-work follow-up. On bd 1.4.0 only `blocks` hides a dependent from `bd ready`.

A dependency on another workstream's implementation is not a blocker when a contract covers it: block the consumer on the contract bead, link it `related` to the implementation, and file a `stub` swap bead. When two or more beads need one interface, this is the default: the contract lands first as a small PR and the dependents run in parallel on main. Read [contracts-and-stubs.md](contracts-and-stubs.md) before planning that.

# STACKED DEPENDENTS
A dependent PR may start from its parent's reviewed head before the parent merges. The PR rules and limits are in `references/stacked-prs.md` of `delivery-git-workflow`: one linear chain of at most 3 unmerged PRs, one child per parent, all under one epic or feature bead. A `blocks` edge would keep the child out of `bd ready` until the parent closes at its merge, so record a stack this way. The orchestrator of the epic is the only dispatcher that stacks children on P.

1. Plan the child C with a `blocks` edge on its parent P (`bd dep add C P`), because C needs P's code.
2. When P's PR is pr-ready (approved at the exact head, PR CI green), check the limits on `bd dep list P --direction up --json`, which carries each dependent's `dependency_type`, `labels` and `metadata`:
   - C is P's only dependent that needs P's code. With two or more, none stacks: the shared interface goes through a contract bead ([contracts-and-stubs.md](contracts-and-stubs.md)).
   - No other dependent's `metadata.stacked_on` names P's PR.
   - The chain stays within 3 unmerged PRs. When P carries `stacked`, read its own parent, the bead behind P's `stacked_on`. When that bead also carries `stacked`, C waits until the bottom PR merges.
3. While C is still blocked, record the stack: `bd update C --set-metadata stacked_on=<P's PR URL> --set-metadata stacked_on_sha=<P's approved head SHA>` and `bd label add C stacked`.
4. Swap the edge in one transaction. A pair holds one edge, and a failed batch rolls back: `printf 'dep remove C P\ndep add C P related\n' | bd batch`. The `related` edge is the stack record and keeps C in `bd ready`.
5. When a writer claims C, and again before it merges a changed P into C, it checks that P is still pr-ready: its live head (`gh pr view <P> --json headRefOid`) carries an approval and green PR CI. When P no longer qualifies, restore the `blocks` edge as in step 6 and take other ready work. When a qualifying head differs from `stacked_on_sha`, update `stacked_on_sha`.
6. When P is ejected from the queue or gets `REVISE`, swap back, claimed or not: `printf 'dep remove C P\ndep add C P blocks\n' | bd batch`. The edge keeps a lapsed claim from returning C to `bd ready`. A claimed C's writer stops at its next clean push and comments that SHA and the pause on C. Swap to `related` again, and update `stacked_on_sha`, once P is pr-ready at its current head with the cause of the ejection or `REVISE` fixed.
7. When P merges and closes, run `bd label remove C stacked`. Keep the `related` edge as history.

Keep the `blocks` edge through the merge, with no swap, when C needs a release or tag built from P, a migration or deploy that P applies first, or an artifact published from main.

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
