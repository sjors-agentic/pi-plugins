# Threat model: pi-plugins

This file starts from the baseline threat model that `srobroek/repo-template` ships and records what is
specific to this repository. Reviews, audits, tests and agents read it first. [AGENTS.md](AGENTS.md) names it.

## What this repository is

Plugins for the pi coding agent, published to npm as `@srobroek/pi-*`. They run on one person's machine, inside
that person's own agent session, with that person's own files. There is no server, no shared host and no second
user. The data they read and write comes from the user's own agents, tools and repositories. Examples: Beads
ledgers, git checkouts, landing receipts, review exports and ratchet run directories.

## Assets

- The source code, the published npm packages and their provenance.
- The credentials CI and releases use (npm trusted publishing, the release app).
- The user's repositories and ledgers, which the plugins read and write.

## Trust boundaries

- The network: responses of the forge, npm and the registries the plugins call.
- Files the user points a plugin at, and the text a model produces. A model can write a wrong path or malformed
  JSON, and it can put a file where the plugin expected another. That is a mistake, not an attack.
- Pull request content in CI: titles, branch names, diffs and workflow inputs.

## In scope

- Honest mistakes by maintainers, users and agents.
- Crashes and partial writes: a process killed mid-write, a full disk, a half-written export or receipt.
- Bugs, including malformed and oversized input.
- Ordinary concurrent use, such as two sessions on one repository or one ledger.
- Untrusted input at the network and CI boundaries above.

## Out of scope

- **Hostile or tampered receipts and exports** (owner decision, 2026-12-21). This tool's own code writes landing
  receipts, review exports and run directories on the user's machine. The cases below need an attacker who can
  already write to the user's files:
  - a receipt with a `__proto__` key, an accessor property or an inherited property;
  - a FIFO or a planted symlink in place of a file;
  - a swapped worktree marker, or a manifest rewritten to match a tampered file.

  A new test of those cases needs a reason here first. The defensive code stays until someone removes it on its
  own merits. Most tests that defended against them left with the PR that introduced this file.
- A deliberate attacker with local write access to the user's machine or repository.
- A malicious maintainer.
- A hostile local process that swaps a file between a check and its use (TOCTOU).
- A compromised toolchain, operating system or git installation, and hooks or filters configured in the user's own
  repository (the session already trusts it).

## Accepted gaps

- Rejecting planted symlinks and special files in receipt, export and run directories is not required by this
  model. Some tests still cover it (for example the symlinked receipt directory in `landing-receipt.test.ts`).
  They stay until someone removes them on their merits, and no new test of that kind is added.

## How reviewers and tests use this

- A finding or test that needs an out-of-scope attacker is out of scope. Report it as such. It never blocks a
  change.
- A finding for an in-scope case needs a concrete mistake, crash, input or interleaving, not only a possible
  attacker.
- A change that adds a defence against an out-of-scope attacker needs a reason here first. Cost and friction
  count against it.

## When to revisit

Revisit this file, and record the change in the same PR, when:

- a plugin takes input from a new boundary, or runs somewhere new, such as a server or a shared machine;
- a plugin starts to hold credentials or data it did not hold before;
- a real incident or an accepted gap shows the model is wrong;
- a release changes who can publish or merge.
