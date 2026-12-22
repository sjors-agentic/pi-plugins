# delivery

Lands pull requests with proof, cleans up after them, and ships the `orchestrator`
agent that fans work out to subagents.

The earlier Oh My Pi `delivery` plugin also had a hygiene report
(`delivery_hygiene_report`) and a `worktree-reaper` agent. Neither exists here: use
`git worktree list` for an inventory. A receipt for a branch whose worktree still
exists means `delivery_cleanup` has not run yet (or `delivery_land` could not finish it).

## Install

```sh
pi install npm:@srobroek/pi-delivery
```

The `orchestrator` agent needs `pi-subagents`; its web tools need `pi-web-access`.

## Tools

| Tool | What it does |
| --- | --- |
| `delivery_land` | Proves a pull or merge request landed (merging it at most once) and writes one landing receipt. |
| `delivery_cleanup` | Removes the receipt's worktree and local branch after proving the landing and the bead close-out, then writes a continuation receipt. |
| `delivery_approve` | Approves one later merge ahead of time, for a run with no person at the terminal (see [Confirmation](#confirmation)). |

`delivery_land` and `delivery_cleanup` take a JSON Schema input and declare an output schema. The pi adapter
returns the full typed output in the result's `structuredContent` and the same
fields without the full receipt (which lives on disk) in `details`. Both land and
cleanup honour cancellation: an interrupt ends the running `git`, `gh`
or `glab` command. `delivery_cleanup` stops honouring it once `git worktree remove`
starts, so a removal is never left half done.

### delivery_land

Inputs: `pr`, and when needed `merge_method` (`squash` by default, `merge`,
`rebase`), `repo`, `repoPath`, `remote`, `expectHeadSha`, `worktree`, `beadId`,
`setupAutoDelete`, `requireApproval`, `requireGreenChecks`, `botCommentsReviewed`, `queueWaitSeconds`.

Requires Git 2.38 or newer: the content proof compares the landed tree with
`git merge-tree --write-tree`. An older or unreadable Git refuses before any merge is issued.

- `expectHeadSha` is required whenever the call would merge. The merge is bound to
  that head (`gh pr merge --match-head-commit`, `glab mr merge --sha`), so a push
  between the read and the merge fails at the forge.
- Before it merges or enqueues (never for an already MERGED request), the call reads every
  comment a bot posted: conversation comments, non-empty review bodies and review threads.
  A bot is a GitHub account with `user.type` `Bot` or a login ending `[bot]` (GraphQL
  `__typename` `Bot`). A GitLab author is a bot when `GET /users/:id` says `bot: true`, or when
  the username is `project_<id>_bot_<hash>` or `group_<id>_bot_<hash>` (a project or group access
  token); a `bot` field inside the discussions is ignored. Each distinct author is looked up once
  per call, four at a time, and the discussions are read again after the lookups so the judged
  snapshot is current. When classification is unavailable (a failed lookup, a `bot` that is not a
  boolean, an author without an id, new authors still appearing after three lookup rounds) the land refuses as
  incomplete. System notes are never a bot's.
  - A review thread with a bot comment (the bot started it or replied in it) must be resolved; the refusal lists the unresolved ones by URL and names the bot comments.
  - A conversation comment or review body (a GitLab note) cannot be resolved, so the refusal
    lists each with a token `<kind>:<id>:<digest>`, its author, URL, update time and the first
    200 characters of its body. The digest is the first 12 hex characters of the SHA-256 of the
    body as the forge returned it, so an edit in place (a sticky CodSpeed comment) needs a new
    token. Read each comment in full, fix or reply to what is actionable, and pass the tokens
    in `botCommentsReviewed`. Tokens for comments that no longer exist are ignored.
  - The reads page through every result (GitHub REST `issues/<n>/comments` and
    `pulls/<n>/reviews`, GraphQL `reviewThreads`; GitLab `merge_requests/<n>/discussions`). The
    call reads them again right before the merge or the enqueue, after any confirmation, so a
    comment that appears or changes in between blocks it. A read that fails or is incomplete
    refuses. On GitLab a discussion is a resolvable thread when its notes carry `resolvable` and
    `resolved`; a bot's note in any other discussion needs a token.
  - This is a guard against landing without reading, not against a caller who passes tokens unread.
- `worktree` is recorded for cleanup, and its HEAD must be the PR head. Without
  it, the linked worktree that has the PR's branch checked out at the PR head is
  recorded; if none does, no worktree is recorded.
- `repo` selects, among the session repository's own remotes, the one whose URL
  names `repo`; it must still match that remote.
- A pull request of another repository needs `repo` (`<owner>/<name>`) and a local
  clone of it: `repoPath` (any checkout) or a `worktree` of that repository.
  - The tool runs in that clone's checkout root, not the session directory.
  - It refuses unless one of the clone's own remotes names `repo`.
  - The bead ledger and every other check read that clone. The tool writes the receipt
    under the clone's repository key and canonical root.
  - The cleanup after such a landing uses that repository's own removal lock, which lives
    under its git common directory. `next` scopes the bead close-out commands to the clone and ends with
    `delivery_cleanup repo=<owner>/<name> repoPath=<root>`.
  - Name only clones you control. The tool trusts the clone like the session directory.
  - With no `repo`, or the session's own, a `worktree` must belong to the session
    repository. Any other `worktree` fails before Git runs in it.
  Local reads also run with `GIT_NO_LAZY_FETCH=1` and `log.showSignature=false`.
  The network operations are the explicit fetch of the landed commits and the check
  that the remote branch is gone. On GitHub the tool reads both branch refs (the head
  branch's absence and the base branch's tip) through the GraphQL API with your `gh`
  login. It fetches the commits over HTTPS from `https://github.com/<owner>/<repo>.git`,
  with `gh auth git-credential` as the only credential helper. The fetch runs as a
  throwaway bare repository whose only config is its own two `core` lines, and it writes
  into the session repository's object directory. No SSH runs, and no checkout, home or
  system `http.*`, `credential.*` or `url.*` setting reaches the request that carries
  your token. On GitLab both use the selected remote's own transport
  (`git ls-remote` and `git fetch`, with plain `ssh` on SSH remotes). A `worktree` that
  passes the ownership check is pinned (`GIT_DIR`, `GIT_WORK_TREE`, `GIT_COMMON_DIR`), so Git does
  not rediscover it through a `.git` marker that changes afterwards.
- `requireApproval` reads the approval from the PR. On GitHub that is an
  `APPROVED` review whose commit is the head. If reviewer and author share one
  account, it can instead be a comment by that account whose first line is
  `VERDICT: APPROVE` and whose body names the head SHA. On GitLab the approvals
  API must report `approved: true` at the head. GitLab does not tie an approval
  to a commit, so an autopilot run does not count a GitLab approval as verified.
- `requireGreenChecks` requires every check run and commit status on the head commit
  to pass (or be skipped), with at least one present. On GitHub they are read by
  commit SHA, not by PR number, so a push after the head was bound changes nothing.
  On GitLab the head pipeline must have succeeded on the head.
- A squash uses the PR title as the commit subject.
- Merge queues need a paid GitHub plan or a public repository. On a private repository
  whose plan has none, the rules read fails with `(HTTP 403)` and "Upgrade to GitHub Pro or
  make this repository public to enable this feature"; the tool then takes that as "no
  merge queue possible", lands directly through the proofs below, and records the plan gate
  in the receipt notes. Any other failed rules read, including a 403 with another message,
  still refuses.
- A GitHub base branch with a merge queue (an active `merge_queue` rule, read from
  `GET /repos/{owner}/{repo}/rules/branches/{branch}`) takes no direct merge. The tool
  checks approval and checks as above, then enqueues the reviewed head with the
  `enqueuePullRequest` mutation and `expectedHeadOid`, so GitHub refuses a head that is
  not `expectHeadSha`. It never runs a direct merge or auto-merge there. It polls the
  pull request's `mergeQueueEntry` (5 s, doubling to 60 s) for up to `queueWaitSeconds`
  (default 600, at most 3600).
  - Merged: the tool re-reads the PR, requires the same head and base, and proves the
    merge commit GitHub names (`mergeCommit`) by shape and by base containment (the
    compare API must report it in the base branch's history). The queue builds on its own
    integration branch, so the shape is judged per the queue's method (`merge_method`
    must be omitted or match it): squash is one parent, any parent (a grouped entry
    follows its predecessor); merge is two parents with the reviewed head an ancestor
    (not necessarily the second parent); rebase is ordered `git patch-id --stable`
    equivalence. Then it writes the receipt. The queue entry's `headCommit` is the
    integration commit and is never compared with the reviewed head.
  - Every queue read must be for the authorized repository, PR number and base, and the
    enqueue only follows a read whose `headRefOid` is `expectHeadSha`.
  - Still queued when the wait ends: the result is `ok: false, queued: true`, which is
    not final. Call again with the same inputs; an entry for that head is waited on and
    not enqueued twice, and a PR that has merged is proved as usual. A small
    `pending-queue-<pr>-<head>.json` record next to the receipts remembers the enqueue.
    The tool writes it before it sends the mutation, to a temporary file that it then
    links into place, so it never replaces a record another call made. GitHub may queue
    the PR even when the answer is lost (a timeout, an exit without GraphQL errors, an
    unreadable reply), so the record stays then. A resumed
    call that finds no entry refuses as removed and does not enqueue again. It clears
    the record, so the next call decides afresh. A GraphQL rejection clears the record
    at once. That decision and the enqueue run under a per-head `.lock` file, and the call
    reads the queue again once it holds the lock, so an entry another call made in the
    meantime is waited on, not taken for a removal. A call that overlaps another call's
    enqueue refuses and leaves its record alone. Each record carries a generation, and a
    call deletes a record only under the lock and only while it still carries the
    generation that call wrote or read, so an older call never deletes a newer enqueue's
    record. A queue that merged the PR before this call saw an entry also gets a record,
    written before the proof, so a retry after a failed proof still judges the queue's
    shape. No call removes another call's lock; a lock an interrupted call left is named
    in the refusal, to delete after checking the queue.
  - A record that exists but does not parse, or that names another landing, refuses.
    The tool never reads it as "never enqueued". Check the queue on GitHub, delete the
    file the refusal names, and call again.
  - A call that finds the PR already MERGED takes the queue's method from the record.
    After the receipt is written, it takes the method from that validated receipt. A
    re-proof (to record a worktree, say) then uses the queue's proof again.
  - Removed from the queue (failed checks, conflict, closed) or a changed head: refused,
    with no other merge attempted.
  - A failed rules read, or a rules response with a malformed element, refuses, because a
    direct merge into a queue branch would enqueue the PR on its own. A 404 counts as no
    rule only when the repository itself reads back. A branch without a queue rule is
    merged directly, as before.
- After the merge the tool reads the PR again and fetches the landed commits by id
  (falling back to the base branch, with three attempts over about 7 seconds). It
  then checks the commit shape for the method:
  - squash: one parent;
  - merge: two parents, with the reviewed head second;
  - rebase: ordered `git patch-id --stable` equivalence with the reviewed commits.
  The landed commit must also be in the history of the base branch tip, which the tool
  reads (through the API on GitHub, with `git ls-remote` on GitLab) and fetches by id.
  Its tree must equal the reviewed head
  merged onto its first parent, or for a rebase onto the commit the chain starts from.
  These checks run for direct merges, queue landings, resumed
  calls and already-MERGED PRs alike. An already-MERGED PR names no method, so one
  parent passes as a squash or, if that fails, as a rebase chain proved by patch id.
- The tool never writes the Beads ledger. When the receipt's `beads.ledgerActive`
  is true, `next` lists the `bd update` / `bd close` commands to run, children
  first, before `delivery_cleanup`.
- `delivery_land` never runs cleanup: the result's `next` ends with `delivery_cleanup`.
- **One remover per worktree.** Every removal delivery makes runs under an on-disk lock in the
  repository's git common directory (`<common>/opencode/locks/<sha1 of the directory>.lock`, a
  leased, token-owned file with a steal lock, `lib/src/lease-lock.ts`), because two pi sessions can
  clean the same worktree at once. The reads that prove the target (its identity, the PR read from
  inside it, a clean tree, a pushed tip) run first without the lock. The removal section runs under
  it and proves them again. A refusal is read again under the same lock, so it is never the sight of
  another remover's removal part-way: a half-deleted tree would read as dirty. A second remover
  waits for the lock and is refused when it cannot take it.
- If the forge accepted the merge but a later step refused, the result has
  `mergeIssued: true` and no receipt. Run the tool again with the same inputs: it
  sees the PR as MERGED, merges nothing, and writes the receipt.

Supported forges: `github.com` (including `ssh.github.com`), `gitlab.com`
(`altssh.gitlab.com`) and self-hosted GitLab at `gitlab.example.com`
(`ssh.gitlab.example.com`). Any other self-hosted GitLab is refused as
`repo.forge "unknown"` unless it is named in the `gitlabHosts` option: a list of bare host
names, for example `["gitlab.example.org"]`. A listed host is GitLab on its own name and on
its `ssh.` name, and its API is addressed at the name itself. Land and cleanup read the same
list. Entries that are not bare host names are ignored, which leaves their remotes refused.

### delivery_cleanup

Inputs: `receipt`, `pr`, `branch`, `worktree`, `remote` and `repo`. Any input you pass must
match the selected receipt. Without `receipt`, the tool picks the receipt by `pr`,
`branch` or `worktree`. When two or more landings are open in one repository it also
reads the named worktree's HEAD, matching the receipt's reviewed head OID first and
its branch name second. It never falls back to the newest receipt: with no match, or
more than one, it refuses and lists each candidate's PR, branch and receipt path.
With no input at all it picks the only uncleaned landing, or refuses and lists them.

Given only `repo`, it looks at that repository's landings alone. It picks the only uncleaned
one, else the only cleaned one, so an open landing in another repository does not hide it.

A receipt or worktree of another repository named without `repo` fails before any Git
command runs in it. A `repo` of another repository is accepted once a remote of the
clone you name with `repoPath` or `worktree` is shown to name `repo`: the cleanup then
runs in that clone, under that repository's removal lock, and
reads its bead ledger. The call is
`delivery_cleanup repo=<owner>/<name> repoPath=<clone>` (or `worktree=<its worktree>`).

Before it removes the worktree, cleanup asks the operating system which processes still use it. A
process started in the background from pi's bash tool survives the call (reparented to pid 1), and
`git worktree remove` deletes a tree whose only extra files are gitignored even while such a process
runs there. A process with its working directory in the worktree, or a file open there, refuses the
removal (`worktree.busy`). Linux reads `/proc` for every process except the cleanup process itself,
within 200,000 entries and 20 seconds; macOS runs `lsof`, ignoring the cleanup process; `lsof` shows only
processes the user may inspect, so another user's processes are not seen. A probe that cannot answer, or
runs past its budget, also defers the removal. Limits on Linux:

- The scan reads each process's `cwd` and `fd` once, the thread-group leader's view, which the threads
  of a process share in practice. It reads the tasks one by one only when that view is gone (`ENOENT` or
  `ESRCH`: a zombie leader whose threads still run), at the start or when the leader's `/proc/<pid>/stat`, read after its descriptors, shows a zombie or a leader that has begun exiting (`PF_EXITING`), whose cwd can still be readable while its fd listing already ended. A worker thread that unshared its working directory
  or descriptor table (`unshare(CLONE_FS)` or `unshare(CLONE_FILES)`) is therefore not seen. That is an
  accepted gap, like a non-dumpable process.
- It reads `cwd` and `fd` first and checks the owner only when a read fails unexpectedly, so a process of
  another user that it can read still blocks the removal.
- A process of your user whose `cwd` or `fd` read is denied (`EACCES`, as for non-dumpable `ssh-agent` and
  `gpg-agent`) is skipped, and a readable `cwd` outside the worktree does not rule out an open file there.
  When the cleanup goes on, the result notes how many such processes there were, with at most ten pids, so
  a process like that which uses the worktree may not be seen.
- A denied `task` listing (read only in the zombie-leader case) of a process of your user makes the probe
  unknown, and the removal refuses.
- Processes that only hold a path in memory are not seen.

A `repo` also narrows the receipt in the session's own repository: it must equal the
receipt's `repo.nameWithOwner`, whether the receipt is named by `receipt`, `pr`, `branch`
or `worktree`, or found by `repo` alone. A clone with two remotes (an `upstream` for A and
an `origin` for B) therefore refuses to clean B's receipt when asked for A.

The receipt's beads are read with `bd show` run at the verified repository root, with
`BEADS_DIR`, `BEADS_DB`, `BD_DB`, `BD_SOCKET`, `BEADS_DOLT_SHARED_SERVER` and
`HARNESS_BEADS_PIN` removed from its environment. Sessions started before the upgrade keep
the old marker until restarted. A ledger the session pinned never decides whether the
target's beads are closed.

A listed worktree is also checked first: its `.git` must be a
regular file (never a symlink or FIFO, read with bounded no-follow reads) naming a
directory under this repository's `worktrees/` whose `commondir` is this repository. The values are read as Git reads them: `gitdir: `
is stripped exactly (a leading blank makes the path relative), `..` is resolved through
symlinks, and a blank-prefixed `commondir` is a relative name. Once verified, every Git
command in that worktree, and in the worktree the removal runs from, is pinned with
`GIT_DIR`, `GIT_WORK_TREE` and `GIT_COMMON_DIR`, so a marker swapped after the check
cannot redirect it. They also run with `core.fsmonitor=false`,
`core.hooksPath=/dev/null` and `--no-optional-locks`. `git worktree remove` itself
re-reads the target's marker; the re-verification just before it narrows that window
but cannot close it.

The tool refuses in these cases:

- it was called from inside the worktree it would remove;
- the worktree is not a live, listed, non-symlink linked worktree;
- the worktree's HEAD is not the receipt's reviewed head (its branch may have another
  name, or none);
- the tree is dirty, an operation is in progress, or a stash exists on the receipt's
  branch or on the branch the worktree sits on;
- the branch is ahead of its upstream;
- the PR, read from the receipt's own remote, is not MERGED at the recorded head,
  base and merge commit;
- on an active ledger, a receipt bead is not closed with `metadata.merge_sha`
  equal to the merge.

A refusal means that the call removed nothing. After the removal command runs, the call
does not refuse. It succeeds and lists what it removed (`removed`) and what it could not
finish or prove (`skipped`). Examples are a branch that Git could not delete, or a
worktree that reappeared at the path.

A removal that stops part-way reports `partlyRemoved: true` and the headline "removal
attempted, partly removed, unverified", with nothing in `removed`. Examples are a file
Git cannot delete, or a kill at the time bound. `git worktree remove` only deletes. A
failed removal counts as stopped part-way only when it left one of these signs:

- a deleted tracked file in `git status`;
- a `.git` marker that does not bind the tree to its admin directory;
- a status that cannot be read, or a missing registration;
- a command that ended with no exit status.

Such a call keeps the local branch and the landing receipt, which stays the receipt of
record. Delivery's own retry tells the session once, keeps the landing record and does
not retry it.

A failed removal without such a sign stays a refusal. A tree that changed after the last
proof is why Git refused it, for example an untracked file or an edit. The refusal then
lists the changed paths and says to save them.

Git's refusal at its clean check ("contains modified or untracked files") is a refusal
too, even when the status shows deleted files. Git makes that check before it deletes
anything, so those deletions come from another process. Git runs the removal in the C
locale, so its message is the English one. Any other message falls back to the signs above.

Every unverified or partly removed result names the path to inspect and says to save any
changes there. No result of a failed removal or branch deletion names a command that
forces a deletion. It quotes the command that ran (`git worktree remove`, `git branch -d`),
which never forces. Git runs those two calls in the C locale, and the result quotes only
the first line of its message, without the hint ("use --force to delete it",
"remove -f -f", "branch -D"). The expected outcome reads "exit 0".

A deleted file in the status may be the user's own work. The status does not list ignored
files either. So no status proves that what is left belongs to the interrupted removal.

A tree whose only changes are deleted tracked files is a removal that is running or
stopped part-way. The cause can be another process that takes no delivery lock, such as
another tool such as `wt remove`. It can also be an earlier cleanup
that failed. The refusal says so, names the path to inspect and says to save any changes.

Cleanup deletes the receipt's branch ref only while it still points at the reviewed
head. It leaves a ref that is gone or points elsewhere, and it keeps the differently
named branch a worktree sits on. The result lists what it removed (`removed`) and
what it left (`skipped`).

Cleanup treats a worktree that is already gone as done, whether an earlier cleanup
finished, another remover took it during this call's checks, or someone removed
it by hand. The call succeeds with `alreadyCleaned: true`,
changes nothing and writes no receipt. If a worktree or directory has reappeared at the
recorded path since, cleanup refuses instead: it reports the path and the worktree's
HEAD, and removes nothing.

A branch with no upstream (for example, the forge deleted it on merge and a fetch
pruned it) counts as pushed. Its HEAD has already been checked against the merged
PR's `headRefOid`. The receipt records this as `proof.evidence.pushed: "pr-head"`.

Removal never forces. It uses `git worktree remove` and `git branch -d`, never `-D`.

## Receipts

Receipts are JSON files under `~/.omp/receipts/<repo-key>/<receiptId>.json`, in the
directory, file name, schema (`omp.receipt.landing` v1) and repository key that the Oh My
Pi delivery plugin used, so receipts that plugin wrote stay readable.
`delivery.receipt.landing` is accepted on read as well. To use a different root, set
`DELIVERY_RECEIPTS_DIR`. `PI_CODING_AGENT_DIR` is not read. A directory scan reads at most
1000 receipts per repository.

Both tools read `gitlabHosts` and `confirm` from the `delivery` key of the user
`settings.json`: `~/.pi/agent/settings.json`, or the one under `PI_CODING_AGENT_DIR`.

## Confirmation

- Before `delivery_land` writes to the forge, it asks the user to confirm. A write is
  a merge or `setupAutoDelete`. The dialog names the request, the head and the method.
  Only pi's terminal UI can answer it. In a session without a UI (`pi -p`), the call is
  refused and nothing is written. An RPC session, which is how pi-subagents runs a
  subagent, is refused too, because a program may answer an RPC dialog. Proof of an
  already MERGED request writes only the local receipt and asks nothing.
- `delivery_approve` approves one later merge ahead of time, for a run with no person
  at the terminal. It asks in pi's terminal UI and is refused in any other mode. The
  grant names these:
  - the forge host and the PR
  - the exact head
  - the merge method

  One `delivery_land` in the same pi process uses it instead of asking. The grant lives
  only in that process's memory, so a subagent cannot create or reuse one. It expires
  after `ttlMinutes`: 60 by default, at most 1440. A refused land that wrote nothing to
  the forge leaves the grant for a retry.
  The terminal UI is a transport, not proof of a person. A process that starts its own
  `pi` in a terminal it controls can approve there, as it could confirm a land there,
  and a child with a shell can run `gh pr merge` itself. The grant keeps a subagent
  from using the lead's approvals. It is no sandbox.
- A running autopilot run answers before the dialog, on the pi process's event bus.
  It skips the dialog only under `--allow merge`, typed by the user on the
  `/autopilot` command line in this session's terminal UI. It also needs the land
  to have read an approval and green checks for the head from the forge. A failed read
  refuses the land before delivery asks autopilot. Autopilot refuses any other land in a
  run without a dialog, and journals it as a blocker. Inside a run that answer comes
  first: `"delivery": {"confirm": false}` and a `delivery_approve` grant do not get a
  write past it. With no run armed, delivery asks the user as before, and both
  exemptions work as before.
- The bus threat model: the threat is out of process, a subagent's shell or an RPC
  client. Neither can emit or listen on the in-process bus. Every other listener on it
  is an extension the user installed. Such an extension could already run
  `gh pr merge` itself, so a spoofed reply from one escalates nothing. Delivery
  therefore builds no authority beyond the bus. It still binds each reply to its
  request with a fresh nonce. The reply echoes these values:
  - the nonce
  - the session id
  - `owner/repo#n@sha`

  A reply that does not match exactly refuses the land, and so does a second reply.
  An allow also reports the id of the run that granted it, and an allow without one
  refuses the land. Delivery has no run id of its own to compare, so it does not match
  the id.
- Same-user processes are out of scope. An agent shell that drives the terminal UI
  through Herdr pane controls runs as the user. So does a shell that writes
  autopilot's run store. Such a process can already run `gh pr merge` with the user's
  credentials. Neither the terminal UI check nor the run store is meant to stop it.
- `"delivery": {"confirm": false}` in the user `settings.json` skips the dialog, the
  grant and the refusal outside an autopilot run. With it, every such land writes
  unasked, also from a subagent.
- No cleanup runs after a land, and nothing retries one. Call `delivery_cleanup` while
  `next` lists it.
- `delivery_cleanup` cleans up the session's repository, or another repository's clone
  named by `repo` with `repoPath` or a `worktree` of it. It refuses a receipt or worktree
  of another repository named without `repo`. It calls no UI, so a session without a UI
  runs it the same way.
- `delivery_land` can land a PR of another repository through `repoPath` or a
  `worktree` of that repository. Clean up that landing with the `delivery_cleanup repo=... repoPath=...`
  call its `next` lists.

## Agent

The package ships one agent, `orchestrator`, for pi-subagents. Its source is
`common/agents/orchestrator.pi.md`. It needs `pi-subagents`, and its web tools need
`pi-web-access`.

- It asks the lead for decisions through `contact_supervisor`.
- It may launch these agents: `coder`, `mechanic`, `researcher`, `scout`, `debug`,
  `code-reviewer` and `pr-reviewer`. They come from other plugins
  ([`agent-coder`](https://github.com/sjors-agentic/pi-plugins/blob/main/plugins/agent-coder/README.md), [`agent-mechanic`](https://github.com/sjors-agentic/pi-plugins/blob/main/plugins/agent-mechanic/README.md),
  [`agent-researcher`](https://github.com/sjors-agentic/pi-plugins/blob/main/plugins/agent-researcher/README.md), [`agent-reviewer`](https://github.com/sjors-agentic/pi-plugins/blob/main/plugins/agent-reviewer/README.md)
  and [`modes`](https://github.com/sjors-agentic/pi-plugins/blob/main/plugins/modes/README.md)), and `scout` from pi-subagents.
- It has neither `delivery_land` nor `delivery_cleanup`. A subagent has no UI, and with
  `"delivery": {"confirm": false}` `delivery_land` would merge there unasked.
- Before landing, it checks with read-only `gh` reads that the PR is ready:
  - an approval at the exact head: the latest review per user, with its `commit_id`
    matched to the head, or, for a self-authored PR, an author comment
    `VERDICT: APPROVE` that names the head
  - every check green at the head
  - a mergeable state
  - a merge method the repository allows
- It hands the exact `delivery_land` inputs and the target clone to the interactive
  session as a progress report.
- The interactive lead then runs `delivery_land` itself and confirms the merge.
- The lead then runs the receipt's bead close-out in the target clone and calls
  `delivery_cleanup` with the exact receipt plus `repo` and `repoPath` (the target
  clone), as `next` lists them; the cleanup runs in that clone.
- It is told never to merge or clean up from the shell: no `gh pr merge`,
  `glab mr merge`, `git worktree remove` or branch deletion. This is a workflow guard,
  not a sandbox. The agent keeps `bash`, so nothing stops such a command except the
  agent following its prompt.

Its model comes from `subagents.agentOverrides.orchestrator.model` in the pi-subagents
settings.

## Skill

`delivery-git-workflow` covers PR shipping, the review-loop owner, squash titles,
external-repository hygiene, merge-method choice, approval artifacts, the
land/close/cleanup order, and Beads linkage. Load it for PR or landing work.

## Works with

This package works with these pi packages. Install them next to it.

| Package | Required | For | Install |
| --- | --- | --- | --- |
| `pi-subagents` | no | the orchestrator agent and its subagent tool | `pi install git:github.com/nicobailon/pi-subagents` |
| `pi-web-access` | yes | the orchestrator's web tools | `pi install npm:pi-web-access` |
