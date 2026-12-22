# Threat model

Read first in every review, audit and test task. Every finding, test and test deletion
is judged against the repository's threat model.

## Where it comes from

1. `THREAT_MODEL.md` at the repository root.
2. If it is missing: the threat-model ADR (`docs/adr/*threat*`), then `SECURITY.md`.
3. If those are missing too: the baseline below. Say in the output that the baseline
   was used because the repository has no threat model.

A reviewer that sees only a diff cannot tell that a repository has no threat model: the
caller supplies the resolved model and its source at the reviewed head. With none
supplied, report an evidence gap and do not say the baseline applies.

## How it bounds the work

- A finding, a test or a test request that needs an attacker the threat model puts out
  of scope is "out of scope", never a blocker. Report it once, as out of scope, with
  the clause that excludes it.
- Tamper, attacker and hostile-input tests are written only for an attacker the threat
  model puts in scope. A test that defends beyond it is a delete candidate.
- When the threat model looks wrong for the code (for example, a component now takes
  network input that it lists as trusted), report that to the owner as a finding about
  the threat model. Do not widen it silently in a review.

## Baseline

Use this text when the repository has none. Repo-template ships the same text as a
starting `THREAT_MODEL.md`.

**In scope:**

- honest mistakes by maintainers and agents;
- crashes and partial writes;
- bugs;
- ordinary concurrent use;
- untrusted input at the documented boundaries: the network, files the user opens, and
  pull-request content in CI.

**Out of scope unless the repository says otherwise:**

- a deliberate attacker with local write access to the user's machine or repository;
- a malicious maintainer;
- time-of-check-to-time-of-use swaps by a hostile local process;
- compromised toolchains or operating systems.

Authorization stays in scope where the component has real users: an authenticated
caller asking for someone else's data is an ordinary failure, not a deliberate attack.

## Sections of a repository's `THREAT_MODEL.md`

Each repository edits the baseline into these sections:

| Section | Holds |
| --- | --- |
| Assets | What must not be lost, leaked or corrupted |
| Trust boundaries | Where untrusted input enters, and who is trusted on each side |
| In scope | The failures and attackers the code defends against |
| Out of scope | The attackers and failures it does not defend against |
| Accepted gaps | Known weaknesses the owner accepted, each with its reason |
| When to revisit | The changes that reopen the model, such as a new network listener or multi-user access |
