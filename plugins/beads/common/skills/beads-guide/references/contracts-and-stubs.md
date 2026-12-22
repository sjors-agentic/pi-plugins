# Contracts, stubs and swaps

Use this when one workstream needs another's unfinished work. Commands and edge directions match bd 1.3.1 and 1.4.0.

A `blocks` edge hides its dependent from `bd ready`, so hard cross-workstream edges serialise a programme. This pattern is the default whenever two or more tasks need one interface: the contract lands first as a small PR, and the dependents build against it on main in parallel. A single dependent of one PR can stack on it instead (STACKED DEPENDENTS in [ledger.md](ledger.md)). Split each dependency by what it needs:

- A dependency on a contract stays a hard `blocks` edge.
- A dependency on an implementation behind a contract becomes a soft `related` link. A stub that passes the contract's conformance runner stands in for the implementation, and a swap bead tracks its replacement.

Wire it this way at planning time. Never file T with a hard edge on B to convert later; the retrofit is `bd dep remove T B`, then the edges below.

## The beads

| Bead | What it is |
| --- | --- |
| **C**, contract | A machine-readable spec or typed interface, valid and invalid fixtures, one conformance runner that accepts any implementation, shared or generated types, and a CI staleness check. Keep each C to one schema, protocol or interface. |
| **B**, producer | The real implementation. It passes C's runner. |
| **T**, consumer | The task that needs B, built against a stub that passes C's runner. Label `soft-blocked`. |
| **S**, swap | Replaces T's stub with the real B. Label `stub`, parent the consumer's epic. |

## The edges

`bd dep add X Y` means X depends on Y. With no `--type`, the edge is `blocks`.

| # | Command | Type |
| --- | --- | --- |
| 1 | `bd dep add T C` | hard |
| 2 | `bd dep add B C` | hard |
| 3 | `bd dep add S B` (or the bead that delivers the change S needs, not a broad epic) | hard |
| 4 | `bd dep add S T` | hard |
| 5 | `bd dep add T B --type related` (not `bd dep relate`, which writes `relates-to`) | soft |

File the four beads and five edges in one `bd create --graph` plan (see GRAPH PLAN SCHEMA in [ledger.md](ledger.md)). The dry run reports `would create 4 issue(s) and 5 edge(s) (4 parent-child link(s))`.

## Rules

- Stub only against a closed contract bead (edge 1). Without a contract, write C first.
- Mark every stub `// STUB(<S-id>): what this fakes` (`#` in Python, TOML, YAML). One marker names one swap bead. `git grep -E 'STUB\([A-Za-z0-9._-]+\)'` finds real markers.
- Wire every stub into C's runner in T's own tests, and import C's shared types. No local copies of contract types.
- When part of a bead's acceptance needs another workstream's feature F, move that part to a new `stub` bead S' with `bd dep add S' F` and `bd dep add S' <original>`, then close the original on the rest.
- After each close of a C, B or T, run `bd ready --label stub` and start the ready swap beads. While CI runs, a review is open or a PR waits in the merge queue, start work from the whole ready set (`bd ready --limit 0`).
- A breaking contract change is a new contract bead C2 with one swap bead per affected stub. Additive changes need the owner's sign-off and regenerated outputs in the same PR.
- When S lands, check that `git grep 'STUB(<S-id>)'` is empty, close S, and `bd label remove T soft-blocked`.

## Release gate

- `bd list --label stub --status open,in_progress,blocked,deferred --limit 0` is empty.
- `git grep -E 'STUB\([A-Za-z0-9._-]+\)'` finds no marker. A closed swap bead can leave one behind.
- Every contract's staleness check passes.

Count open stubs with `bd list ... --limit 0 --json | jq length`; `bd count` misreads a status list (see [pitfalls.md](pitfalls.md)).
