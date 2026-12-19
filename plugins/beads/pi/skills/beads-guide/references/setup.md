# DETECT
When `bd where` exits 0, Beads exists in this project: skip initialization. Otherwise run `git ls-remote origin refs/dolt/data`. When the output is non-empty the ledger exists remotely: run `bd bootstrap --yes`, never `bd init`. If `bd` warns that `.beads` has permissions 0750, run `chmod 700 .beads`.

# NEW LEDGER
Confirm git `origin` exists first (`git remote -v`); when it is absent, add the code repository's URL.

Run `BD_NON_INTERACTIVE=1 bd init --init-if-missing --skip-hooks --skip-agents`. The prefix defaults to the directory name; add `--prefix PREFIX` only when the user names one. `--skip-hooks` stops `bd` from copying hook binaries into `.beads/hooks/` and pointing `core.hooksPath` there. `--skip-agents` stops it writing `AGENTS.md`, `CLAUDE.md` and `.agents`/`.codex`/`.cursor` files.

`bd init` commits `.beads/{.gitignore,README.md,config.yaml,metadata.json}` and `.gitignore` on the current branch, so run it on the branch that carries the setup change. Ignore the `Git upstream not configured` hint; it is a fork hint, not ledger sync.

Then run `bd config set events-journal true` (it writes `.beads/config.yaml`; commit it). In the generated `.beads/README.md`, replace the `bd update ID --status done` example with `bd close ID --reason "REASON"`.

# REMOTE
`bd dolt remote list` must show `origin git+https://github.com/OWNER/REPO.git` (or git+ssh / git+file). When it prints `No remotes configured.`, run `bd dolt remote add origin git+https://github.com/OWNER/REPO.git`, using the code repository. The ledger lives under `refs/dolt/data`, apart from branches. Never re-add an existing name: `bd dolt remote add` silently replaces it. When the code host cannot store Dolt refs, keep the ledger in a separate planning repo and initialise or clone it with the steps here; its remote owns `refs/dolt/data`. Point `BEADS_DIR` at it (`BEADS_DIR=/path/.beads bd ...`) and check `bd where` before you write.

# SHARED LEDGER
When several machines write through one Dolt remote, use an https remote (`bd dolt remote remove origin`, then `bd dolt remote add origin git+https://...`; the remove comes first so the add does not silently replace it) and run `bd dolt pull` to confirm the machine authenticates. Export `BEADS_NODE_ID=<label>` per machine in its shell profile, never in `.beads/config.yaml`, so `bd reclaim` skips leases another machine granted. Join a machine with `bd bootstrap --yes`.

# FIRST PUSH AND PROOF
`bd dolt push` must print `Push complete.`, and `git ls-remote origin refs/dolt/data` must return output. `bd dolt push` can exit 0 and push nothing when no remote exists; exit status is not proof.

# SYNC AND BACKUP
Keep `export.auto` at its default (off) and never commit `.beads/issues.jsonl`: JSONL is an export, not the ledger. Sync only with `bd dolt push` and `bd dolt pull`. For off-machine recovery run `bd backup init <path>` once, then `bd backup sync`; restore with `bd backup restore`.

# VERIFY
Run `bd where`, `bd dolt status`, `bd dolt remote list` and `bd config get events-journal` (prints `true`). When a repository already has `core.hooksPath` set to `.beads/hooks`, run `git config --local --unset core.hooksPath`, delete `.beads/hooks/` and add it to `.gitignore`.

# NEVER
Without explicit user direction, never use `bd init --reinit-local`, `--force`, `--discard-remote`, `--destroy-token` or `--from-jsonl`. Never use `--server`, `bd dolt start` or any Dolt server. Never use `bd github`, `bd jira`, `bd linear`, `bd ado` or `bd federation` for ledger sync; they mirror issues to external trackers.

For anything else, read `bd COMMAND --help`. Do not browse top-level `bd --help`.
