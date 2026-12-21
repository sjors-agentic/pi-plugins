import { describe, expect, setDefaultTimeout, test } from "bun:test"
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { processAlive, type SupervisedChild, signalName, supervise } from "./subprocess.ts"

// Real child processes and process groups; 30 s leaves headroom for a loaded machine (AGENTS.md, Testing).
setDefaultTimeout(30_000)

const never = new Promise<number>(() => {})

function stream(text: string): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text))
      controller.close()
    },
  })
}

function fake(overrides: Partial<SupervisedChild> = {}): SupervisedChild & { kills: unknown[] } {
  const kills: unknown[] = []
  return { pid: 999_999, exited: never, kill: (signal) => kills.push(signal), kills, ...overrides }
}

/**
 * Replace the global timers with a virtual clock for `body`, so a drain of seconds runs in microseconds.
 * `advance(ms)` fires the timers that fall due in order, letting promise and stream callbacks run between them.
 */
async function withFakeTimers(body: (advance: (ms: number) => Promise<void>) => Promise<void>): Promise<void> {
  type Entry = { id: number; at: number; run: () => void; every?: number }
  const real = { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, setInterval: globalThis.setInterval, clearInterval: globalThis.clearInterval }
  let now = 0
  let next = 1
  let queue: Entry[] = []
  const add = (run: () => void, ms: number | undefined, every?: number) => {
    const entry: Entry = { id: next++, at: now + Math.max(0, ms ?? 0), run, ...(every === undefined ? {} : { every: Math.max(1, every) }) }
    queue.push(entry)
    return entry.id as unknown as ReturnType<typeof setTimeout>
  }
  const remove = (id: unknown) => {
    queue = queue.filter((entry) => entry.id !== id)
  }
  const settleMicrotasks = () => Bun.sleep(0)
  const advance = async (ms: number) => {
    const end = now + ms
    await settleMicrotasks()
    for (;;) {
      const due = queue.filter((entry) => entry.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0]
      if (due === undefined) break
      now = due.at
      if (due.every === undefined) remove(due.id)
      else due.at += due.every
      due.run()
      await settleMicrotasks()
    }
    now = end
  }
  Object.assign(globalThis, {
    setTimeout: (fn: () => void, ms?: number) => add(fn, ms),
    setInterval: (fn: () => void, ms?: number) => add(fn, ms, ms),
    clearTimeout: remove,
    clearInterval: remove,
  })
  try {
    await body(advance)
  } finally {
    Object.assign(globalThis, real)
  }
}

/**
 * Shell for a descendant that holds the pipes it inherited until `<dir>/stop` exists (or about
 * 60 s pass), runs `last`, closes its stdout and stderr, then writes `<dir>/done` and exits by
 * itself: the test ends it without a pid, and `done` proves the pipes are already closed.
 */
function holdUntilStop(dir: string, last = ""): string {
  return `{ i=0; while [ ! -e "${join(dir, "stop")}" ] && [ $i -lt 1200 ]; do sleep 0.05; i=$((i+1)); done; ${last}exec >&- 2>&-; : > "${join(dir, "done")}"; } &`
}

/** Let a {@link holdUntilStop} descendant go and wait up to 10 s for it to finish; whether it did. Never throws. */
async function letGo(dir: string): Promise<boolean> {
  try {
    writeFileSync(join(dir, "stop"), "")
  } catch {
    return false
  }
  for (let i = 0; i < 200 && !existsSync(join(dir, "done")); i++) await Bun.sleep(50)
  return existsSync(join(dir, "done"))
}

function busyWait(done: () => boolean, capMs: number): void {
  const until = Date.now() + capMs
  while (!done() && Date.now() < until) {
    // A stalled event loop: no timer or I/O callback runs here.
  }
}

describe("supervise", () => {
  test("reports the exit status and both pipes", async () => {
    const child = Bun.spawn(["/bin/sh", "-c", "echo out; echo err >&2; exit 3"], { stdout: "pipe", stderr: "pipe" })
    expect(await supervise(child, { timeoutMs: 10_000 })).toEqual({
      kind: "exited",
      exitCode: 3,
      signalCode: null,
      stdout: "out\n",
      stderr: "err\n",
    })
  })

  test("a child that vanished without an exit event is lost, not awaited forever", async () => {
    const child = fake({ stdout: stream("partial") })
    // No elapsed-time bound: a supervise that never returned would fail on this file's 30 s test timeout.
    const run = await supervise(child, { alive: () => false, pollMs: 5, graceMs: 20 })
    expect(run).toEqual({ kind: "lost", stdout: "partial", stderr: "" })
    // The pid may already belong to another process.
    expect(child.kills).toEqual([])
  })

  test("an event loop stalled past the grace does not call a child lost whose exit is queued", async () => {
    // A loaded machine can deschedule this process for longer than the grace. The child's
    // exit is then already queued when the next poll runs; one late poll must not end it.
    let exit: (code: number) => void = () => {}
    const exited = new Promise<number>((resolve) => {
      exit = resolve
    })
    let polls = 0
    const alive = () => {
      polls++
      if (polls === 2) {
        const until = Date.now() + 60
        while (Date.now() < until) {
          // The stall: no timer or I/O callback runs here.
        }
        exit(0)
      }
      return false
    }
    const run = await supervise(fake({ exited }), { alive, pollMs: 5, graceMs: 20 })
    expect(run.kind).toBe("exited")
  })

  test("a real child whose exit event never arrives resolves once Bun has reaped it", async () => {
    const real = Bun.spawn(["/bin/sh", "-c", "echo hi"], { stdout: "pipe", stderr: "pipe" })
    await real.exited
    const child: SupervisedChild = { pid: real.pid, exited: never, stdout: real.stdout, kill: (s) => real.kill(s) }
    expect(processAlive(real.pid)).toBe(false)
    expect(await supervise(child, { pollMs: 5, graceMs: 20 })).toEqual({ kind: "lost", stdout: "hi\n", stderr: "" })
  })

  test("the deadline resolves even when the killed child's exit is never reported", async () => {
    const child = fake()
    const run = await supervise(child, { timeoutMs: 10, graceMs: 10, alive: () => true })
    expect(run.kind).toBe("timeout")
    expect(child.kills).toEqual(["SIGKILL"])
  })

  test("an abort kills the whole process group, descendants included", async () => {
    const dir = mkdtempSync(join(tmpdir(), "supervise-"))
    const pidFile = join(dir, "pid")
    try {
      const child = Bun.spawn(["/bin/sh", "-c", `sleep 30 & echo $! > "${pidFile}"; wait`], {
        stdout: "pipe",
        stderr: "pipe",
        detached: true,
      })
      const controller = new AbortController()
      const running = supervise(child, { signal: controller.signal, group: true })
      // Abort only once the descendant exists, however slow the machine is.
      while (!existsSync(pidFile) || readFileSync(pidFile, "utf8").trim() === "") await Bun.sleep(10)
      const descendant = Number(readFileSync(pidFile, "utf8").trim())
      expect(processAlive(descendant)).toBe(true)
      controller.abort()
      expect((await running).kind).toBe("aborted")
      // The killed descendant may linger as a zombie for a moment before init reaps it.
      for (let i = 0; i < 100 && processAlive(descendant); i++) await Bun.sleep(20)
      expect(processAlive(descendant)).toBe(false)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("a descendant holding the pipes past the deadline cannot hold the call open", async () => {
    const child = Bun.spawn(["/bin/sh", "-c", "sleep 30 &"], { stdout: "pipe", stderr: "pipe", detached: true })
    const run = await supervise(child, { timeoutMs: 100, graceMs: 50, group: true })
    expect(run.kind).toBe("timeout")
  })

  test("with no deadline, an exited child whose pipe stays open settles as incomplete", async () => {
    const open = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("partial"))
      },
    })
    const child = fake({ exited: Promise.resolve(0), stdout: open })
    const run = await supervise(child, { drainMs: 20, pollMs: 5, alive: () => true })
    expect(run).toEqual({ kind: "incomplete", exitCode: 0, signalCode: null, stdout: "partial", stderr: "" })
    expect(child.kills).toEqual([])
  })

  test("the drain runs on its own timer: a poll interval longer than the drain does not stretch it", async () => {
    await withFakeTimers(async (advance) => {
      const child = fake({ exited: Promise.resolve(0), stdout: new ReadableStream<Uint8Array>({ start() {} }) })
      const running = supervise(child, { drainMs: 200, pollMs: 60_000, alive: () => true })
      // Only the drain falls due: a drain stretched to the next poll, 60 s away, would still be pending.
      await advance(200)
      expect((await Promise.race([running, "pending"])) as unknown).toMatchObject({ kind: "incomplete" })
    })
  })

  test("output that arrives inside the drain window is kept", async () => {
    await withFakeTimers(async (advance) => {
      let feed: ReadableStreamDefaultController<Uint8Array> | undefined
      const open = new ReadableStream<Uint8Array>({
        start(controller) {
          feed = controller
          controller.enqueue(new TextEncoder().encode("early "))
        },
      })
      const child = fake({ exited: Promise.resolve(0), stdout: open })
      // The stream stays open after "late", so the run ends by the drain; a drain cut to under 100 ms would lose "late".
      const running = supervise(child, { drainMs: 1_500, pollMs: 5, alive: () => true })
      await advance(100)
      feed?.enqueue(new TextEncoder().encode("late"))
      await advance(1_400)
      expect(await Promise.race([running, "pending"])).toEqual({ kind: "incomplete", exitCode: 0, signalCode: null, stdout: "early late", stderr: "" })
    })
  })

  test("an event loop stalled past the drain does not cut off output whose EOF is queued behind it", async () => {
    const dir = mkdtempSync(join(tmpdir(), "supervise-"))
    try {
      const child = Bun.spawn(["/bin/sh", "-c", `echo x; ${holdUntilStop(dir)}`], { stdout: "pipe", stderr: "pipe" })
      await child.exited
      const running = supervise(child, { drainMs: 50 })
      // Microtasks only, so the drain timer is armed but cannot fire yet.
      for (let i = 0; i < 5; i++) await Promise.resolve()
      const armed = Date.now()
      busyWait(() => Date.now() - armed > 100, 1_000)
      // Still stalled: the descendant closes the pipes, then writes `done`, so their EOF is queued
      // behind the expired drain timer once `done` exists.
      writeFileSync(join(dir, "stop"), "")
      busyWait(() => existsSync(join(dir, "done")), 20_000)
      expect(existsSync(join(dir, "done"))).toBe(true)
      expect(await running).toEqual({ kind: "exited", exitCode: 0, signalCode: null, stdout: "x\n", stderr: "" })
    } finally {
      await letGo(dir)
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("with no deadline, a descendant holding the pipes leaves the run incomplete and running", async () => {
    const dir = mkdtempSync(join(tmpdir(), "supervise-"))
    try {
      const child = Bun.spawn(["/bin/sh", "-c", `echo before; ${holdUntilStop(dir)}`], {
        stdout: "pipe",
        stderr: "pipe",
        detached: true,
      })
      const run = await supervise(child, { drainMs: 200, group: true })
      expect(run).toEqual({ kind: "incomplete", exitCode: 0, signalCode: null, stdout: "before\n", stderr: "" })
      // The drain kills nothing: the descendant is still waiting, and finishes once let go.
      expect(existsSync(join(dir, "done"))).toBe(false)
      expect(await letGo(dir)).toBe(true)
    } finally {
      await letGo(dir)
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("a run with a deadline waits past the drain for its pipes and keeps the whole output", async () => {
    const dir = mkdtempSync(join(tmpdir(), "supervise-"))
    try {
      const child = Bun.spawn(["/bin/sh", "-c", `echo early; ${holdUntilStop(dir, "echo late; ")}`], {
        stdout: "pipe",
        stderr: "pipe",
        detached: true,
      })
      // The pipes close well after the drain and well before the deadline.
      const release = setTimeout(() => writeFileSync(join(dir, "stop"), ""), 600)
      const run = await supervise(child, { timeoutMs: 20_000, drainMs: 100, group: true })
      clearTimeout(release)
      expect(run).toEqual({ kind: "exited", exitCode: 0, signalCode: null, stdout: "early\nlate\n", stderr: "" })
    } finally {
      await letGo(dir)
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test("a descendant that closes the pipes within the drain leaves the output complete", async () => {
    const child = Bun.spawn(["/bin/sh", "-c", "(sleep 0.2; echo late) &"], { stdout: "pipe", stderr: "pipe" })
    expect(await supervise(child, { drainMs: 10_000 })).toEqual({
      kind: "exited",
      exitCode: 0,
      signalCode: null,
      stdout: "late\n",
      stderr: "",
    })
  })

  test("an already-aborted signal ends the child at once", async () => {
    const controller = new AbortController()
    controller.abort()
    const child = fake()
    expect((await supervise(child, { signal: controller.signal, graceMs: 0, alive: () => true })).kind).toBe(
      "aborted",
    )
    expect(child.kills).toEqual(["SIGKILL"])
  })
})

describe("signalName", () => {
  test("keeps names, maps numbers to names and passes null through", () => {
    expect(signalName("SIGTERM")).toBe("SIGTERM")
    expect(signalName(9)).toBe("SIGKILL")
    expect(signalName(null)).toBeNull()
    expect(signalName(undefined)).toBeNull()
  })
})
