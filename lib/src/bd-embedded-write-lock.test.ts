import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
  writeSync,
} from "node:fs"
import { hostname } from "node:os"
import { join } from "node:path"
import { writeExecutable } from "@srobroek/pi-lib/executable-fixture"
import { invocationFromArgv } from "./bd-actor-gate.ts"
import {
  backoffDelayMs,
  embeddedStoreFor,
  hold,
  parseLinuxStatStartIdentity,
  release,
  setProcessStartIdentityForTests,
  withEmbeddedWriteLock,
  writesStore,
} from "./bd-embedded-write-lock.ts"
import { main as runEmbeddedWriter, setCommandTimeoutForTests } from "./bd-embedded-write-runner.ts"
import { type StoreResolver, StoreUnresolvedError, setStoreResolverForTests } from "./beads-store.ts"
import { scrubbedBeadsEnv } from "./testing.ts"

// Real runner and lock processes: 1.5 to 8.4 s at load average 49; 30 s leaves headroom for a loaded machine (AGENTS.md, Testing).
setDefaultTimeout(30_000)

// bd's answer to "which store applies here" is stubbed: bd owns discovery, these tests own the lock target.
const stubBd = (resolver: StoreResolver) => setStoreResolverForTests(resolver)
afterEach(() => setStoreResolverForTests())

const host = hostname().split(".")[0] ?? "localhost"
/** The runner's store flags, as the gate writes them: the real path held, the path as named. */
const runnerStore = (store: string): string[] => ["--beads-store", realpathSync(store), "--beads-store-selected", store]

test("parses Linux stat start ticks after a close-paren-space comm", () => {
  const filler = Array.from({ length: 18 }, () => "0").join(" ")
  const stat = `321 (worker) ) name) S ${filler} 4242`
  expect(parseLinuxStatStartIdentity(stat)).toBe("4242")
})

describe("embedded write lock", () => {
  test.skipIf(process.platform !== "linux")(
    "recovers an expired lock when the writer PID has been reused",
    async () => {
      const store = mkdtempSync(join(Bun.env.TMPDIR ?? "/tmp", "beads-lock-pid-reuse-"))
      try {
        writeFileSync(
          join(store, "omp-embedded-write.lock"),
          JSON.stringify({
            host,
            pid: process.pid,
            owner: "old",
            token: "old-token",
            taken: Date.now() - 1000,
            expires: Date.now() - 1,
            writer: process.pid,
            writerStart: "a different process start",
          }),
        )
        const result = await hold(store, "replacement", 100)
        expect(result).toEqual({ kind: "held" })
        release(store, "replacement")
      } finally {
        rmSync(store, { recursive: true, force: true })
      }
    },
  )

  test.each(["matching", "unknown"])("protects an expired lock while the live writer identity is %s", async (identity) => {
    const store = mkdtempSync(join(Bun.env.TMPDIR ?? "/tmp", "beads-lock-live-writer-"))
    setProcessStartIdentityForTests(() => identity === "matching" ? "test-start" : undefined)
    try {
      writeFileSync(
        join(store, "omp-embedded-write.lock"),
        JSON.stringify({
          host,
          pid: process.pid,
          owner: "live",
          token: "live-token",
          taken: Date.now() - 1000,
          expires: Date.now() - 1,
          writer: process.pid,
          writerStart: "test-start",
        }),
      )
      const result = await hold(store, "blocked", 35)
      expect(result.kind).toBe("failed")
      if (result.kind === "failed") expect(result.reason).toContain("ledger is busy")
    } finally {
      setProcessStartIdentityForTests()
      rmSync(store, { recursive: true, force: true })
    }
  })

  test("old-owner exit cannot delete a successor lock after takeover", async () => {
    const store = mkdtempSync(join(Bun.env.TMPDIR ?? "/tmp", "beads-lock-exit-race-"))
    const ready = join(store, "ready")
    const done = join(store, "done")
    const modulePath = join(import.meta.dir, "bd-embedded-write-lock.ts")
    const script = `
import { existsSync, writeFileSync } from "node:fs";
import { hold, setLeaseTimingForTests } from ${JSON.stringify(modulePath)};

setLeaseTimingForTests(80, 60_000);
const result = await hold(process.argv[1], "old-owner", 2000);
if (result.kind !== "held") process.exit(2);
writeFileSync(process.argv[2], "ready");
			// Coordination with a child process requires the platform clock rather than fake timers.
			while (!existsSync(process.argv[3])) await Bun.sleep(10);
`
    const child = Bun.spawn([process.execPath, "-e", script, store, ready, done], { stdout: "ignore", stderr: "pipe" })
    try {
      const deadline = Date.now() + 30_000
      while (!existsSync(ready)) {
        if (Date.now() >= deadline) throw new Error("old-owner test process did not become ready")
        await Bun.sleep(10)
      }
      const lock = join(store, "omp-embedded-write.lock")
      const old = JSON.parse(readFileSync(lock, "utf8")) as Record<string, unknown>
      old.expires = Date.now() - 1
      writeFileSync(lock, JSON.stringify(old))
      const successor = await hold(store, "successor", 500)
      expect(successor).toEqual({ kind: "held" })
      writeFileSync(done, "exit")
      await child.exited
      expect(existsSync(lock)).toBe(true)
      release(store, "successor")
    } finally {
      if (child.exitCode === null) child.kill()
      await child.exited
      rmSync(store, { recursive: true, force: true })
    }
  }, { timeout: 60_000 })

  test("five consecutive uncontended acquisitions succeed", async () => {
    const store = mkdtempSync(join(Bun.env.TMPDIR ?? "/tmp", "beads-lock-bounded-"))
    try {
      for (let round = 0; round < 5; round++) {
        const result = await hold(store, `round-${round}`, 500)
        expect(result).toEqual({ kind: "held" })
        release(store, `round-${round}`)
      }
    } finally {
      rmSync(store, { recursive: true, force: true })
    }
  })

  test("an aborted waiter leaves the queue for the next writer", async () => {
    const store = mkdtempSync(join(Bun.env.TMPDIR ?? "/tmp", "beads-lock-abort-"))
    try {
      expect(await hold(store, "holder", 100)).toEqual({ kind: "held" })
      const controller = new AbortController()
      const waiting = hold(store, "cancelled", 1000, controller.signal)
      controller.abort()
      const cancelled = await waiting
      expect(cancelled.kind).toBe("failed")
      if (cancelled.kind === "failed") expect(cancelled.reason).toContain("cancelled")
      release(store, "holder")
      expect(await hold(store, "successor", 100)).toEqual({ kind: "held" })
      release(store, "successor")
    } finally {
      rmSync(store, { recursive: true, force: true })
    }
  })
})
test("lock timeout identifies the holder and lock age", async () => {
  const store = mkdtempSync(join(Bun.env.TMPDIR ?? "/tmp", "beads-lock-diagnostic-"))
  try {
    writeFileSync(
      join(store, "omp-embedded-write.lock"),
      JSON.stringify({
        host,
        pid: process.pid,
        owner: "runner-live",
        token: "held",
        taken: Date.now() - 1000,
        expires: Date.now() + 10000,
      }),
    )
    const result = await hold(store, "waiter", 30)
    expect(result.kind).toBe("failed")
    if (result.kind === "failed") {
      expect(result.reason).toContain("holder runner-live")
      expect(result.reason).toMatch(/age \d+s/)
    }
  } finally {
    rmSync(store, { recursive: true, force: true })
  }
})

test("parallel runner acquisitions do not refuse ordinary short writes", async () => {
  const store = mkdtempSync(join(Bun.env.TMPDIR ?? "/tmp", "beads-lock-contention-"))
  const runner = join(import.meta.dir, "bd-embedded-write-runner.ts")
  const children = Array.from({ length: 10 }, () =>
    Bun.spawn(
      [process.execPath, runner, ...runnerStore(store), "--beads-wait-ms", "30000", "--", "/bin/sleep", "0.02"],
      { stdout: "ignore", stderr: "pipe" },
    ),
  )
  try {
    const statuses = await Promise.all(children.map((child) => child.exited))
    expect(statuses).toEqual(Array.from({ length: 10 }, () => 0))
  } finally {
    for (const child of children) if (child.exitCode === null) child.kill()
    await Promise.all(children.map((child) => child.exited))
    rmSync(store, { recursive: true, force: true })
  }
}, { timeout: 60_000 })

test("runner refuses a queued writer at its lock deadline", async () => {
  const store = mkdtempSync(join(Bun.env.TMPDIR ?? "/tmp", "beads-lock-wait-"))
  const runner = join(import.meta.dir, "bd-embedded-write-runner.ts")
  const fakeBd = join(store, "bd")
  const ready = join(store, "ready")
  const releaseMarker = join(store, "release-marker")
  writeFileSync(
    fakeBd,
    `#!/bin/sh\nprintf ready > ${JSON.stringify(ready)}\nwhile [ ! -e ${JSON.stringify(releaseMarker)} ]; do /bin/sleep 0.01; done\n`,
  )
  const first = Bun.spawn(
    [process.execPath, runner, ...runnerStore(store), "--beads-wait-ms", "1000", "--", "/bin/sh", fakeBd, "update", "bead-1"],
    { stdout: "ignore", stderr: "ignore" },
  )
  let second: ReturnType<typeof Bun.spawn> | undefined
  try {
    const deadline = Date.now() + 30_000
    while (!existsSync(ready)) {
      // Separate runner processes and the OS lock use the platform clock; fake timers cannot drive this integration boundary.
      await Bun.sleep(5)
      if (Date.now() >= deadline) throw new Error("first runner did not start its write")
    }
    second = Bun.spawn(
      [process.execPath, runner, ...runnerStore(store), "--beads-wait-ms", "25", "--", "/bin/sh", fakeBd, "update", "bead-2"],
      { stdout: "ignore", stderr: "ignore" },
    )
    expect(await second.exited).toBe(120)
    writeFileSync(releaseMarker, "release")
    expect(await first.exited).toBe(0)
  } finally {
    writeFileSync(releaseMarker, "release")
    for (const child of [first, second]) {
      if (child && child.exitCode === null) child.kill()
      await child?.exited
    }
    rmSync(store, { recursive: true, force: true })
  }
}, { timeout: 60_000 })

test("terminates a hung short embedded child and releases its lock", async () => {
  const store = mkdtempSync(join(Bun.env.TMPDIR ?? "/tmp", "beads-lock-timeout-"))
  const fakeBd = join(store, "bd")
  writeExecutable(fakeBd, "#!/bin/sh\nsleep 1\n")
  setCommandTimeoutForTests(25)
  try {
    const result = await runEmbeddedWriter([...runnerStore(store), "--", fakeBd, "update", "bead-1"])
    expect(result).toBe(124)
    expect(existsSync(join(store, "omp-embedded-write.lock"))).toBe(false)
  } finally {
    setCommandTimeoutForTests()
    rmSync(store, { recursive: true, force: true })
  }
})

test("leaves long embedded maintenance writes to their own lifecycle", async () => {
  const store = mkdtempSync(join(Bun.env.TMPDIR ?? "/tmp", "beads-lock-long-"))
  const fakeBd = join(store, "bd")
  writeExecutable(fakeBd, "#!/bin/sh\nsleep 0.1\n")
  setCommandTimeoutForTests(25)
  try {
    const result = await runEmbeddedWriter([...runnerStore(store), "--", fakeBd, "gc"])
    expect(result).toBe(0)
  } finally {
    setCommandTimeoutForTests()
    rmSync(store, { recursive: true, force: true })
  }
})

describe("writesStore", () => {
  const writes = (command: string) => writesStore(invocationFromArgv(command.split(" ").slice(1)))

  test("an argv that names no verb counts as a write", () => {
    expect(writesStore(undefined)).toBe(true)
  })

  test("classifies only verified bd 1.3.1 and 1.4.0 read forms as reads", () => {
    // `bd dep show -b X` is the parent `bd dep <id> --blocks` form; `bd comment list` comments on `list`.
    for (const command of ["bd dep show -b bd-2", "bd comment list", "bd epic list", "bd orphans --fix", "bd ready --claim"]) {
      expect(writes(command)).toBe(true)
    }
    for (const command of ["bd stats --json", "bd comments bd-1 --json", "bd dep tree bd-1", "bd mol show mol-1"]) {
      expect(writes(command)).toBe(false)
    }
  })

  // Each read form below was run against a scratch embedded store on bd 1.3.1 and 1.4.0 and left every
  // file of the store byte-identical; their `--help` text calls them list/show/status.
  test.each([
    "bd dolt status",
    "bd dolt show",
    "bd dolt test",
    "bd dolt remote list",
    "bd dolt remote list --json",
    "bd label list bd-1",
    "bd label list-all",
    "bd todo list",
    "bd worktree list",
    "bd worktree info",
    "bd hooks list",
    "bd repo list",
    "bd epic status",
    "bd vc status",
    "bd federation list-peers",
    "bd federation status",
    "bd backup status",
    "bd mol current",
    "bd mol progress",
    "bd mol stale",
    "bd mol ready",
  ])("%s is a read", (command) => {
    expect(writes(command)).toBe(false)
  })

  test.each([
    "bd dolt remote add origin url",
    "bd dolt remote remove origin",
    "bd dolt remote reset-data origin",
    "bd dolt remote",
    "bd dolt push",
    "bd dolt pull",
    "bd dolt commit",
    "bd dolt set port 1",
    "bd dolt start",
    "bd label add bd-1 x",
    "bd todo add t",
    "bd worktree create w",
    "bd hooks install",
    "bd repo add r",
    "bd vc commit",
    "bd federation sync",
    "bd backup sync",
    "bd mol pour p",
    "bd mol seed x",
  ])("%s stays a write: only the verified nested reads are reads", (command) => {
    expect(writes(command)).toBe(true)
  })

  test("--help and --readonly are reads whatever the verb", () => {
    expect(writes("bd update bd-1 --help")).toBe(false)
    expect(writes("bd --readonly update bd-1")).toBe(false)
  })
})

describe("waiting for a busy ledger", () => {
  const liveHolder = (store: string, name = "omp-embedded-write.lock"): void =>
    writeFileSync(
      join(store, name),
      JSON.stringify({
        host,
        pid: process.pid,
        owner: "runner-other",
        token: "other-token",
        taken: Date.now(),
        expires: Date.now() + 60_000,
      }),
    )

  test("acquires a lock that is released inside the wait", async () => {
    const store = mkdtempSync(join(Bun.env.TMPDIR ?? "/tmp", "beads-lock-wait-"))
    try {
      liveHolder(store)
      const started = Date.now()
      const waiting = hold(store, "waiter", 5000)
      // `hold` runs synchronously up to its first pause: it has already found the lock busy and
      // queued. Releasing now is therefore a release inside the wait, with no timer to race.
      rmSync(join(store, "omp-embedded-write.lock"))
      const result = await waiting
      expect(result.kind).toBe("held")
      expect(Date.now() - started).toBeLessThan(1500)
      release(store, "waiter")
    } finally {
      rmSync(store, { recursive: true, force: true })
    }
  })

  test("a live holder past the wait gives retry guidance, not lock removal", async () => {
    const store = mkdtempSync(join(Bun.env.TMPDIR ?? "/tmp", "beads-lock-busy-"))
    try {
      liveHolder(store)
      const result = await hold(store, "waiter", 60)
      if (result.kind !== "failed") throw new Error("expected a refusal")
      expect(result.busy).toBe(true)
      expect(result.reason).toContain("ledger is busy")
      expect(result.reason).toContain("Retry the same command")
      expect(result.reason).not.toContain("remove it")
    } finally {
      rmSync(store, { recursive: true, force: true })
    }
  })

  test("a dead holder that cannot be taken over keeps the stale-lock guidance", async () => {
    const store = mkdtempSync(join(Bun.env.TMPDIR ?? "/tmp", "beads-lock-stale-"))
    try {
      const dead = Bun.spawnSync(["/bin/sh", "-c", "exit 0"]).pid
      writeFileSync(
        join(store, "omp-embedded-write.lock"),
        JSON.stringify({ host, pid: dead, owner: "runner-dead", token: "t", taken: Date.now(), expires: Date.now() + 60_000 }),
      )
      // A live steal lock stops takeover, so the dead hold is still there at the deadline.
      liveHolder(store, "omp-embedded-write-steal.lock")
      const result = await hold(store, "waiter", 60)
      if (result.kind !== "failed") throw new Error("expected a refusal")
      expect(result.busy).toBeUndefined()
      expect(result.reason).toContain("remove it once its holder is really gone")
    } finally {
      rmSync(store, { recursive: true, force: true })
    }
  })

  test("backoff jitter stays inside [ceiling/2, ceiling] and the cap", () => {
    const ceilings = [20, 40, 80, 160, 320, 400, 400]
    for (const [attempt, ceiling] of ceilings.entries()) {
      expect(backoffDelayMs(attempt, () => 0)).toBe(ceiling / 2)
      expect(backoffDelayMs(attempt, () => 0.999999)).toBe(ceiling)
    }
    expect(backoffDelayMs(10_000, () => 0.999999)).toBe(400)
  })

  test("an oversized owner still releases and a later acquisition succeeds", async () => {
    const store = mkdtempSync(join(Bun.env.TMPDIR ?? "/tmp", "beads-lock-big-owner-"))
    try {
      const owner = `spec-start:${"x".repeat(200_000)}`
      expect((await hold(store, owner, 1000)).kind).toBe("held")
      expect(readFileSync(join(store, "omp-embedded-write.lock"), "utf8").length).toBeLessThan(2048)
      release(store, owner)
      expect(existsSync(join(store, "omp-embedded-write.lock"))).toBe(false)
      expect((await hold(store, "next", 1000)).kind).toBe("held")
      release(store, "next")
    } finally {
      rmSync(store, { recursive: true, force: true })
    }
  })

  describe.each([
    ["a FIFO", (path: string) => Bun.spawnSync(["mkfifo", path])],
    ["a symlink to /dev/zero", (path: string) => symlinkSync("/dev/zero", path)],
    ["an oversized file", (path: string) => writeFileSync(path, "x".repeat(70_000))],
  ])("a steal-lock path that is %s", (_name, plant) => {
    const withHostileSteal = async (run: (store: string, root: string) => Promise<void>): Promise<void> => {
      const root = mkdtempSync(join(Bun.env.TMPDIR ?? "/tmp", "beads-steal-hostile-"))
      const store = join(root, ".beads")
      mkdirSync(store, { recursive: true })
      writeFileSync(join(store, "metadata.json"), "{}")
      // A live main hold forces the EEXIST path; the hostile steal path is what gets judged.
      writeFileSync(
        join(store, "omp-embedded-write.lock"),
        JSON.stringify({ host, pid: process.pid, owner: "other", token: "t", taken: Date.now(), expires: Date.now() + 60_000 }),
      )
      plant(join(store, "omp-embedded-write-steal.lock"))
      try {
        await run(store, root)
      } finally {
        rmSync(root, { recursive: true, force: true })
      }
    }

    test("hold refuses at once", async () => {
      await withHostileSteal(async (store) => {
        const started = Date.now()
        const result = await hold(store, "waiter", 20_000)
        if (result.kind !== "failed") throw new Error("expected a refusal")
        expect(Date.now() - started).toBeLessThan(2000)
        expect(result.reason).toContain("not a small regular file")
        expect(result.reason).toContain("omp-embedded-write-steal.lock")
      })
    })

    test("the runner refuses without starting the write", async () => {
      await withHostileSteal(async (store, root) => {
        const marker = join(root, "ran")
        const started = Date.now()
        const code = await runEmbeddedWriter([
          ...runnerStore(store),
          "--beads-wait-ms",
          "20000",
          "--",
          "/bin/sh",
          "-c",
          `touch ${marker}`,
        ])
        expect(code).not.toBe(0)
        expect(existsSync(marker)).toBe(false)
        expect(Date.now() - started).toBeLessThan(3000)
      })
    })
  })

  describe.each([
    ["a FIFO", (path: string) => Bun.spawnSync(["mkfifo", path])],
    ["a symlink to /dev/zero", (path: string) => symlinkSync("/dev/zero", path)],
  ])("a lock path that is %s", (_name, plant) => {
    const withHostileLock = async (run: (store: string, root: string) => Promise<void>): Promise<void> => {
      const root = mkdtempSync(join(Bun.env.TMPDIR ?? "/tmp", "beads-lock-hostile-"))
      const store = join(root, ".beads")
      mkdirSync(store, { recursive: true })
      writeFileSync(join(store, "metadata.json"), "{}")
      plant(join(store, "omp-embedded-write.lock"))
      try {
        await run(store, root)
      } finally {
        rmSync(root, { recursive: true, force: true })
      }
    }

    test("hold refuses at once instead of hanging or waiting out the budget", async () => {
      await withHostileLock(async (store) => {
        const started = Date.now()
        const result = await hold(store, "waiter", 20_000)
        if (result.kind !== "failed") throw new Error("expected a refusal")
        expect(Date.now() - started).toBeLessThan(2000)
        expect(result.reason).toContain("not a small regular file")
        expect(result.busy).toBeUndefined()
      })
    })

    test("the runner refuses without starting the write", async () => {
      await withHostileLock(async (store, root) => {
        const marker = join(root, "ran")
        const started = Date.now()
        const code = await runEmbeddedWriter([
          ...runnerStore(store),
          "--beads-wait-ms",
          "20000",
          "--",
          "/bin/sh",
          "-c",
          `touch ${marker}`,
        ])
        expect(code).not.toBe(0)
        expect(existsSync(marker)).toBe(false)
        expect(Date.now() - started).toBeLessThan(3000)
      })
    })
  })
})

describe("embeddedStoreFor", () => {
  const fixture = (): { root: string; store: string } => {
    const root = mkdtempSync(join(Bun.env.TMPDIR ?? "/tmp", "beads-lock-dotenv-"))
    const store = join(root, ".beads")
    mkdirSync(store)
    writeFileSync(join(store, "metadata.json"), "{}")
    return { root, store }
  }

  test.each(["BD_DB", "BEADS_DB", "export BD_DB"])("refuses a store whose .beads/.env sets %s", (name) => {
    const { root, store } = fixture()
    try {
      writeFileSync(join(store, ".env"), `${name}=/elsewhere\n`)
      expect(() => embeddedStoreFor(root, scrubbedBeadsEnv({ BEADS_DIR: store }))).toThrow(StoreUnresolvedError)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  test("refuses an ancestor's .beads/.env that sets BD_DB, and passes one with unrelated keys", () => {
    const { root, store } = fixture()
    try {
      const nested = join(root, "sub", "dir")
      mkdirSync(nested, { recursive: true })
      writeFileSync(join(store, ".env"), "SOMETHING_ELSE=1\n")
      expect(embeddedStoreFor(nested, scrubbedBeadsEnv({ BEADS_DIR: store }))).toBe(realpathSync(store))
      writeFileSync(join(store, ".env"), "BD_DB=/elsewhere\n")
      expect(() => embeddedStoreFor(nested, scrubbedBeadsEnv({ BEADS_DIR: store }))).toThrow(StoreUnresolvedError)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  test("a store with no embedded carrier is not locked", () => {
    const root = mkdtempSync(join(Bun.env.TMPDIR ?? "/tmp", "beads-lock-server-"))
    try {
      expect(embeddedStoreFor(root, scrubbedBeadsEnv({ BEADS_DIR: join(root, ".beads") }))).toBeUndefined()
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })
})

describe("registry left by another plugin version", () => {
  const KEY = Symbol.for("com.srobroek.beads.embedded-write-lock.v1")
  const holder = globalThis as Record<symbol, unknown>

  function embeddedFixture(prefix: string): { root: string; store: string } {
    const root = mkdtempSync(join(Bun.env.TMPDIR ?? "/tmp", prefix))
    const store = join(root, ".beads")
    mkdirSync(store)
    writeFileSync(join(store, "metadata.json"), "{}")
    return { root, store }
  }

  test("a store bd cannot resolve refuses an internal write instead of running it unlocked", async () => {
    const { root } = embeddedFixture("beads-lock-unresolved-")
    try {
      stubBd(() => {
        throw new StoreUnresolvedError("bd where timed out")
      })
      let ran = false
      const result = await withEmbeddedWriteLock(root, "writer", () => {
        ran = true
      }, scrubbedBeadsEnv({}))
      expect(result.kind).toBe("failed")
      expect(ran).toBe(false)
      // A definite no-store answer still runs unlocked.
      stubBd(() => undefined)
      expect((await withEmbeddedWriteLock(root, "writer", () => {
        ran = true
      }, scrubbedBeadsEnv({}))).kind).toBe("done")
      expect(ran).toBe(true)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  test("BD_DB without an explicit BEADS_DIR refuses with the safe form", async () => {
    const { root, store } = embeddedFixture("beads-lock-bd-db-")
    try {
      stubBd(() => store)
      const env = scrubbedBeadsEnv({ BD_DB: join(root, "second", ".beads") })
      let ran = false
      const result = await withEmbeddedWriteLock(root, "writer", () => {
        ran = true
      }, env)
      expect(result.kind).toBe("failed")
      if (result.kind === "failed") expect(result.reason).toMatch(/BEADS_DIR=<store> bd.*do not work around/)
      expect(ran).toBe(false)
      // An explicit BEADS_DIR is the unambiguous form and still locks.
      expect((await withEmbeddedWriteLock(root, "writer", () => {
        ran = true
      }, { ...env, BEADS_DIR: store })).kind).toBe("done")
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  })

  test("an object without `queues` is backfilled in place and two writes do not overlap", async () => {
    const { root, store } = embeddedFixture("beads-lock-old-shape-")
    const previous = holder[KEY]
    const old: Record<string, unknown> = { owned: new Map() }
    holder[KEY] = old
    try {
      let active = 0
      let overlapped = false
      const write = async () => {
        active++
        if (active > 1) overlapped = true
        await new Promise((resolve) => setTimeout(resolve, 60))
        active--
      }
      const env = scrubbedBeadsEnv({ BEADS_DIR: store })
      const results = await Promise.all([
        withEmbeddedWriteLock(root, "writer-a", write, env),
        withEmbeddedWriteLock(root, "writer-b", write, env),
      ])
      expect(results.map((r) => r.kind)).toEqual(["done", "done"])
      expect(overlapped).toBe(false)
      expect(holder[KEY]).toBe(old)
      expect(old.queues).toBeInstanceOf(Map)
    } finally {
      holder[KEY] = previous
      rmSync(root, { recursive: true, force: true })
    }
  })

  test("a hold an older version took, without the newer writer fields, is waited for", async () => {
    const { root, store } = embeddedFixture("beads-lock-old-holder-")
    const lock = join(store, "omp-embedded-write.lock")
    const previous = holder[KEY]
    const owned = new Map<string, unknown>()
    holder[KEY] = { owned, queues: new Map() }
    try {
      const fd = openSync(lock, "wx")
      const taken = Date.now()
      writeSync(fd, JSON.stringify({ host, pid: process.pid, owner: "old", token: "old-token", taken, expires: taken + 60_000 }))
      owned.set(lock, { fd, holders: new Map([["old", 1]]), renew: setInterval(() => {}, 60_000), token: "old-token" })
      let acquired = false
      const waiting = hold(store, "new", 10_000).then((got) => {
        acquired = true
        return got
      })
      // `hold` runs synchronously up to its first wait, so the waiter is parked once the call returns: its
      // ticket heads the queue with a wake handle set. Yield one macrotask and it must still not have acquired.
      const queue = (holder[KEY] as { queues: Map<string, Array<{ wake?: unknown }>> }).queues.get(lock)
      expect(queue?.[0]?.wake).toBeDefined()
      await new Promise((resolve) => setImmediate(resolve))
      expect(acquired).toBe(false)
      release(store, "old")
      expect((await waiting).kind).toBe("held")
      release(store, "new")
    } finally {
      holder[KEY] = previous
      rmSync(root, { recursive: true, force: true })
    }
  })
})
