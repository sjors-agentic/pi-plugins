# @srobroek/pi-lib

Shared helpers for the plugins in this repository. This package is internal: it is
not a plugin and is not released on its own. Plugins import a module by path, for example
`@srobroek/pi-lib/tool-targets`, and `scripts/build.ts` inlines it into each bundle. There is no
barrel module.

| Module | What it does |
| --- | --- |
| `actor-host` | The machine label a Beads actor names (`actorHost`). |
| `authoring-lint` | Deterministic lint for skills, pitfalls files, agents, rules and AGENTS.md. |
| `autopilot-authorize` | Autopilot's answer to another extension's approval, on pi's event bus. |
| `backoff` | Poll and backoff delays for the cross-process lock waiters. |
| `bd-actor-gate` | Reads the actor, verb and flags of a `bd` invocation from a shell command. |
| `bd-embedded-write-lock` | One writer at a time for an embedded Beads store: `hold`, `release`, `withEmbeddedWriteLock`, `writesStore`, `embeddedStoreFor`. |
| `bd-embedded-write-runner` | The process that holds that lock for the life of one `bd` write. |
| `beads-ledger` | What a path is as a `.beads` ledger: directory test, canonical spelling. |
| `beads-pin` | The `BEADS_DIR` pin a shell child gets, and the marker that tells a pin from a user's choice. |
| `beads-shell` | The shell parser the Beads modules read `bd` commands with, under one import path. |
| `beads-store` | Which `.beads` a directory resolves. |
| `bounded-read` | Bounded reads of repository-controlled files. |
| `checkout-marker` | Who owns a checkout, decided from plain filesystem reads. |
| `command-words` | Drops wrappers (`sudo`, `env`, `timeout`, …) to find the command that runs. |
| `dep-bump` | Registry research and package-manager bumps for dep-update. |
| `dep-detect` | Offline dependency detection from root manifests and lockfiles (npm, Python, Cargo, Go, Ruby, PHP). |
| `event-watch` | A bounded-resubscribe loop for event streams. |
| `executable-fixture` | Test executables (stub CLIs, Git hooks) that start without an endpoint scan. |
| `external-directories` | Resources for directories outside the session and its repository. |
| `fnox-config` | fnox provider types and a digest-checked config snapshot, read from every config file that applies to a directory. |
| `formulas` | Copies a plugin's shipped Beads formulas into a workspace's `.beads/formulas/`. |
| `formulas-grid` | Test-only grid of filesystem states for the formula-install tests. |
| `git-wrappers` | The executables a gate treats as git. |
| `host-log` | A warning sink type that plugins take so tests can capture messages. |
| `lease-lock` | A lease-based, cross-process file lock. |
| `model-roles` | The model-roles contract shared by every plugin that ships agents. |
| `pi-child-agent` | Whether a tool call runs in a pi-subagents child session of one named agent. |
| `pi-session-header` | The header of a pi session file. |
| `pi-settings` | A plugin's options from pi's user settings file. |
| `pr-approval` | Pure judgments about a GitHub PR's approval and checks. |
| `review-verdict` | The reviewer verdict line, read fence-aware. |
| `safe-git` | Git invocations that ignore repository, user and system config. |
| `shell-command` | Command segments, wrapper-aware invocations, positional `scanShell`, structural `parse`. |
| `shell-result` | `appendResultText` for a `tool_result`'s content. |
| `shell-tokenizer` | Static shell lexer: quotes, separators, `$(`, here-documents. Never evaluates. |
| `shell-write-targets` | Absolute paths a shell command writes: redirects, `tee`, `cp`/`mv`, `sed -i`, `perl -i`. |
| `skill-files` | Reads the `SKILL.md` files a plugin ships. |
| `subprocess` | Waiting on a child process without trusting its exit event. |
| `testing` | Test helpers for `bun:test`. |
| `tool-targets` | File targets and commands of the built-in `edit`, `write`, `read` and `bash` tools. |
| `worktree-locks` | The on-disk lock that serialises every remover of one repository's worktree. |
| `worktree-state` | What makes a worktree unsafe to remove even when `git status --porcelain` is empty. |
| `write-all` | A write loop that fails when a write accepts no bytes. |
