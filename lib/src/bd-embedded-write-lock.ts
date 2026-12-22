/**
 * One writer at a time for an embedded Beads store.
 *
 * Embedded Dolt resolves a PATH, not a host and port, so every process that walks
 * up to the same `.beads` opens the same journal files with its own engine. Two of
 * them writing at once corrupts the journal, so every writer in reach has to take
 * one turn on one file.
 *
 * A plugin-internal `bd` run is this process's own, so `withEmbeddedWriteLock`
 * wraps it directly: acquire, await the run, release in `finally`.
 *
 * A `bd` write that must outlive the calling process runs under
 * `bd-embedded-write-runner`, a process this package owns which acquires the store's
 * lock through `hold`, spawns the real `bd`, awaits its exit, and releases in
 * `finally` and on its own death. The runner IS bd's parent, so the hold begins
 * immediately before the mutation and ends when it settles.
 *
 * What stays process-global is the lock domain itself: the descriptors this process
 * owns and the queue of callers waiting on them, both on {@link Registry}, because a
 * plugin reachable through two load paths is instantiated twice and the copies must
 * share one coordinator.
 */

import { spawnSync } from "node:child_process"
import {
  closeSync,
  existsSync,
  openSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeSync,
} from "node:fs"
import { hostname } from "node:os"
import { dirname, isAbsolute, join, resolve } from "node:path"
import { backoffDelayMs, POLL_MS } from "./backoff.ts"
import {
  type BdInvocation,
  flagEnabled,
  globalValue,
} from "./bd-actor-gate.ts"
import { canonicalPath, isDirectory } from "./beads-ledger.ts"
import { ambientStore, hasProjectFiles, StoreUnresolvedError, strictSessionPinFor } from "./beads-store.ts"
import { readBounded } from "./bounded-read.ts"

/** The hold itself. */
// The lock file names keep the `omp-` prefix on purpose: renaming them would give a session still
// running an older build a different file, and two writers would stop taking turns.
const LOCK_NAME = "omp-embedded-write.lock"
/** Mutual exclusion between waiters that both judged one hold abandoned. */
const STEAL_NAME = "omp-embedded-write-steal.lock"

/**
 * A hold's lease, renewed while its writer is still running.
 *
 * A long fixed age was the wrong instrument. A live pid reports only that the
 * PROCESS exists, so a hold whose release path never ran advertised a live holder
 * and stalled every other writer. A lease that must be renewed inverts that: a hold
 * nobody is refreshing expires on its own, while `bd gc` taking ten minutes keeps
 * its turn because its heartbeat keeps saying so.
 *
 * The lease is several renewals wide on purpose. The heartbeat is an event-loop
 * timer, so it cannot fire while something blocks the loop; every writer this
 * plugin owns therefore spawns bd ASYNCHRONOUSLY, and the margin absorbs whatever
 * brief blocking remains. Three consecutive missed renewals are needed to lapse.
 */
const LEASE_MS = 120_000

/** Renewal cadence, a fraction of the lease so missing one tick cannot expire it. */
const RENEW_MS = 20_000

/**
 * Default wait for a caller acquiring one store when it gives no deadline.
 */
const WAIT_MS = 120_000

/** How long the runner waits for a busy store before refusing; its `--beads-wait-ms` default. */
export const DEFAULT_WRITE_WAIT_MS = 30_000

/** Re-exported from the shared module so existing importers keep working. */
export { backoffDelayMs }

let leaseMs = LEASE_MS
let renewMs = RENEW_MS
let nextToken = 0
let identityForTests: ((pid: number) => string | undefined) | undefined

/** Inject process identity observations; omit to restore the operating-system lookup. */
export function setProcessStartIdentityForTests(identity?: (pid: number) => string | undefined): void {
  identityForTests = identity
}

/**
 * Shorten the lease so a test can outlast it without waiting two minutes.
 * Pass no argument to restore the shipped timing.
 */
export function setLeaseTimingForTests(lease?: number, renew?: number): void {
  leaseMs = lease ?? LEASE_MS
  renewMs = renew ?? RENEW_MS
}

const HOST = hostname().split(".")[0] ?? "localhost"

function pidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/**
 * Return the operating system's start identity for a process. A PID can be
 * reused after a writer exits, so liveness alone is not enough to protect an
 * expired lock. `ps` is available on the supported Unix hosts; an unavailable
 * identity is deliberately treated as unknown by callers.
 */
export function parseLinuxStatStartIdentity(stat: string): string | undefined {
  const close = stat.lastIndexOf(")")
  if (close < 0) return undefined
  const fields = stat
    .slice(close + 2)
    .trim()
    .split(/\s+/u)
  const start = fields[19]
  return start !== undefined && start !== "" ? start : undefined
}

export function processStartIdentity(pid: number): string | undefined {
  if (identityForTests !== undefined) return identityForTests(pid)
  try {
    if (process.platform === "linux") {
      // Linux exposes a monotonic process start tick in field 22 of stat.
      // Read after the final ')' because comm may itself contain ')'.
      const stat = readFileSync(`/proc/${pid}/stat`, "utf8")
      const identity = parseLinuxStatStartIdentity(stat)
      if (identity !== undefined) return identity
    }
    const result = spawnSync("ps", ["-o", "lstart=", "-p", String(pid)], {
      encoding: "utf8",
      timeout: 100,
      stdio: ["ignore", "pipe", "ignore"],
    })
    if (result.error || result.status !== 0) return undefined
    const identity = String(result.stdout ?? "").trim()
    return identity === "" ? undefined : identity
  } catch {
    return undefined
  }
}

/** What a hold records, for the next waiter to judge. */
interface Holder {
  host: string
  pid: number
  /** Whoever took the hold: a runner process, or a named internal writer. */
  owner: string
  /**
   * The `bd` process this hold exists for, once one is running.
   *
   * A hold is judged by whether anyone is still writing, and the holder's own pid
   * does not answer that on its own. A runner killed outright leaves `bd` orphaned
   * and still writing while nothing renews the lease, so a waiter that looked only
   * at the dead holder would take the store from a live mutation. Recording the
   * writer keeps the turn with the process that is actually using it.
   */
  writer?: number
  /** OS start identity paired with {@link writer}; protects against PID reuse. */
  writerStart?: string
  /**
   * Identifies THIS acquisition, not just the process.
   *
   * A renewal has to prove the file is still the hold it took, because a lease can
   * lapse and be taken over legitimately while its owner is stalled. Without a
   * token, a late heartbeat from the old owner would overwrite the new owner's
   * record and two writers would each believe they held the store.
   */
  token: string
  taken: number
  expires: number
}

/** One lock this process owns: the open descriptor, its sharers, its heartbeat. */
interface OwnedLock {
  fd: number
  holders: Map<string, number>
  renew: Timer
  /** The token written into the file, so a renewal can prove the hold is still ours. */
  token: string
  /** The `bd` process this hold is for, once {@link attachWriter} has named it. */
  writer: number | undefined
  /** OS start identity paired with {@link writer}; protects against PID reuse. */
  writerStart: string | undefined
}

/**
 * One caller's place in the line for a lock.
 *
 * Only the ticket at the head of its queue attempts the exclusive create. Without
 * that, every waiter raced every poll and the winner was whoever the scheduler
 * happened to wake, so a caller could be passed over indefinitely while later
 * arrivals took turn after turn.
 */
interface Ticket {
  /** Ends this ticket's current sleep early, when the lock or the queue moved. */
  wake: (() => void) | undefined
}

/**
 * Everything about the lock domain that this OS process mutates.
 *
 * Process-global, for the same reason the sibling extensions key their state on
 * `globalThis`: a plugin reachable through two load paths is instantiated twice, and
 * the copies have to share one coordinator. Every mutable field of the protocol
 * lives here rather than in module scope, because a module-scoped map is per copy:
 * the copy that released would not be the copy that had acquired.
 *
 * `owned` holds the descriptors this process owns, keyed by lock path. Its
 * `holders` count is per owner id, which is what separates the two things that look
 * alike. A second acquisition under the SAME id is a nested writer -- a second
 * plugin copy, or an inner mutation inside an outer one -- and joins the hold. A
 * different id is a concurrent writer and waits.
 *
 * `queues` holds those waiters, in arrival order, keyed by the same lock path.
 */
interface Registry {
  owned: Map<string, OwnedLock>
  queues: Map<string, Ticket[]>
}

/** Never change or version this key: every plugin version in a process must share one lock. */
const REGISTRY_KEY = Symbol.for("com.srobroek.beads.embedded-write-lock.v1")

function registry(): Registry {
  const holder = globalThis as { [REGISTRY_KEY]?: Partial<Registry> }
  const existing = holder[REGISTRY_KEY]
  if (existing !== undefined) {
    // Another plugin version in this process may have created the object. It must keep
    // sharing this key, or two versions would hold one store under two locks, so each
    // field this version needs is backfilled in place instead of replacing the object.
    existing.owned ??= new Map()
    existing.queues ??= new Map()
    return existing as Registry
  }
  const created: Registry = { owned: new Map(), queues: new Map() }
  holder[REGISTRY_KEY] = created
  // A normal exit while a hold is open would otherwise leave the file behind. An
  // abrupt death is covered instead by the lease and the pid check in `abandoned`.
  // Nothing here can throw out of the handler; each step is guarded.
  process.on("exit", () => {
    for (const [lock, held] of created.owned) {
      clearInterval(held.renew)
      try {
        closeSync(held.fd)
      } catch {
        // The fd is gone; the file is what other processes see.
      }
      try {
        withOwnership(lock, held.token, () => unlinkSync(lock))
      } catch {
        // Already taken over or otherwise unavailable; lease recovery remains.
      }
    }
    created.owned.clear()
  })
  return created
}

/**
 * Verbs proven NOT to write, read from each verb's own `bd <verb> --help` on 1.3.1.
 * Rechecked on 1.4.0: every form here left the store's database files unchanged, except one: the first
 * `bd ready` in a freshly initialised store can write the Dolt journal index and manifest once (seen on
 * bd 1.4.0 in some scratch stores; a second reviewer's fresh store changed only a metrics file; every
 * later call, and `list`, `blocked` and `info`, wrote nothing). No verb gained a write flag beyond
 * WRITE_FLAGS. `bd show <id>` still rewrites `.beads/last-touched`, a file outside the database.
 *
 * KNOWN EXCEPTION, kept on purpose: `ready` stays a read. The write happens once per store, and no file
 * check tells the lock whether it already happened: the journal and manifest look the same before and
 * after. Treating `ready` as a write would refuse `bd ready --json | jq ...` in pipelines on every
 * embedded store, which is the most common read an agent runs. The window is the first `bd ready` of a
 * store's life overlapping another writer; no corruption has been seen. Standalone embedded stores are
 * exposed, so beads-guide pitfalls.md tells agents to run the first `bd ready` of a new store while no
 * other writer is active. Verbs new in
 * 1.4.0 (`batch`, `rules`, `recompute-blocked`, `upgrade`, `versions` ...) are absent here, so they lock.
 * Everything absent from this table is treated as a write.
 *
 * The direction is deliberate. A write list has to name every writing verb, and
 * the ones it forgets -- `flatten`, `purge`, `prune`, `compact`, `gc`, `sql`,
 * `dolt push`, `heartbeat`, `unclaim`, `reclaim`, `sync`, `recompute-blocked`,
 * `rename-prefix`, `restore`, `bootstrap`, `doctor`, `events`, `provenance`,
 * `admin`, `migrate`, `conflicts`, `branch`, `vc` -- reach the journal
 * unserialised, which is exactly the failure this lock exists to stop. Forgetting
 * an entry here costs a needless wait instead.
 *
 * A record value means only those subactions are reads; the parent verb's other
 * subactions write. Only subcommands the parent's help lists are here: `bd dep
 * show -b X` is the parent `bd dep <id> --blocks` form, which adds a dependency,
 * and `bd comment <id> [text...]` has no `list` subcommand at all, so `bd comment
 * list` adds a comment to an issue named `list`. Comment grammar is handled
 * separately: only `bd comments <bead-id>`, optionally with its `--json` and
 * `--local-time` display flags, is a read. Every other comment form writes.
 */
const READS: Record<string, true | Record<string, true>> = {
  blocked: true,
  children: true,
  completion: true,
  context: true,
  count: true,
  diff: true,
  export: true,
  "find-duplicates": true,
  graph: true,
  help: true,
  history: true,
  human: true,
  info: true,
  "init-safety": true,
  lint: true,
  list: true,
  memories: true,
  onboard: true,
  orphans: true,
  ping: true,
  preflight: true,
  prime: true,
  query: true,
  quickstart: true,
  ready: true,
  recall: true,
  schema: true,
  search: true,
  show: true,
  stale: true,
  // `bd stats --help` prints the `bd status` help: the same read under its alias.
  stats: true,
  state: true,
  status: true,
  statuses: true,
  types: true,
  version: true,
  where: true,
  config: { get: true, list: true },
  dep: { list: true, tree: true },
  // Verified read-only on bd 1.3.1 and again on 1.4.0: each form below left a scratch embedded store byte-identical.
  backup: { status: true },
  dolt: { status: true, show: true, test: true },
  epic: { status: true },
  federation: { "list-peers": true, status: true },
  formula: { list: true, show: true },
  gate: { list: true, show: true },
  hooks: { list: true },
  kv: { get: true, list: true },
  label: { list: true, "list-all": true },
  mol: { show: true, current: true, progress: true, ready: true, stale: true },
  repo: { list: true },
  swarm: { list: true },
  todo: { list: true },
  vc: { status: true },
  worktree: { info: true, list: true },
}

/** Nested read forms one level below a read subaction: `bd dolt remote list`. */
const NESTED_READS: Record<string, Record<string, Record<string, true>>> = { dolt: { remote: { list: true } } }

/**
 * Flags that turn one of the reads above back into a write, read from each verb's
 * own `--help` on bd 1.3.1 and 1.4.0. `bd orphans --fix` closes issues and `bd preflight
 * --fix` writes too, so a verb being a read is a statement about its bare form.
 */
const WRITE_FLAGS: Record<string, string[]> = {
  orphans: ["--fix", "-f"],
  preflight: ["--fix"],
  ready: ["--claim"],
}

/** A bead id accepted by the plural comment-listing form. */
const BEAD_ID = /^[A-Za-z][A-Za-z0-9]*(?:-[A-Za-z0-9]+)+(?:\.\d+)*$/

/** The display-only flags `bd comments <bead-id>` accepts. */
const COMMENT_LISTING_FLAGS: Record<string, true> = { "--json": true, "--local-time": true }

/**
 * Whether this invocation can write the database.
 *
 * Fails closed on every uncertainty: an argv that produced no invocation at all,
 * an unknown verb, and an unknown subaction of a partly-read verb all count as
 * writes. `--help` and bd's own `--readonly` are the only blanket exemptions, and
 * both are decided by bd rather than guessed at here.
 */
export function writesStore(invocation: BdInvocation | undefined): boolean {
  if (invocation === undefined) return true
  const { verb, args, globals } = invocation
  if (flagEnabled(globals, ["--help", "-h"]) || flagEnabled(args, ["--help", "-h"])) return false
  // `--readonly` makes bd itself block writes, so nothing can reach the journal.
  if (flagEnabled(globals, ["--readonly"])) return false
  if (verb === "comment") return true
  if (verb === "comments") {
    const positional = args.filter((arg) => COMMENT_LISTING_FLAGS[arg] !== true)
    return positional.length !== 1 || !BEAD_ID.test(positional[0] ?? "")
  }
  const rule = READS[verb]
  if (rule === undefined) return true
  const writeFlags = WRITE_FLAGS[verb]
  if (writeFlags !== undefined && flagEnabled(args, writeFlags)) return true
  const positional = args.filter((arg) => !arg.startsWith("-"))
  const subaction = positional[0]
  if (rule === true) return false
  if (subaction === undefined) return true
  const nested = NESTED_READS[verb]?.[subaction]
  if (nested !== undefined) return nested[positional[1] ?? ""] !== true
  return rule[subaction] !== true
}

/**
 * The `.beads` a `bd` run would resolve, given its global flags, directory and
 * environment. `undefined` means the write cannot land in an embedded store here.
 *
 * Every path is canonicalised, so two spellings of one store are one lock domain.
 */
function storeFor(globals: string[], cwd: string, env: NodeJS.ProcessEnv): string | undefined {
  // `undefined` is a definite "no store" (`no_beads_directory`, `--global`, ...). A store bd cannot
  // settle throws StoreUnresolvedError, which must reach the caller: running unlocked would be a guess.
  return canonicalStore(selectedStoreFor(globals, cwd, env))
}

/** {@link storeFor} as the command names it, before symlinks are resolved. */
function selectedStoreFor(globals: string[], cwd: string, env: NodeJS.ProcessEnv): string | undefined {
  if (flagEnabled(globals, ["--global"])) return undefined
  if (globalValue(globals, ["--database"]) !== undefined) return undefined
  const directory = globalValue(globals, ["-C", "--directory"])
  // `--db` is documented as a database PATH, and only a value that is not an
  // the store this write lands in, and ignoring it let those writes escape.
  const db = globalValue(globals, ["--db"])
  const base = directory === undefined ? cwd : absolute(directory, cwd)
  if (db !== undefined) {
    const target = absolute(db, base)
    if (!existsSync(target)) return undefined
    // The value may be the store directory, or a database file inside it.
    return isDirectory(target) ? target : join(target, "..")
  }
  // `bd where` follows BD_DB, but a store-initialising write may use the ambient store instead, so
  // the probe cannot show both land in one store. Only an explicit BEADS_DIR (which the runner pins
  // and which clears BD_DB) is unambiguous.
  if ((env.BD_DB ?? "") !== "" && (directory !== undefined || (env.BEADS_DIR ?? "") === "")) {
    throw new StoreUnresolvedError(
      "the environment sets `BD_DB`, and bd where follows it while a write may use the ambient store; name the store as `BEADS_DIR=<store> bd ...` (or `bd --db <store> ...`), and do not work around this refusal with a wrapper, `eval` or another tool",
    )
  }
  if (directory !== undefined) {
    // The write runs `bd -C <dir>`, which binds the directory before `.beads/.env` selectors load, so the
    // probe must carry the same `-C` or it would follow a BEADS_DIR in that `.env` to another ledger.
    const store = strictSessionPinFor(base, env, undefined, ["-C", base])
    refuseDotenvDb(store, base)
    return store
  }
  // The sibling lifecycle extension pins BEADS_DIR onto every bash call and onto the process, so it is
  // the usual answer. Without it, bd 1.3.1 and 1.4.0 take the `.beads` found from the directory, then BEADS_DB.
  const store = ambientStore(cwd, env, (dir) => strictSessionPinFor(dir, env))
  refuseDotenvDb(store, cwd)
  return store
}

/**
 * bd's dotenv loader takes `BD_DB` or `BEADS_DB` in forms no regex here can track (`KEY: value`,
 * UTF-16) from the reported store, the directory's `.beads` or any ancestor's, after the environment is
 * checked. So the rule is blunt: any candidate `.env` whose bytes, NULs dropped, mention either name,
 * or that cannot be read, refuses the write. Over-refusing is accepted.
 */
function refuseDotenvDb(store: string | undefined, base: string): void {
  const files = new Set<string>()
  if (store !== undefined) files.add(join(store, ".env"))
  for (let dir = resolve(base); ; dir = dirname(dir)) {
    files.add(join(dir, ".beads", ".env"))
    if (dirname(dir) === dir) break
  }
  for (const file of files) {
    if (!existsSync(file)) continue
    let text: string
    try {
      text = Buffer.from(readFileSync(file).filter((byte) => byte !== 0)).toString("latin1")
    } catch {
      text = "BD_DB"
    }
    if (/BD_DB|BEADS_DB/.test(text)) {
      throw new StoreUnresolvedError(
        `${file} mentions BD_DB or BEADS_DB (or cannot be read), so the store of this write is not certain; name the store as \`BEADS_DIR=<store> bd ...\`, and do not work around this refusal with a wrapper, \`eval\` or another tool`,
      )
    }
  }
}

function absolute(path: string, cwd: string): string {
  return isAbsolute(path) ? path : resolve(cwd, path)
}

/**
 * The canonical spelling of a store path: without it two spellings would take two locks on one
 * journal.
 */
function canonicalStore(store: string | undefined): string | undefined {
  return store === undefined ? undefined : canonicalPath(store)
}

function embedded(store: string): boolean {
  let unknown = false
  for (const file of ["metadata.json", "config.yaml"]) {
    const read = readBounded(join(store, file))
    // A carrier that is there but cannot be read safely (a symlink, a FIFO, an oversized
    // file) still marks an embedded store: when in doubt the write is locked, never skipped.
    if (read.kind === "unreadable" || (read.kind === "text" && read.text !== "")) return true
    // A zero-byte carrier says nothing about the mode: bd 1.3.1 could write the YAML without a database
    // (`bd config set`; bd 1.4.0 refuses it) and both versions init one during `bd import`, so the mode is
    // unknown and unknown is locked.
    // Locking a store that turns out to be a server store is harmless.
    if (read.kind === "text") unknown = true
  }
  // Any other store bd would open (its project-file rule, the one bd selects a store by: a `dolt/`
  // left after recovery, a `*.db`) has an unknown mode, and unknown is locked, never skipped.
  return unknown || isDirectory(join(store, "embeddeddolt")) || hasProjectFiles(store)
}

/**
 * The embedded store a plugin-internal `bd` run in `cwd` writes, when there is one.
 *
 * The same resolution every writer uses, so an internal writer joins the
 * store's one lock domain instead of guarding a second file.
 */
export function embeddedStoreFor(cwd: string, env: NodeJS.ProcessEnv = process.env): string | undefined {
  const store = storeFor([], cwd, env)
  return store !== undefined && embedded(store) ? store : undefined
}

function ageOf(path: string): number {
  try {
    return Date.now() - statSync(path).mtimeMs
  } catch {
    return 0
  }
}

/**
 * Whether something that is not a small regular file sits at a lock path (a FIFO, a
 * symlink to `/dev/zero`, an oversized file). Such a record cannot be read safely, so
 * the lock is never judged from it and never taken over: the write is refused.
 */
function unsafeRecord(path: string): boolean {
  return readBounded(path).kind === "unreadable"
}

function lockHolder(lock: string): string {
  let ageMs = ageOf(lock)
  try {
    const record = readBounded(lock)
    if (record.kind !== "text") throw new Error("unreadable")
    const parsed = JSON.parse(record.text) as Partial<Holder>
    if (typeof parsed.taken === "number") ageMs = Math.max(0, Date.now() - parsed.taken)
    const owner = typeof parsed.owner === "string" && parsed.owner.length > 0 ? parsed.owner : "unknown owner"
    const pid = typeof parsed.pid === "number" ? `pid ${parsed.pid}` : "pid unknown"
    const writer = typeof parsed.writer === "number" ? `, writer pid ${parsed.writer}` : ""
    const host = typeof parsed.host === "string" && parsed.host.length > 0 ? ` on ${parsed.host}` : ""
    return `holder ${owner} (${pid}${writer}${host}), age ${Math.round(ageMs / 1000)}s`
  } catch {
    return `holder record unreadable, age ${Math.round(Math.max(0, ageMs) / 1000)}s`
  }
}

/**
 * Whether an existing hold may be taken over.
 *
 * Three grounds, in the order a waiter can trust them.
 * A live writer whose recorded start identity still matches settles it outright;
 * a reused PID does not. Otherwise a dead holder pid on this host is the fast
 * answer for a process that went away, and an expired lease is the general one:
 * nobody renewed it, so nobody is waiting on the write it guarded. An unreadable
 * or unparseable file, and a hold from a version that recorded no lease, are
 * judged by the lease length alone.
 */
function abandoned(lock: string): boolean {
  const record = readBounded(lock)
  // Absent: released while we were reading it; the next create attempt settles it.
  // Unreadable: not a small regular file, so never taken over (see unsafeRecord).
  if (record.kind !== "text") return false
  const raw = record.text
  let holder: Partial<Holder>
  try {
    holder = JSON.parse(raw) as Partial<Holder>
  } catch {
    return ageOf(lock) > leaseMs
  }
  const local = holder.host === HOST
  if (local && typeof holder.writer === "number") {
    const currentStart = processStartIdentity(holder.writer)
    const sameWriter =
      typeof holder.writerStart !== "string" || currentStart === undefined || currentStart === holder.writerStart
    if (pidAlive(holder.writer) && sameWriter) return false
  }
  if (local && typeof holder.pid === "number" && !pidAlive(holder.pid)) return true
  if (typeof holder.expires === "number") return Date.now() > holder.expires
  // A hold from a version that recorded no lease still has to be recoverable.
  return ageOf(lock) > leaseMs
}

/**
 * Take over a hold whose owner is gone.
 *
 * Under a second lock, and re-reading the hold while under it: two waiters that
 * both judged one hold abandoned would otherwise each unlink it, and the second
 * unlink would delete the FRESH hold the first one had just created.
 *
 * The steal lock is judged the same way as the hold it guards rather than by a
 * fixed few seconds. A stealer slowed past a short deadline is still working, and
 * clearing its turn on age alone reopened the race this lock exists to close.
 */
function takeOverIfAbandoned(lock: string, steal: string): void {
  if (!abandoned(lock)) return
  let fd: number
  try {
    fd = openSync(steal, "wx")
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") return
    if (abandoned(steal)) {
      try {
        unlinkSync(steal)
      } catch {
        // Another waiter cleared it first.
      }
    }
    return
  }
  try {
    writeSync(fd, JSON.stringify(holderNow(`steal-${process.pid}`, `steal-${(nextToken++).toString(36)}`, undefined)))
    if (abandoned(lock)) unlinkSync(lock)
  } catch {
    // The hold went away on its own.
  } finally {
    closeSync(fd)
    try {
      unlinkSync(steal)
    } catch {
      // Cleared as stale by a waiter; harmless.
    }
  }
}

/**
 * Longest owner name written to a lock record. Owners are caller-supplied (a spec start
 * names its spec), and the record must stay far below the bounded reader's 64 KiB cap or
 * `stillOurs` could not recognise the lock to release it. Ownership itself is the token
 * and the in-process registry, so the stored name is only a diagnostic.
 */
const MAX_RECORD_OWNER_CHARS = 256

function holderNow(
  owner: string,
  token: string,
  writer: number | undefined,
  writerStart = writer === undefined ? undefined : processStartIdentity(writer),
): Holder {
  const taken = Date.now()
  return {
    host: HOST,
    pid: process.pid,
    owner: owner.slice(0, MAX_RECORD_OWNER_CHARS),
    token,
    taken,
    expires: taken + leaseMs,
    ...(writer === undefined ? {} : { writer, ...(writerStart === undefined ? {} : { writerStart }) }),
  }
}

/** Whether the file at `lock` still records the hold this process took. */
function stillOurs(lock: string, token: string): boolean {
  try {
    const record = readBounded(lock)
    if (record.kind !== "text") return false
    const holder = JSON.parse(record.text) as Partial<Holder>
    return holder.token === token && holder.pid === process.pid && holder.host === HOST
  } catch {
    return false
  }
}

/** `busy` marks a refusal because a live holder kept the lock past the wait; retrying later can succeed. */
export type Hold = { kind: "held" } | { kind: "failed"; reason: string; busy?: true }

/**
 * Sleep up to `ms`, ending early when this ticket is woken or `signal` aborts.
 *
 * A raw timer with no `ctx` in scope: every callback here is a resolver, so none of
 * them can throw and none can reach `uncaughtException`.
 */
async function pause(ticket: Ticket, ms: number, signal: AbortSignal | undefined): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>()
  const done = (): void => resolve()
  ticket.wake = done
  const timer = setTimeout(done, ms)
  signal?.addEventListener("abort", done, { once: true })
  try {
    await promise
  } finally {
    ticket.wake = undefined
    clearTimeout(timer)
    signal?.removeEventListener("abort", done)
  }
}

/** Let the caller at the head of `lock`'s queue try again now. */
function wakeHead(lock: string): void {
  registry().queues.get(lock)?.[0]?.wake?.()
}

/**
 * Hold `store` for `owner`, waiting in line for whoever has it.
 *
 * `owner` names the writer, and two acquisitions under one name are one writer
 * nested inside itself rather than two competing for the store.
 *
 * Fails closed. A lock error that is not a live hold, a wait that runs out, and an
 * aborted caller all return `failed`: a write that could not be serialised must not
 * proceed, because the damage it risks is the database rather than the one command.
 *
 * `signal` is what makes a wait abandonable. A caller whose work has been cancelled
 * -- its command killed, its session shutting down -- stops waiting at once, leaves
 * the queue, and never acquires afterwards, so the turn it gave up goes to the next
 * caller instead of being taken by a caller nobody is waiting on.
 */
export async function hold(
  store: string,
  owner: string,
  waitMs: number = WAIT_MS,
  signal?: AbortSignal,
): Promise<Hold> {
  const lock = join(store, LOCK_NAME)
  const { owned, queues } = registry()
  const deadline = Date.now() + waitMs
  let attempt = 0
  const queue = queues.get(lock) ?? []
  if (queue.length === 0) queues.set(lock, queue)
  const ticket: Ticket = { wake: undefined }
  queue.push(ticket)
  try {
    while (true) {
      const held = owned.get(lock)
      if (held !== undefined) {
        const nested = held.holders.get(owner)
        // A nested writer joins its own hold rather than queueing behind itself,
        // whichever place in the line its ticket happens to hold.
        if (nested !== undefined) {
          held.holders.set(owner, nested + 1)
          return { kind: "held" }
        }
      } else if (queue[0] === ticket) {
        try {
          // Exclusive create is the whole cross-process guarantee, and nothing
          // between it and the registry write awaits, so it also settles two
          // writers racing inside this process.
          const fd = openSync(lock, "wx")
          const token = `${process.pid}-${Date.now()}-${(nextToken++).toString(36)}`
          writeSync(fd, JSON.stringify(holderNow(owner, token, undefined)))
          // A raw interval in a helper with no `ctx`: the body is fully guarded, so
          // no renewal failure can escape as an uncaughtException, and `release`
          // and the exit handler both clear it.
          const renew = setInterval(() => {
            try {
              renewLease(lock, owner, token)
            } catch {
              // A lease that cannot be renewed simply expires, which is the
              // safe direction: another writer takes over rather than stalls.
            }
          }, renewMs)
          // The heartbeat must not be a reason the process stays alive.
          renew.unref?.()
          owned.set(lock, {
            fd,
            holders: new Map([[owner, 1]]),
            renew,
            token,
            writer: undefined,
            writerStart: undefined,
          })
          return { kind: "held" }
        } catch (error) {
          const code = (error as NodeJS.ErrnoException).code
          if (code !== "EEXIST") {
            return {
              kind: "failed",
              reason: `Beads embedded write lock could not be taken at ${lock} (${code ?? "unknown error"}). The write was refused rather than risk a second writer on the embedded Dolt journal.`,
            }
          }
          const steal = join(store, STEAL_NAME)
          const unsafe = unsafeRecord(lock) ? lock : unsafeRecord(steal) ? steal : undefined
          if (unsafe !== undefined) {
            return {
              kind: "failed",
              reason: `Beads embedded write lock path ${unsafe} is not a small regular file (a FIFO, symlink or oversized file), so its holder cannot be read safely. The write was refused rather than run unlocked. Inspect and remove that path by hand, then retry.`,
            }
          }
          takeOverIfAbandoned(lock, steal)
        }
      }
      // Checked after the attempt, so a caller aborted while its turn was already
      // available still gets the hold it can release, rather than leaving the file
      // created and unowned.
      if (signal?.aborted === true) {
        return {
          kind: "failed",
          reason: `Waiting for the Beads embedded write lock at ${lock} was cancelled before this writer got its turn. Nothing was written.`,
        }
      }
      if (Date.now() >= deadline) {
        const holder = lockHolder(lock)
        const waited = `${Math.round((waitMs / 1000) * 10) / 10}s`
        if (abandoned(lock)) {
          return {
            kind: "failed",
            reason: `Beads embedded write lock at ${lock} stayed held for ${waited}; ${holder}, and that holder looks gone. The write was refused rather than run concurrently. Read the lock file, then remove it once its holder is really gone.`,
          }
        }
        return {
          kind: "failed",
          busy: true,
          reason: `The Beads ledger is busy: other writers held the embedded write lock at ${lock} for ${waited} (${holder}). Nothing was written. Retry the same command, as its own simple command; do not remove the lock.`,
        }
      }
      await pause(ticket, Math.min(backoffDelayMs(attempt++), deadline - Date.now()), signal)
    }
  } finally {
    const index = queue.indexOf(ticket)
    if (index >= 0) queue.splice(index, 1)
    if (queue.length === 0) queues.delete(lock)
    // A ticket that left the head -- acquired, timed out, or abandoned -- promotes
    // the next one, which is still asleep on its poll timer.
    else if (index === 0) queue[0]?.wake?.()
  }
}

type OwnershipResult = "done" | "busy" | "lost"

/** Serialize record replacement and deletion with stale-holder takeover. */
function withOwnership(storeLock: string, token: string, change: () => void): OwnershipResult {
  const steal = join(dirname(storeLock), STEAL_NAME)
  let fd: number
  try {
    fd = openSync(steal, "wx")
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return "busy"
    throw error
  }
  try {
    if (!stillOurs(storeLock, token)) return "lost"
    change()
    return "done"
  } finally {
    closeSync(fd)
    try {
      unlinkSync(steal)
    } catch {
      /* A competing cleanup already removed it. */
    }
  }
}

/**
 * Give up one share of `store`, releasing the lock when it was the last.
 *
 * The next caller in line is woken rather than left to find out on its own poll, so
 * a released store changes hands in arrival order and within one tick.
 */
export function release(store: string, owner: string): void {
  const lock = join(store, LOCK_NAME)
  const owned = registry().owned
  const held = owned.get(lock)
  if (held === undefined) return
  const shares = held.holders.get(owner)
  if (shares === undefined) return
  if (shares > 1) {
    held.holders.set(owner, shares - 1)
    return
  }
  held.holders.delete(owner)
  if (held.holders.size > 0) return
  owned.delete(lock)
  clearInterval(held.renew)
  try {
    closeSync(held.fd)
  } catch {
    // Nothing to do; the file is what other processes see.
  }
  // Serialize the token check and unlink with stale-holder takeover. Without the
  // steal lock, a stalled release could unlink a successor's newly-created hold.
  try {
    withOwnership(lock, held.token, () => unlinkSync(lock))
  } catch {
    // The lease makes a failed cleanup recoverable without risking another owner.
  }
  wakeHead(lock)
}

/**
 * Push this hold's expiry out, so a lease only lapses when nobody is renewing it.
 *
 * Compare-and-set, never a blind write. If this hold's lease lapsed while its
 * writer was stalled, another writer may already own the file legitimately; a
 * blind rewrite would stamp our record over theirs and leave two writers each
 * believing they held the store. Losing the token means we no longer hold it, so
 * the heartbeat stops and the registry entry goes with it.
 */
function renewLease(lock: string, owner: string, token: string): void {
  const owned = registry().owned
  const held = owned.get(lock)
  if (held === undefined || held.token !== token) return
  const result = withOwnership(lock, token, () => {
    const fd = openSync(lock, "w")
    try {
      writeSync(fd, JSON.stringify(holderNow(owner, token, held.writer, held.writerStart)))
    } finally {
      closeSync(fd)
    }
  })
  if (result !== "lost") return
  clearInterval(held.renew)
  owned.delete(lock)
  try {
    closeSync(held.fd)
  } catch {
    /* The descriptor is already gone. */
  }
}

/**
 * Publish the gated child before allowing it to exec `bd`.
 *
 * A short-lived steal lock can transiently occupy the ownership side lock while
 * another writer is releasing or renewing its lease. Retrying that contention is
 * safe while this process still owns the main lock; a lost token remains a refusal.
 */
export async function attachWriter(
  store: string,
  owner: string,
  pid: number,
  waitMs = DEFAULT_WRITE_WAIT_MS,
): Promise<boolean> {
  const lock = join(store, LOCK_NAME)
  const held = registry().owned.get(lock)
  if (held === undefined || !held.holders.has(owner)) return false
  const writerStart = processStartIdentity(pid)
  const deadline = Date.now() + Math.max(0, waitMs)
  while (true) {
    const result = withOwnership(lock, held.token, () => {
      const fd = openSync(lock, "w")
      try {
        writeSync(fd, JSON.stringify(holderNow(owner, held.token, pid, writerStart)))
      } finally {
        closeSync(fd)
      }
    })
    if (result === "done") {
      held.writer = pid
      held.writerStart = writerStart
      return true
    }
    if (result === "lost" || Date.now() >= deadline) return false
    await new Promise<void>((resolve) => setTimeout(resolve, Math.min(POLL_MS, deadline - Date.now())))
  }
}

/**
 * Run `write`, a plugin-internal `bd` mutation, inside the store's lock.
 *
 * `cwd` is the directory the mutation runs in; a store that is not embedded needs no
 * turn and the mutation runs straight away.
 *
 * `write` is AWAITED before the hold is given up. Returning the promise instead
 * would release while the bd process it represents was still running -- the hold
 * would cover spawning the writer rather than the write -- and every internal caller
 * here spawns asynchronously. A synchronous `write` is unaffected: `await` on a plain
 * value resolves immediately, and `value` reaches the caller settled either way. A
 * `write` that rejects releases too, and its rejection propagates.
 *
 * `signal` abandons the wait for a turn; it does not interrupt a `write` that has
 * already started, because a half-applied mutation is worse than a slow one.
 */
export async function withEmbeddedWriteLock<T>(
  cwd: string,
  owner: string,
  write: () => T | PromiseLike<T>,
  env: NodeJS.ProcessEnv = process.env,
  deadline?: number,
  signal?: AbortSignal,
): Promise<{ kind: "done"; value: T } | { kind: "failed"; reason: string }> {
  let store: string | undefined
  try {
    store = embeddedStoreFor(cwd, env)
  } catch (error) {
    // The store is not established: refuse rather than write unlocked.
    if (error instanceof StoreUnresolvedError) return { kind: "failed", reason: `the Beads write lock cannot establish the store: ${error.message}` }
    throw error
  }
  if (store === undefined) return { kind: "done", value: await write() }
  const waitMs = deadline === undefined ? WAIT_MS : Math.max(0, deadline - Date.now())
  const got = await hold(store, owner, waitMs, signal)
  if (got.kind === "failed") return got
  try {
    return { kind: "done", value: await write() }
  } finally {
    release(store, owner)
  }
}

/**
 * Flags of `bd-embedded-write-runner`, the process that holds a store's lock for the life of one
 * `bd` write. The runner's only caller is the trunk-dev flag-cleanup hook, which spawns it by file name.
 */
export const RUNNER_STORE_FLAG = "--beads-store"

/**
 * The store path as the caller named it. The runner re-resolves it just before `bd` starts
 * and refuses the write if it no longer names the checked store.
 */
export const RUNNER_SELECTED_FLAG = "--beads-store-selected"

/** The runner's wait flag, in milliseconds. */
export const RUNNER_WAIT_FLAG = "--beads-wait-ms"
