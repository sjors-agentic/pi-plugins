# Beads preflight

Read-only readiness checks. Run them before ledger work in a session, or when asked for a beads preflight. Worktrunk readiness is `worktrunk-worktrees`, not this.

1. Call the `beads_preflight` tool (parameters `only`, `include_slow`, `timeout`, `apply` match the flags below), or run `python3 <skill base directory>/preflight.py --json` with the repository as `workdir`.
2. Read the JSON. `ok` is `true` when no check has `status: "fail"`; `warn` and `skip` do not clear it. Each check has a stable `id`, a status, a detail and an optional exact `fix` command. Run the `fix` text; it is the remedy.
3. `--only ID[,ID...]` selects checks. `--timeout SECONDS` overrides the 60-second per-`bd` timeout (a cold store takes 30-50 seconds to open); a timeout is a `warn`, except `store-reachable`, which fails. `--apply` only prints that no check has an automatic fix.
4. `no-stale-lease-on-open-work` is skipped unless you pass `--include-slow` or select it with `--only`.

Remedies the `fix` field does not carry: for `no beads database found`, run `bd bootstrap --yes` when `git ls-remote origin refs/dolt/data` finds Dolt data, else follow [setup.md](setup.md). In a main session `actor-identity` is fixed with `export BEADS_ACTOR='your-name'`. The script never runs `bd unclaim` or any sync command.
