---
name: speckit-setup
description: Use to set up or enable SpecKit (scaffold, extensions, formulas, gitignore) or when the speckit-* skills are missing.
---

# SpecKit Setup

Idempotent one-time bootstrap. Call the `speckit_setup` tool from the caller's worktree (`workspace` defaults to the working directory) rather than doing the steps by hand. Requires `specify-cli` (`uv tool install specify-cli`) and `bd`; the molecule workflow needs a beads workspace.

When the tool is unavailable, walk these steps in the worktree and skip each one already done:

1. `specify init --here --force --integration <integration> --script sh --ignore-agent-tools`, unless `.specify/` exists. On pi the integration is `pi`: it writes prompt templates under `.pi/prompts/`, so commands run as `/speckit.<command>`.
2. Only on explicit opt-in (`installAllowed=true`, after vetting), register the community catalog (`catalog.community.json`) as an install source. Never pass `--install-allowed` without it.
3. Install the optional extensions not yet installed: `agent-context` (bundled), `bugfix`, `cleanup`, `critique`, `fix-findings`, `iterate`, `qa`, `refine`, `retro`, `security-review`, `status-report`, `tinyspec`. Report each failed install as skipped with its reason and continue. A rerun retries only missing ones. Other CLI failures stop setup. Do not bypass catalog trust or infer opt-in from a failure.
4. `bd init --skip-hooks` when `bd -C <repo> where` fails (`-C` pins the lookup; a bare `bd where` may report another store). Then copy every file from this plugin's `formulas/` into `.beads/formulas/`, keeping the `mol-` prefix: `speckit-feature`, `speckit-lean`, `mol-speckit-iterate`, `mol-speckit-fix-findings`, `mol-speckit-bugfix`, `mol-speckit-refine`.
5. Append `specs/**/spec-status.md` to `.gitignore`.

`force=true` authorizes only re-scaffolding `.specify/`, never overwriting divergent formulas. `skipSpecify=true` skips steps 1 to 3; beads, formulas and gitignore still run. A missing formula source, a symlink path or a divergent destination stops installation before the formula copies: resolve it, then retry.

**Fallback when an extension is unavailable.** Report it before starting a workflow. Perform the described step directly, record the fallback on its bead, keep the same deliverables and review and verification checks, and never treat a missing command as completed work. The formulas refer to this paragraph.

With beads active, `specs/*/tasks.md` is read-only: the tasks, converge, bugfix, cleanup, iterate, reconcile and refine commands try to write it and the write is denied. Create child beads of the implement step instead (`speckit-ledger`).

Then call `speckit_start` for the spec and run the `speckit-specify` skill; `bd mol current <root>` is the current position. Without the tool, start a spec by hand: find the run root with `bd query 'spec_id="<NNN-slug>"'`; reuse a recorded `human_approvals` or ask the approval question of the workflow section; bond the profile under the spec's epic with `bd mol bond <profile> <epic> --type parallel --pour --ref speckit --var feature=<NNN-slug> --var autonomous=<yes|no> --var title="<NNN-slug> (<profile>)"` (a used `--ref` merges two runs silently, so use `speckit-2`, `speckit-3`), or pour with `bd mol pour` when there is no epic; then `bd update <root> --spec-id <NNN-slug> --set-metadata spec_dir=specs/<NNN-slug> --set-metadata human_approvals=<yes|no> --set-metadata autonomous=<no|yes>` and read it back with `bd show`. Never add approval gates to an existing ungated run; start a new run.

`specify workflow` YAML is not installed. Do not invent extension ids. To author a formula, start from `bd formula --help` and `bd cook --help`.
