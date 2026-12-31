# Changelog

## [3.7.0](https://github.com/sjors-agentic/pi-plugins/compare/speckit-beads--v3.6.2...speckit-beads--v3.7.0) (2026-12-31)


### Features

* **agent-reviewer:** complete first reviews, delta-only re-checks and coder self-review ([#78](https://github.com/sjors-agentic/pi-plugins/issues/78)) ([7a766f3](https://github.com/sjors-agentic/pi-plugins/commit/7a766f311d8c13f2b87a2bb539368baa0d3405af))

## [3.6.2](https://github.com/sjors-agentic/pi-plugins/compare/speckit-beads--v3.6.1...speckit-beads--v3.6.2) (2026-12-23)


### Code Refactoring

* remove dead code and unused dependencies ([#71](https://github.com/sjors-agentic/pi-plugins/issues/71)) ([ce235cf](https://github.com/sjors-agentic/pi-plugins/commit/ce235cf4b58a9e7badd798b5d746f59ef22b4402))


### Documentation

* remove stale multi-harness text, dead waivers and broken links ([#62](https://github.com/sjors-agentic/pi-plugins/issues/62)) ([bca123e](https://github.com/sjors-agentic/pi-plugins/commit/bca123e44f1bb5d84f34d8efe63e55c6bb5d5ad1))

## [3.6.1](https://github.com/sjors-agentic/pi-plugins/compare/speckit-beads--v3.6.0...speckit-beads--v3.6.1) (2026-12-21)


### Bug Fixes

* use pi's names where plugins still used OpenCode's ([#33](https://github.com/sjors-agentic/pi-plugins/issues/33)) ([4c4d66a](https://github.com/sjors-agentic/pi-plugins/commit/4c4d66ab074d45c0583aedb2701ad598a21ca67e))


### Code Refactoring

* drop OpenCode-only code from lib and beads ([#36](https://github.com/sjors-agentic/pi-plugins/issues/36)) ([cb9ab3d](https://github.com/sjors-agentic/pi-plugins/commit/cb9ab3dee3da3c662aecc357bcef362acb794c9e))
* drop OpenCode-only code from the plugins ([#37](https://github.com/sjors-agentic/pi-plugins/issues/37)) ([e83ad04](https://github.com/sjors-agentic/pi-plugins/commit/e83ad04c979573288934bc7b8c49c0861b235d20))

## [3.6.0](https://github.com/sjors-agentic/pi-plugins/compare/speckit-beads--v3.5.1...speckit-beads--v3.6.0) (2026-12-20)


### Features

* **agents:** slim agent prompts, fold shepherd and external-repo-worker, drop build plugin ([#21](https://github.com/sjors-agentic/pi-plugins/issues/21)) ([058f0e2](https://github.com/sjors-agentic/pi-plugins/commit/058f0e27b44c1cb6d7b754e818148633b70df68d))


### Bug Fixes

* shorten per-request tool descriptions and schemas (plan PR 4) ([#25](https://github.com/sjors-agentic/pi-plugins/issues/25)) ([a9a2fc0](https://github.com/sjors-agentic/pi-plugins/commit/a9a2fc0d10b5d48674a84534233adf61fbfd3299))

## speckit-beads [3.5.1](https://github.com/sjors-agentic/pi-plugins/compare/speckit-beads--v3.5.0...speckit-beads--v3.5.1) (2026-12-19)

### Bug Fixes

* **agent-coder,agent-mechanic,agent-researcher,agent-seance,autopilot,build,debate,delivery,design,modes,ratchet:** declare the pi-subagents git source, bump harness-kit to 1.13.0 ([#17](https://github.com/sjors-agentic/pi-plugins/issues/17)) ([2b1f5db](https://github.com/sjors-agentic/pi-plugins/commit/2b1f5dbe2a5ad1354d6eb40fb28cc4190728a723))

## speckit-beads [3.5.0](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v3.4.1...speckit-beads--v3.5.0) (2026-12-17)

### Features

* **beads:** label steps from bd 1.4.0 vars and require bd 1.4.0 ([adb0ddd](https://github.com/srobroek/harness-plugins/commit/adb0dddc9cad41da156fab39ceee28cdd67bc08c))

### Bug Fixes

* **beads:** pour optional-step formulas on bd 1.4.0 ([f598ac6](https://github.com/srobroek/harness-plugins/commit/f598ac6f15ca89a0bcf7ec5e9d91bd32c2bcbec3))

## speckit-beads [3.4.1](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v3.4.0...speckit-beads--v3.4.1) (2026-12-10)

### Bug Fixes

* restore standalone pi-subagents support and drop Kiro Crew routes ([#477](https://github.com/srobroek/harness-plugins/issues/477)) ([33119e2](https://github.com/srobroek/harness-plugins/commit/33119e24b981fd3b9cc4cef51457b5d18568cc94)), references [#453](https://github.com/srobroek/harness-plugins/issues/453) [#454](https://github.com/srobroek/harness-plugins/issues/454) [414-#418](https://github.com/414-/issues/418) [#425](https://github.com/srobroek/harness-plugins/issues/425) [#434](https://github.com/srobroek/harness-plugins/issues/434) [#435](https://github.com/srobroek/harness-plugins/issues/435) [437-#446](https://github.com/437-/issues/446) [#450](https://github.com/srobroek/harness-plugins/issues/450) [#456](https://github.com/srobroek/harness-plugins/issues/456) [#459](https://github.com/srobroek/harness-plugins/issues/459) [#417](https://github.com/srobroek/harness-plugins/issues/417) [#422](https://github.com/srobroek/harness-plugins/issues/422) [#423](https://github.com/srobroek/harness-plugins/issues/423) [#412](https://github.com/srobroek/harness-plugins/issues/412) [#424](https://github.com/srobroek/harness-plugins/issues/424) [#421](https://github.com/srobroek/harness-plugins/issues/421) [#462](https://github.com/srobroek/harness-plugins/issues/462)

## speckit-beads [3.4.0](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v3.3.3...speckit-beads--v3.4.0) (2026-12-10)

### Features

* **parley:** restore the parley plugin and autopilot companion ([#476](https://github.com/srobroek/harness-plugins/issues/476)) ([4edec97](https://github.com/srobroek/harness-plugins/commit/4edec97c9d8260bf8c28cfa1a532b0a323b6136a))

## speckit-beads [3.3.3](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v3.3.2...speckit-beads--v3.3.3) (2026-12-08)

### Bug Fixes

* **speckit-beads,agent-researcher:** name the Kiro Crew subagent route ([f322c23](https://github.com/srobroek/harness-plugins/commit/f322c23f3e46a33e6e8ed3d33a959ca957ba4ad7))

## speckit-beads [3.3.2](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v3.3.1...speckit-beads--v3.3.2) (2026-12-08)

### Bug Fixes

* **speckit-beads:** spec mode allows Kiro Crew spawn_run ([d97a365](https://github.com/srobroek/harness-plugins/commit/d97a36559cdd26505cbff6f21a13eb8f35c263d3))

## speckit-beads [3.3.1](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v3.3.0...speckit-beads--v3.3.1) (2026-12-07)

### Bug Fixes

* **beads:** hold the write lock to the honest-mistake standard ([6566592](https://github.com/srobroek/harness-plugins/commit/6566592308e1ff2f1b73074b20a163d16bb99ea6))

## speckit-beads [3.3.0](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v3.2.7...speckit-beads--v3.3.0) (2026-12-06)

### Features

* **speckit-beads:** offer spec as a pi main-session mode ([ab6deba](https://github.com/srobroek/harness-plugins/commit/ab6debaf8303d40f3aab0a66bb0678407afa0bb2))

## speckit-beads [3.2.7](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v3.2.6...speckit-beads--v3.2.7) (2026-12-06)

### Bug Fixes

* **beads:** find the store by walking ancestors the way bd does ([35b332f](https://github.com/srobroek/harness-plugins/commit/35b332f8624bd4c056cc1a0a5d6165c85f390188))

## speckit-beads [3.2.6](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v3.2.5...speckit-beads--v3.2.6) (2026-12-05)

### Bug Fixes

* review follow-ups from the sweep PRs (speckit-beads, ratchet, code-challenge, docs, tests) ([#385](https://github.com/srobroek/harness-plugins/issues/385)) ([4fa9eb6](https://github.com/srobroek/harness-plugins/commit/4fa9eb6570bccea9d0dfae1a7b4af4922b5876b5))

## speckit-beads [3.2.5](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v3.2.4...speckit-beads--v3.2.5) (2026-12-05)

### Bug Fixes

* **speckit-beads, design:** code-challenge sweep group 4 ([#364](https://github.com/srobroek/harness-plugins/issues/364)) ([0442d95](https://github.com/srobroek/harness-plugins/commit/0442d952dd4f74c8ea5190ff22c5bcacc89b62ff))

## speckit-beads [3.2.4](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v3.2.3...speckit-beads--v3.2.4) (2026-12-05)

### Bug Fixes

* **beads:** exempt exact name-only shapes from the embedded write lock, and tell a refused agent not to work around it ([#345](https://github.com/srobroek/harness-plugins/issues/345)) ([7e270bd](https://github.com/srobroek/harness-plugins/commit/7e270bd9b93a5ed54f28efe53fda5c4103d9bea8))

## speckit-beads [3.2.3](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v3.2.2...speckit-beads--v3.2.3) (2026-12-05)

### Bug Fixes

* **beads:** show the guarded reassign when bd refuses a claim made by this session's old actor ([#346](https://github.com/srobroek/harness-plugins/issues/346)) ([7a87489](https://github.com/srobroek/harness-plugins/commit/7a874897fc80381148ec0aaefe70022323d89229))

## speckit-beads [3.2.2](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v3.2.1...speckit-beads--v3.2.2) (2026-12-05)

## speckit-beads [3.2.1](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v3.2.0...speckit-beads--v3.2.1) (2026-12-05)

## speckit-beads [3.2.0](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v3.1.0...speckit-beads--v3.2.0) (2026-12-05)

### Features

* **beads:** hide the Beads tools and skill without a store ([#309](https://github.com/srobroek/harness-plugins/issues/309)) ([8375f31](https://github.com/srobroek/harness-plugins/commit/8375f314cea217da32c0a3c236d76d661bf83efc))

## speckit-beads [3.1.0](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v3.0.1...speckit-beads--v3.1.0) (2026-12-05)

### Features

* **beads:** fold the beads skills into one beads-guide skill ([#306](https://github.com/srobroek/harness-plugins/issues/306)) ([dac13cb](https://github.com/srobroek/harness-plugins/commit/dac13cb58841044c37e63d22aa40a1b7cdc70f54))

### Bug Fixes

* **agents:** stop pinning tool allowlists on shipped children ([#290](https://github.com/srobroek/harness-plugins/issues/290)) ([750e46a](https://github.com/srobroek/harness-plugins/commit/750e46af91b6e3a5588d602de119711231c5e0c9))

## speckit-beads [3.0.1](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v3.0.0...speckit-beads--v3.0.1) (2026-12-04)

## speckit-beads [3.0.0](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v2.3.1...speckit-beads--v3.0.0) (2026-12-04)

### ⚠ BREAKING CHANGES

* **beads:** @srobroek/pi-safety no longer ships child-gates or
child-gates-plan.js. Install @srobroek/pi-child-gates for them.

* chore: update bun.lock for the child-gates workspace

### Bug Fixes

* **beads:** escaped quotes and cd prefix in gates; child-gates as its own package ([21cb2eb](https://github.com/srobroek/harness-plugins/commit/21cb2eb1917d4473e5c250155962e6b9a7441c13))

## speckit-beads [2.3.1](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v2.3.0...speckit-beads--v2.3.1) (2026-12-03)

### Bug Fixes

* **kit:** bump @srobroek/harness-kit to 1.11.1 (prereq probe timeout) ([206f2c4](https://github.com/srobroek/harness-plugins/commit/206f2c4c6c0dee08d9f06977db78f778b2fd1bf6))

## speckit-beads [2.3.0](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v2.2.0...speckit-beads--v2.3.0) (2026-12-02)

### Features

* **beads:** add beads-hygiene ledger audit skill and ledger-auditor agents ([611b67a](https://github.com/srobroek/harness-plugins/commit/611b67a0a6e02ec7a1917170843feb946766a4a7))

## speckit-beads [2.2.0](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v2.1.3...speckit-beads--v2.2.0) (2026-12-01)

### Features

* **speckit-beads:** watch for newly ready implementation beads ([3b24bf1](https://github.com/srobroek/harness-plugins/commit/3b24bf1cfc1f8850d4dc90016eaa7728082ac474))

## speckit-beads [2.1.3](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v2.1.2...speckit-beads--v2.1.3) (2026-11-30)

### Bug Fixes

* let nested pi subagents launch helpers that select context7 ([8a13764](https://github.com/srobroek/harness-plugins/commit/8a1376461423e24a8f7e10f7e8d470406d0b5cf0))

## speckit-beads [2.1.2](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v2.1.1...speckit-beads--v2.1.2) (2026-11-29)

### Bug Fixes

* seven code-challenge findings in lib, session, safety, find-tools, model-roles and code-challenge ([b4a1cca](https://github.com/srobroek/harness-plugins/commit/b4a1cca67dec404fd48919ef92e62fb5cb63201a))

## speckit-beads [2.1.1](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v2.1.0...speckit-beads--v2.1.1) (2026-11-29)

### Bug Fixes

* ship trunk-dev and worktrunk to OMP, bound the provisioning hook, fail the Claude agent guard closed ([0411610](https://github.com/srobroek/harness-plugins/commit/041161067223ab93ba3ce802d60ef4c64e91b0e0)), closes [#170](https://github.com/srobroek/harness-plugins/issues/170)

## speckit-beads [2.1.0](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v2.0.1...speckit-beads--v2.1.0) (2026-11-29)

### Features

* **beads:** beads-feature formula and epic-feature-task hierarchy ([d88484a](https://github.com/srobroek/harness-plugins/commit/d88484a3f9296b7faaa7cdb63e725a5c70ad1bf8)), closes [GH#852](https://github.com/srobroek/GH/issues/852) [gastownhall/beads#5754](https://github.com/gastownhall/beads/issues/5754)

## speckit-beads [2.0.1](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v2.0.0...speckit-beads--v2.0.1) (2026-11-29)

### Bug Fixes

* **speckit-beads:** nest the SpecKit run under its feature epic ([3336691](https://github.com/srobroek/harness-plugins/commit/3336691aa105dc8fe37a1dfabf6c4a33007633dd))

## speckit-beads [2.0.0](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v1.0.1...speckit-beads--v2.0.0) (2026-11-25)

### ⚠ BREAKING CHANGES

* **speckit-beads:** pi reads the speckit-beads key of `<agentDir>/settings.json`; `<agentDir>/speckit-beads.json` is no longer read. Move its object under the key.

### Features

* **speckit-beads:** read settings from pi settings.json ([3d0dd48](https://github.com/srobroek/harness-plugins/commit/3d0dd48d51fc20249d560e497578a46b549f096b))

## speckit-beads [1.0.1](https://github.com/srobroek/harness-plugins/compare/speckit-beads--v1.0.0...speckit-beads--v1.0.1) (2026-11-25)

### Bug Fixes

* **speckit-beads:** pin the spec agent's workspace check to the repository ([2acceca](https://github.com/srobroek/harness-plugins/commit/2acceca26fa4c4fb4f5b0a8b04c8e4e01313caff))

## speckit-beads 1.0.0 (2026-11-25)

### Features

* **speckit-beads:** add SpecKit on Beads for OpenCode, Claude Code and pi ([9e9442f](https://github.com/srobroek/harness-plugins/commit/9e9442f275be0c115f5b3b9a4f46661d0370917a))

### Bug Fixes

* **speckit-beads:** give the spec agent plain edit access ([b570cf7](https://github.com/srobroek/harness-plugins/commit/b570cf713079a19f030244a08e988a22bcbcfe07))
* **speckit-beads:** meet the Pi agent contracts ([55ac4f2](https://github.com/srobroek/harness-plugins/commit/55ac4f27eeee938e1be272c8761aebf23f80bcef))
* **speckit-beads:** probe the workspace with bd -C before bd init ([6c40e2c](https://github.com/srobroek/harness-plugins/commit/6c40e2c02bc946647ece2ff20fe2c5942210ed63))
