---
name: speckit-bugfix
description: Use when fixing bugs in a SpecKit repo, from quick fixes to full bug workflows.
---

# Bug Fix

When the fix needs a tracked trail on an active molecule, bond `mol-speckit-bugfix`:

```
bd mol bond mol-speckit-bugfix <implement-step-id> --var feature=<NNN-slug>
```

The patch step must not write `specs/*/tasks.md`: create child beads. If setup skipped the community `bugfix` extension, do not invoke the missing `/speckit.bugfix.*` commands; do the work directly as `speckit-setup` describes.

Loop: triage, diagnose, scope, fix, verify. At most 3 loops, then return a blocker.

- Triage: classify P0-P3. A P0 or P1 gets a bead.
- Diagnose: reproduce, check `git log` on the affected files, rank 1-3 hypotheses. For a hard, flaky or performance bug read `references/debugging.md` of the `quality-code-design` skill.
- Scope by uncertainty, consequences, affected contracts and recovery difficulty, not by line count: understood local behavior with easy recovery is a quick fix; uncertain cause, security, data or concurrency risk, or a shared contract needs a structured fix (name affected consumers, failure and recovery checks); unresolved requirements need the active spec or a micro-spec first. An authorization bypass is never a quick fix because its patch is one line.
- Verify the accepted behavior and the reproduced failure with focused regression checks. Do not weaken expected behavior to get green tests. On failure go back to diagnose.
- Record a side issue as a bead and keep it out of the fix; raise a P0 or P1 side issue to the user at once.
