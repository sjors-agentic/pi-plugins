---
name: trunk-dev-feature-flags
description: Use when adding a feat change, writing a PR Flag line, or rolling out or removing a default-off feature flag.
---

# Feature flag decisions

Flag a feature when it changes runtime behavior that is unfinished, risky, or needs a gradual rollout or a kill switch, including breaking `feat!` changes. The flag lets unfinished work merge without being exposed, and turning it off rolls back without a revert. These need no flag: fixes, refactors and chores; guidance, docs and skill content; a new tool or command that runs only when called; build, CI and test changes; a complete, low-risk change that a revert undoes. Record the decision either way.

Keep flags cheap and short-lived: stale flags become debt.

## Record the decision

Add exactly one `Flag:` line to the MR/PR description (and so to the squash commit body when the forge copies it):

<code>Flag: &lt;flag-name&gt; (default off; owner &lt;alias&gt;; remove by YYYY-MM-DD)</code> for the PR that adds a feature behind a new flag

<code>Flag: &lt;flag-name&gt; (enable; owner &lt;alias&gt;; remove by YYYY-MM-DD)</code> for the rollout PR that turns an existing flag on

<code>Flag: none -- &lt;one-line reason&gt;</code> for any change without a flag, including a `feat` with nothing to switch off

Every `feat` or breaking MR/PR has one `Flag:` line. A rollout PR keeps the flag's original owner and removal date. Do not retype a feature as `fix` or `chore` to avoid the decision, use other field names, or omit the owner or removal date of a temporary flag.

## Choose the mechanism

Follow the repository's existing flag mechanism when it has one, keeping these boundaries:

- Put typed keys, defaults and metadata in one flag module. Feature code never reads environment, config, SSM or AppConfig directly. Decide once at the request or job edge and inject the decision.
- **Applications, services and CLIs:** the [OpenFeature](https://openfeature.dev/docs/reference/concepts/evaluation-api) client through the flag module, with one provider over the backend chosen by need. If no maintained provider exists in the language, stop and ask before writing one. Review third-party providers as dependencies.
- **flags.yaml** (flagd format): local development, CLIs, services outside AWS, flags changed with a deploy. **SSM Parameter Store:** simple runtime on/off toggles on AWS. **AppConfig:** kill switches and gradual or percentage rollout, with validators, deployment strategies and alarm rollback.
- Libraries take caller decisions and never evaluate flags. Entitlements and tenant permissions belong in the domain database; rollout flags may restrict authorized access, never grant it.
- Temporary release flags default off. Give each an explicit outage default (`false` must not disable a protection).
- A compile-time constant or bundler define is not a feature flag: it needs a rebuild. Use it only to keep dormant code out of a build.

Code, file format and provider details are in `quality-code-design`'s `feature-flags.md`; AWS specifics are in `aws-guidance`. Keep an existing flag service. Adding a hosted service or an experiment platform needs approval.

## Lifecycle and testing

- Name one owner for rollout and removal and a concrete removal date. When rollout finishes or the feature is abandoned, the owner opens a cleanup MR/PR that removes the flag and the dead path. A remote flag can stay as a long-lived kill switch; record it as an operational control in the cleanup chore.
- When a flagged `feat` PR/MR merges (`delivery_land`, `gh pr merge`, `glab mr merge`), trunk-dev creates a cleanup chore bead due on the removal date; do not create it in advance. By hand, set `--due <removal date>` and `--metadata '{"trunk_dev_flag":"<name>"}'`. The owner closes it with the flag-removal PR.
- Use the same flag name in code, config, backend and the `Flag:` line, and say in the description how to turn it on.
- CI tests both flag states and their interactions. Use the SDK's in-memory provider (Rust `0.3`: `MockFeatureProvider` with `test-util`).
- Test unreleased flagged work from the MR branch, a pinned SHA or a CI artifact, never a moving `next` or `rc` branch.
- Use truthful commit types: dormant plumbing is `refactor:` or `chore:`, the change that enables the capability is `feat:`, flag removal is `chore:` or `refactor:`.
