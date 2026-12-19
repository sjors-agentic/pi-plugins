---
name: journey-write
description: Use when authoring or amending user journeys from feature evidence, grilling on unknowns and checking readiness.
metadata:
  opencode/autoinvoke: false
---

# journey-write

Write or amend journeys per the format spec. Read the journeys directory's `FORMAT.md` (normative), `README.md` (config) and `INDEX.md` first. If there is no journeys directory, run `journey-init`.

For more than one journey, delegate drafting to the `journey-scribe` subagent; do a single journey inline. Elicitation always happens here in the main context, because subagents cannot question the user. Pass the scribe the answers and take back its open questions.

## Gather input and elicit

A journey is spec-informed but independently owned. Read whatever change record exists (spec, merged PRs, diff, design docs, the running feature) to learn intended behavior, and record references in `trace:`. Never copy acceptance scenarios verbatim: a journey describes what a user does and observes end to end, which spans specs and includes glue no spec contains.

Draft first when there is evidence, and ask only about genuine holes the evidence cannot answer. With little evidence, open with a skeleton draft and grill from there. Without a question channel (headless, subagent), owner statements in the invocation stand in for answers, and the rest goes into your report as open questions.

Grill in rounds of up to 4 questions, using the harness question tool or plain text. Each question states the tension, offers 2 to 4 mutually exclusive options with consequences, and recommends one. Challenge the user's framing when the evidence contradicts it. Aim at the FORMAT.md definition-of-ready gaps by name.

Stop when the definition-of-ready audit passes, after 3 rounds, or when the user says "good enough". At the cap, put every remaining gap in one final question. Only a user-confirmed ambiguity becomes a **Known gaps** entry ("accepted by user, <date>"). An unconfirmed gap keeps the journey at `status: draft`. Never invent missing information or accept an ambiguity for the user.

Audit each journey against FORMAT.md's "Definition of ready" before reporting it done. Include pass/fail per item, and for each fail the grill question or Known-gaps entry. Open fails mean `status: draft`.

## New journey

1. Take the next free `J<n>` id from INDEX.md. Ids are never reused.
2. Draft from `journey-init`'s `templates/journey.template.md`. Steps are interface-agnostic user actions with observable `Expect:` lines, plus `Expect (negative):` where trust depends on something not happening. `surfaces:` names the product surfaces touched (add new globs to the README surface map). `interfaces:` names the README profiles that can run it. Set `status: draft`, `version: 1`, `last_reviewed:` today.
3. Lint and index: `journeys_index` commands `lint` then `index`, or `python3 <journeys-dir>/journeys.py <command> <journeys-dir>`. Both must be clean.

## Amend a journey

Classify first (FORMAT.md, "three change species"):

- **Correction** (the doc was wrong about existing reality): fix the body, no delta entry, no version bump. Commit `journey(J<id>): correct ...`.
- **Behavior delta** (the product intentionally changed): edit the body, bump `version`, add one compact Δ entry citing intent evidence (PR, spec or commit). With no evidence to cite, stop and ask.
- New steps get inserted ids (`S3a`), never renumbered. Removed steps retire their ids.

## Migrating a legacy doc

Rewrite, do not transliterate. Extract goal, preconditions, user-visible steps and assertions. Move tool mechanics into README profile notes, and carry over known gaps. The new journey starts at `version: 1` with the legacy doc in `trace:`. Propose deleting or stubbing the legacy doc and let the user decide.

## Deterministic E2E specs

A passed journey's stable steps may become a deterministic spec. Pick the tool from the `e2e` row of `toolchain-languages` `references/surfaces.md`. Bootstrap from the passed run (Playwright Test Agents or `playwright codegen`) and edit by hand. Tag the spec with the journey id in its title (`test('J-012 checkout with saved card', ...)`), keep the `Expect (negative):` assertions, and never commit a healer rewrite without review.

## Always

- Never validate a journey you just wrote or amended; first validation needs a fresh context. End by offering `journey-verify`.
- Report journeys created or amended, their versions, and any README surface-map or profile changes.
