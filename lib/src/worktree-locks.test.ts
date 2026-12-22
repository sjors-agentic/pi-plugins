import { afterEach, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { hostname, tmpdir } from "node:os"
import { join } from "node:path"
import { lockedWorktreeRead, lockFile } from "./worktree-locks.ts"

const roots: string[] = []
const common = () => {
  const root = mkdtempSync(join(tmpdir(), "locks-"))
  roots.push(root)
  return root
}
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

const heldByOther = () => ({
  host: hostname().split(".")[0],
  pid: process.pid,
  owner: "other remover",
  token: "theirs",
  taken: Date.now(),
  expires: Date.now() + 60_000,
})

const lockPresent = (dir: string) => readdirSync(join(dir, "opencode", "locks")).some((name) => name.endsWith(".lock"))

describe("lockedWorktreeRead", () => {
  test("holds the worktree's lock file while the read runs and releases it after", async () => {
    const dir = common()
    const during: boolean[] = []
    const out = await lockedWorktreeRead(dir, "/wt/a", { sessionID: "s" }, async () => {
      during.push(lockPresent(dir))
      return 42
    })
    expect(out).toEqual({ locked: true, value: 42 })
    expect(during).toEqual([true])
    expect(readdirSync(join(dir, "opencode", "locks"))).toEqual([])
  })

  test("a second caller waits for the first to finish, then runs", async () => {
    const dir = common()
    const order: string[] = []
    const first = lockedWorktreeRead(dir, "/wt/a", { sessionID: "first" }, async () => {
      order.push("first-start")
      await new Promise((done) => setTimeout(done, 60))
      order.push("first-end")
    })
    await new Promise((done) => setTimeout(done, 10))
    await lockedWorktreeRead(dir, "/wt/a", { sessionID: "second", waitMs: 2000 }, async () => {
      order.push("second")
    })
    await first
    expect(order).toEqual(["first-start", "first-end", "second"])
  })

  test("a lock held by someone else is a refusal, not an error, and nothing runs", async () => {
    const dir = common()
    mkdirSync(join(dir, "opencode", "locks"), { recursive: true })
    writeFileSync(lockFile(dir, "/wt/a"), JSON.stringify(heldByOther()))
    let ran = false
    const out = await lockedWorktreeRead(dir, "/wt/a", { sessionID: "s", waitMs: 40 }, async () => {
      ran = true
    })
    expect(out.locked).toBe(false)
    if (!out.locked) expect(out.reason).toContain("locked by another remover")
    expect(ran).toBe(false)
  })

  test("a failure inside the read is not masked as a refusal", async () => {
    const dir = common()
    await expect(
      lockedWorktreeRead(dir, "/wt/a", { sessionID: "s" }, async () => {
        throw new Error("boom")
      }),
    ).rejects.toThrow("boom")
  })
})
