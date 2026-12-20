/**
 * The on-disk lock that serialises every remover of one repository's worktree.
 *
 * Two pi sessions can clean the same worktree at once, and each loads its own instance of the
 * plugin, so an in-memory lock coordinates nothing between them. The lock lives on disk,
 * repository-scoped:
 *
 *   <common>/opencode/locks/<sha1(dir)>.lock   one lock per worktree
 *
 * The lock is the Beads embedded write lock's protocol (`lease-lock.ts`). A remover takes it around
 * its proofs and again around its removal, so neither sees the other part-way through.
 */

import { createHash } from "node:crypto"
import { mkdirSync, realpathSync } from "node:fs"
import { join, resolve } from "node:path"
import { type LeaseOptions, withLease } from "./lease-lock.ts"

const sha1 = (text: string) => createHash("sha1").update(text).digest("hex")

/** The real path when it exists, else the resolved one: the lock of a worktree is keyed by this. */
export function canonicalDirectory(path: string): string {
  try {
    return realpathSync(path)
  } catch {
    return resolve(path)
  }
}

/** The lease: a lock its holder stops renewing expires after this. */
export const LOCK_TTL_MS = 120_000

export const lockFile = (commonDir: string, directory: string) =>
  join(commonDir, "opencode", "locks", `${sha1(canonicalDirectory(directory))}.lock`)

export class LockTimeout extends Error {
  constructor(
    readonly directory: string,
    detail = "",
  ) {
    super(`could not lock ${directory}${detail === "" ? "" : ` (${detail})`}`)
    this.name = "LockTimeout"
  }
}

export type LockOptions = {
  sessionID: string
  ttlMs?: number
  renewMs?: number
  /** How long to wait for a busy lock before it counts as held. */
  waitMs?: number
  now?: () => number
  host?: string
  alive?: (pid: number) => boolean
  sleep?: (ms: number) => Promise<void>
  seams?: LeaseOptions["seams"]
}

async function withLockAt<T>(path: string, directory: string, options: LockOptions, work: () => Promise<T>): Promise<T> {
  mkdirSync(join(path, ".."), { recursive: true })
  const result = await withLease(path, {
    owner: options.sessionID,
    leaseMs: options.ttlMs ?? LOCK_TTL_MS,
    waitMs: options.waitMs ?? 30_000,
    ...(options.renewMs === undefined ? {} : { renewMs: options.renewMs }),
    ...(options.now === undefined ? {} : { now: options.now }),
    ...(options.host === undefined ? {} : { host: options.host }),
    ...(options.alive === undefined ? {} : { alive: options.alive }),
    ...(options.sleep === undefined ? {} : { sleep: options.sleep }),
    ...(options.seams === undefined ? {} : { seams: options.seams }),
  }, work)
  if (result.kind === "done") return result.value
  throw new LockTimeout(directory, result.reason)
}

/**
 * Run `read` under the worktree's on-disk lock, the one every remover takes, so it never sees a
 * removal part-way: under the lock another remover has either not started or finished. A lock
 * that cannot be taken is a refusal, not an error; a failure inside `read` is not ours to mask.
 */
export async function lockedWorktreeRead<T>(
  commonDir: string,
  directory: string,
  lock: LockOptions,
  read: () => Promise<T>,
): Promise<{ locked: false; reason: string } | { locked: true; value: T }> {
  let entered = false
  try {
    return await withLockAt(lockFile(commonDir, directory), directory, lock, async () => {
      entered = true
      return { locked: true as const, value: await read() }
    })
  } catch (error) {
    if (entered) throw error
    const message = error instanceof LockTimeout ? `the worktree is locked by another remover (${error.message})` : `the lock could not be taken (${error instanceof Error ? error.message : String(error)})`
    return { locked: false, reason: message }
  }
}
