# Beads hygiene

`hygiene.py` (`H` below, `python3 <this skill dir>/hygiene.py`) does the mechanical checks. `ledger-auditor` children judge only the candidates it cannot decide, each with one lens file `references/lens-<lens>.md` (status, stale, closure, hierarchy, deps, metadata, duplicates, spec). Run it from the root of the repository whose ledger you audit, and compare the `store` it prints with the ledger you meant. Before APPLY, the script and the auditors only read.

1. **Intake.** Defaults: all lenses, the open ledger, mode `report`, idle thresholds in_progress 3, blocked 14, open 30 days. `fix` mode proposes writes. Scope and filters (`--under`, `--mine`, `--since`, `--closed-within`, `--label`, `--type`, `--status`, `--priority`, `--assignee`, `--text`) are in `H scan --help`. Ask only for settings the request leaves open. An agent caller's brief names lenses, scope and mode; if it omits one, return `NEEDS-INTAKE`.
2. **Sync.** `bd dolt pull` when the ledger has a remote. If it still fails, pass `--stale-read` to the scan; the run then only reports.
3. **Scan.** `H scan [filters] [--lenses ...] [--spec ...]` prints the run directory, the store, counts per lens and a `spawn` plan.
4. **Fan-out.** Start one `ledger-auditor` per `spawn` entry, in parallel, with the run directory, the store, the lens, the shard index and the lens reference path, and ask for the findings JSON only. Set the tier's model explicitly and `output` to the entry's `findings_file`.
5. **Merge.** `H merge --run-dir DIR` writes `report.md` and `proposed.json` and lists unjudged candidates. If an auditor's file holds no findings JSON, run it once more, then report its candidates as unjudged.
6. **Report.** Show `report.md`, verdict first. In `report` mode, stop.
7. **Approve** (`fix` mode). Ask once per lens that has fixes, with the count and fids; the user may exclude single fids.
8. **Apply**, in this session only, as the single writer: `bd dolt pull`; `H render --run-dir DIR --approve <lenses|all> [--exclude fid,...]` (exit 2 means it left out a changed or invalid fix: show `changed_since_scan` and `rejected` and ask again); `bd batch -f DIR/proposed.batch`; each argv in `commands.json` as its own command; `bd dolt push`. When the batch fails it rolls back; report it and retry only lines the user approves.

Delete the run directory (`<git-common-dir>/agent-scratch/beads-hygiene/<run-id>/`) after APPLY or when the user declines.

Judge closures under [evidence.md](evidence.md). Pass filters to the script; never filter `bd list` by hand. Read [pitfalls.md](pitfalls.md) when the scan reads an unexpected store or a check finds nothing you expected.
