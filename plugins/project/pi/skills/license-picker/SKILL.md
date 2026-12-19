---
name: license-picker
description: Use for a new repository, relicensing or “what license should I use?”, to pick an OSI license from project constraints.
---

# License Picker

Structured questions, an OSI-approved recommendation grounded in the user's constraints, and implementation steps. For a quick factual question (license mechanics, per-file headers, CLA setup), skip the interview, LOAD `references/framework.md` and answer directly.

## Workflow

### Phase 1: Classify the project

Ask with structured choices when the host supports them, otherwise in plain conversation:

1. **Project type**: library, application/tool, template/scaffolding, config/prompts, or framework?
2. **Language/ecosystem**: Rust, Python, TypeScript, Go, C/embedded, other? (sets linking model and norms)
3. **Distribution**: published package, standalone binary, SaaS/hosted, or source-only?

### Phase 2: Establish the threat model

4. **What bothers you?** (multi-select) a closed competitor fork; companies not sharing bug fixes; a paid hosted wrapper; none, just attribution; unsure.
5. **Substitutability**: could someone use a drop-in alternative instead of accepting your terms?
6. **Commercial goals**: keep dual commercial licensing as an option? (needs relicensing rights to every contribution, for example through a CLA)

### Phase 3: Recommend

LOAD `references/decision-matrix.md` and follow it; do not freeform the recommendation. Present the license with its SPDX identifier, a one-paragraph explanation, the tradeoffs, and runner-ups with why they are weaker.

Push back when stated principles contradict stated constraints (for example "reciprocity" plus "zero friction"). LOAD `references/common-contradictions.md`.

### Phase 4: Validate

1. Verify the SPDX identifier at https://spdx.org/licenses/.
2. Rust, Go or embedded with LGPL as a candidate: static linking obliges you to ship the application's object code or source so users can relink (LGPL-3.0 §4(d)(0), §4(e)); prefer MPL-2.0.
3. Templates/scaffolding with copyleft: warn about output contamination.
4. LOAD `references/ecosystem-norms.md` and check the relevant language section.

### Phase 5: Implement

Offer, with user confirmation:

1. Fetch the canonical license text (SPDX or official source) into `LICENSE`.
2. Set the manifest `license` field (Cargo.toml / pyproject.toml / package.json).
3. Add per-file headers where the license needs them (MPL: notice in each file, or a LICENSE file in the directory when per-file placement is impractical; GPL/AGPL: recommended; Apache/MIT: no). Offer REUSE for any project that publishes source: SPDX headers, `LICENSES/`, `REUSE.toml`, a `reuse lint` CI job (`references/reuse.md`).
4. Copyleft plus commercial option: set up the relicensing-rights path (CLA.md and CLA bot, or copyright assignment) and state it in CONTRIBUTING.md.
5. Update the README with a license badge and a one-liner.

## Rules

- Recommend only OSI-approved licenses. SSPL, BSL, Elastic and similar are source-available, not open source: say so and offer the nearest OSI equivalent.
- Never recommend without saying what the license does and costs. No bare "just use MIT".
- Surface contradictions between stated goals; never silently compromise.
- Prefer MPL over LGPL for Rust, Go and embedded.
- Relicensing an existing project: check `git log` for external contributors first and warn about consent. LOAD `references/framework.md` (Relicensing an existing project, Files under different licenses).
