---
name: journey-verify
description: "Use when validating user journeys against the running product: all, only those a diff touches, or a fix-loop campaign."
metadata:
  opencode/autoinvoke: false
---

# journey-verify

Coordinate validation of one or more journeys. Read `FORMAT.md` (normative), `README.md` (config) and the target `journey.md` files first.

## Who validates

Launch one `journey-validator` subagent per journey. The agent's definition owns the procedure (driving, evidence, triage, intent-gated amendment, run file, findings). Serialize journeys that share a profile with `exclusive: true`, and run the rest in parallel. If the agent is unavailable, validate inline, one journey at a time, following `agents/journey-validator.md` verbatim.

Never validate a journey your own context authored or amended: hand it to a validator or report that first validation needs a fresh context.

## Coordinator duties

1. Resolve scope. Pass each validator the journey path, journeys dir, run mode (`full` or `changed-only(S…)`), profile name and the repo's commit convention. Validators own only their journey and run files. The coordinator owns `INDEX.md`, `TRACKER.md` and commits.
2. Aggregate the structured results. With the local tracker, append returned finding payloads to `TRACKER.md` yourself in one pass. An explicitly assigned github-issues reporter may file directly.
3. Promote `draft` → `active` only when every step passed and all Known gaps are user-confirmed. Note it in the run file.
4. Reindex once per wave (`journeys_index` `index`, or `python3 <journeys-dir>/journeys.py index <journeys-dir>`), then lint.
5. Commit as `journey(J<id>): validate v<version> -- <result>`, unless the caller or repo workflow forbids it. Then say so.

Finish with per-journey results, amendments with evidence and findings filed. Offer next actions without running them: consolidation (see `journeys-guide`) when green with Δ entries or when `runs/` exceeds `runs_keep` (retention is enforced only there), and the fix loop for regressions.

## Beads formulas

When the repo has `.beads/`, install the formulas in `formulas/` before validation. Use the `journey_install_formulas` tool with `repoRoot`. It needs UI confirmation, so without UI copy the files into `.beads/formulas/` yourself, never overwriting a file that differs. If a destination differs, stop and ask before forcing it.

Pour one molecule per selected step. Use `journey-step-agentic-verification` when no human gate is needed, and `journey-step-human-verification` when a human must approve the triaged result before evidence is recorded.

## Only the journeys a change touches

1. Take the change set from what the user named (PR, ref range, feature), else the merge-base diff on a feature branch, else changes since the last release tag. Collect the file list and the stated intent (PR text, commits, changelog).
2. Apply the README surface map to the files, then select journeys in `INDEX.md` whose `surfaces:` intersect. Read the diff enough to catch impact no glob names (shared components, API contracts), and propose surface-map additions.
3. Mark the plausibly affected steps in each selected journey. When in doubt include the step, and always include steps whose `Expect (negative):` guards the changed area.
4. A user-visible change that no journey covers is a coverage gap. Report it and offer `journey-write` first.
5. Validate with `changed-only(S…)`: the selected steps plus earlier steps needed to reach them (their expectations still count). In the report, state what was not validated, so green is never mistaken for full coverage.

## Journeys and E2E specs

When a journey has a deterministic spec (its id is in the spec title, see `journey-write`), the journey stays the source of truth. List journeys without a spec in the report. When a spec fails, re-validate its journey first: if the journey passes, the spec has a stale selector or timing fault, so fix the spec. If the journey fails, it is a product regression. Never commit a healer rewrite without review.

## Campaign: fleet-scale validation with a fix loop

Fix-loop policy comes from README frontmatter (`fix_loop`, `fix_loop_max_iterations`) unless the invocation overrides it. Pick the mode from the scope: journeys or a diff means **journey-driven** (validate to discover defects, done when green). A tracker query or issue list means **issue-driven** (fix first, then verify only the steps covering the issue, done when verified and closed).

Plan: select the units, group by profile (an `exclusive` profile is a serial lane), and announce mode, units, lanes, fix-loop mode and iteration budget.

**Journey-driven.** One validator per journey. Dedupe across journeys: a defect that surfaces in several journeys is one finding, filed once and referenced from every affected run file. The coordinator makes the single reindex and journeys-dir commit per wave. Then run the fix loop over the `suspected-regression` findings.

**Issue-driven.**
1. Select issues from the reporter and subtract any owned by an in-flight branch or PR.
2. Map each issue to journey and steps: explicit trace in the body, else the `journey-<n>` label, else the README surface map. Add a missing label when the mapping is certain. That step set is the verification scope.
3. An unmapped issue is still fixed, and the fix gets an in-app check recorded on the issue. Raise a coverage proposal (an existing journey and the step, or a new journey) to the human in the report. Never write or amend a journey to fit an issue you just fixed. An issue with no user-observable behavior is `no-journey-surface` and verifies on the repo's own gates.
4. One lane per issue, but issues touching the same files share a lane.
5. Verify in waves after fixes merge, batched by journey: one validator per journey with `changed-only(<union of steps covering the wave's issues>)`, serialized. Never spend an app session per issue.
6. Resolve per issue, not per step. A pass gets the evidence commented and the issue closed. A fail keeps it open and routes back to its lane, with one retry, then it is hard-stopped.
7. When a wave happens to run every step of a journey and all pass, that is a full run: promote `draft` → `active` if its Known gaps are user-confirmed.

**Fix loop** by `fix_loop`:
- `report-only`: stop after the first pass and report.
- `dispatch-coder` (default): a fresh coder (isolated worktree when parallel) per unique finding or issue, with the defect, evidence, repro steps and the repo's gates as acceptance. The validator never fixes product code, and the coder never edits journeys. After fixes land, re-validate only the failed journeys, scoped to failed or blocked steps plus what reaches them.
- `fix-direct`: the campaign context fixes small regressions itself. Note in each finding that fixer and validator shared context.

**Hard stops** (hand to the human):
- the iteration budget (default 3) is reached,
- the same finding or issue fails again after one retry,
- a finding is triaged `product-question` (park it and continue the rest),
- environment findings spike (fix the harness or stop).

Re-triage after every iteration: a "fix" that changes behavior without intent evidence is itself a regression. Commit every applied fix, citing the finding id when the coordinator commits it.

**Report:** per-journey final state and version, findings (fixed with commits or PRs, open, parked product-questions), for issue-driven the closed and open issues, coverage proposals and `no-journey-surface` set, iterations used, what was not covered, and proposals (consolidation candidates, coverage gaps, surface-map additions).
