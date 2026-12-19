# SpecKit workflow (srobroek.speckit-beads)

This repository uses SpecKit (`.specify/`, `specs/`). The upstream `speckit-*` commands still talk about `tasks.md`; this layer redirects them. State lives in beads, never in `tasks.md`. The poured molecule is the phase DAG and the only statement of step order. Load the `speckit-ledger` skill for the task graph, epic and story-feature rules. For a read-only inspection of SpecKit files, apply nothing below.

TASKS
MUST Keep the spec's tasks as beads under the molecule's `implement` step, never in `specs/*/tasks.md` and never directly under the epic. Where a command writes `tasks.md`, create the task graph instead (`speckit-ledger`). Where it reads `tasks.md`, run `bd query 'spec_id="<NNN-slug>"' --json`.
MUST Set `--spec-id <NNN-slug>` on every bead a spec produces. Keep the `implement` step open until its last child closes.
NOT Invoke the deprecated `/speckit.implement`; work the task beads directly.

START
MUST Start or resume a spec with the `speckit_start` tool (it pours the molecule, nests its root under the spec's epic and records the approval choice). On `CHOICE_REQUIRED`, `MIGRATION_REQUIRED` or `REPARENT_REQUIRED`, ask the user the returned question and call it again with only the explicit answer. Relay every warning of a READY result.
MUST Ask "Require routine human approval checkpoints for this spec/run? Yes or no." when no `human_approvals` choice is recorded. `yes` is `autonomous=no`, `no` is `autonomous=yes`. Unavailability is not an answer.
MUST Copy `formulas/*.formula.toml` into `.beads/formulas/` first (`speckit_setup`), keeping the `mol-` file names.

EDGES
NEVER link an epic to a step of its own molecule with `blocks` (a cycle). Order epics that have a live molecule with `related` edges, and put the real cross-spec order on task edges: bd marks every child of a blocked parent blocked.

GATES
MUST Resolve a human gate with `bd gate resolve <gate-id>`, then `bd close <step-id>`. Never `bd close <gate-id>`.
MUST Run clarification, analysis, reviews, verification and tests whatever the approval choice. Omit only the routine sign-off gates when `human_approvals=no`. Do not waive safety or provider confirmations, or proceed with open questions.

ROUTING
- constitution, tinyspec: pour nothing (a growing tinyspec becomes a feature molecule).
- bugfix, fix-findings, iterate, refine: bond, do not pour: `bd mol bond mol-speckit-<name> <target-id> --var feature=<NNN-slug>`, to the target the formula header names.
- cleanup, converge, reconcile, brownfield.bootstrap: create children of the `implement` step; never write `tasks.md`.
- taskstoissues: blocked. Link an existing issue with `bd update <id> --external-ref gh-<number>`.
- A step with `execution_agent_type` metadata: spawn that agent (`speckit-verify`, `speckit-sync`), name the step's bead id, and pass `mode: <execution_agent_mode>` or `scope: <execution_agent_scope>`. Never route it elsewhere.
- Review steps and `qa.run`: bond `mol-speckit-fix-findings` for code defects, `converge` for never-built requirements.
- `/speckit.specify`: list parked work first (`bd list --status deferred --json`). Register a hard-to-reverse choice when it lands (`adr` skill).
