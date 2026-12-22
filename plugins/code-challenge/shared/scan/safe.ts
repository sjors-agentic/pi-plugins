import { closeSync, constants, lstatSync, mkdirSync, openSync, readFileSync, rmSync, writeSync } from "node:fs"
import { join } from "node:path"

/** Create `segments` below `base` one real directory at a time; a symlink or file in the way is refused. */
export function ensureDir(base: string, ...segments: string[]): string {
  let current = base
  for (const segment of ["", ...segments]) {
    current = segment === "" ? base : join(current, segment)
    try {
      mkdirSync(current, { mode: 0o700 })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error
    }
    if (!lstatSync(current).isDirectory()) throw new Error(`challenge_scan: refusing to use ${current}: not a real directory`)
  }
  return current
}

/** Write a private file, replacing a regular file but never following a symlink at `path`. */
export function writeFileNoFollow(path: string, data: string): void {
  const fd = openSync(path, constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC | constants.O_NOFOLLOW, 0o600)
  try {
    writeSync(fd, data)
  } finally {
    closeSync(fd)
  }
}

/** The lock file in a run directory that keeps two `challenge_scan` calls from writing the same `scan/` at once. */
export const RUN_LOCK = ".lock"

/** An unparsable lock (its creator died between creating and writing it) is stale after this long. */
const EMPTY_LOCK_GRACE_MS = 10_000

function lockHolder(path: string): { pid: number | null; ageMs: number } | null {
  try {
    const text = readFileSync(path, "utf8").trim()
    const pid = /^\d+$/.test(text) ? Number(text) : null
    return { pid, ageMs: Date.now() - lstatSync(path).mtimeMs }
  } catch {
    return null
  }
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    // EPERM: the process exists but belongs to someone else.
    return (error as NodeJS.ErrnoException).code !== "ESRCH"
  }
}

/**
 * Take the exclusive lock of a run directory: `<runDir>/.lock`, created with O_EXCL and holding this process's PID.
 * A second call on the same run directory is refused, so the markers and raw output under `scan/` always belong to
 * one invocation. A lock whose recorded PID is not alive (a killed process) is broken. Returns the release function,
 * which removes the lock only while it is still this call's.
 */
export function acquireRunLock(runDir: string, runId: string): () => void {
  const path = join(runDir, RUN_LOCK)
  const mine = `${process.pid}\n`
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = openSync(path, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600)
      try {
        writeSync(fd, mine)
      } finally {
        closeSync(fd)
      }
      return () => {
        if (lockHolder(path)?.pid === process.pid) rmSync(path, { force: true })
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error
    }
    const holder = lockHolder(path)
    const stale = holder === null || (holder.pid === null ? holder.ageMs > EMPTY_LOCK_GRACE_MS : !alive(holder.pid))
    // Re-read before breaking: another call may have replaced the stale lock since it was read.
    if (!stale || lockHolder(path)?.pid !== holder?.pid) break
    rmSync(path, { force: true })
  }
  const holder = lockHolder(path)
  throw new Error(
    `challenge_scan: runId "${runId}" is in use by another challenge_scan${holder?.pid ? ` (pid ${holder.pid})` : ""}, ` +
      "so a second call would overwrite its output; use a different runId, or wait for that call to finish",
  )
}
