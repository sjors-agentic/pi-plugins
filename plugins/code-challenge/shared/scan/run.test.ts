import { afterAll, describe, expect, setDefaultTimeout, test } from "bun:test"
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { writeExecutable } from "@srobroek/pi-lib/executable-fixture"
import { cleanup, exited, fakeExec, pythonRepo, RUFF_HIT, temp, withTools } from "./fixtures.ts"
import { readScanInput, SCAN_DESCRIPTION, SCAN_TOOL, select } from "./index.ts"
import { RECIPES, ranMarker } from "./recipes.ts"
import { type Exec, runScan } from "./run.ts"

// Real-process case: a /bin/sh fixture that prints and one that outlives a 2 s deadline.
// Measured 2.2 s alone (the hung fixture waits out its deadline); 30 s leaves headroom for a loaded machine (AGENTS.md, Commands).
setDefaultTimeout(30_000)
afterAll(cleanup)


describe("runScan", () => {
  test("normalises hits, assigns lenses and tags rules enabled in the repo", async () => {
    const root = pythonRepo()
    const exec = fakeExec({
      "check --isolated": exited(RUFF_HIT, 1),
      "--show-settings": exited("linter.rules.enabled = [\n\tprint (T201),\n]\n"),
    })
    const report = await runScan({ root, languages: ["python"] }, { exec, which: withTools("ruff") })
    expect(report.candidates).toEqual([
      { lens: "performance", tool: "ruff", rule: "PERF401", file: "a.py", line: 5, message: "use a list comprehension", ruleEnabledInRepo: false },
      { lens: "observability", tool: "ruff", rule: "T201", file: "a.py", line: 9, message: "print found", ruleEnabledInRepo: true },
    ])
    expect(report.coverage.find((c) => c.recipe === "ruff:lenses")).toMatchObject({ status: "ran" })
    expect(report.timings.map((t) => t.recipe)).toContain("ruff:lenses")
  })

  test("keeps only candidates of the requested lenses and skips recipes serving none", async () => {
    const root = pythonRepo()
    const exec = fakeExec({ "check --isolated": exited(RUFF_HIT, 1), "--show-settings": exited("") })
    const report = await runScan({ root, languages: ["python"], lenses: ["observability"] }, { exec, which: withTools("ruff") })
    expect(report.candidates.map((c) => c.rule)).toEqual(["T201"])
    expect(report.coverage.find((c) => c.recipe === "vulture:dead")).toEqual({
      recipe: "vulture:dead",
      tool: "vulture",
      language: "python",
      analysisClass: "local",
      status: "skipped",
      reason: "serves none of the requested lenses",
    })
  })

  test("a tool that is not installed is a coverage gap, not an error", async () => {
    const root = pythonRepo()
    const report = await runScan({ root, languages: ["python"] }, { exec: fakeExec({}), which: () => null })
    expect(report.coverage.find((c) => c.recipe === "ruff:lenses")).toMatchObject({
      status: "gap",
      reason: "ruff is not installed and no uvx runner is on PATH",
    })
    expect(report.candidates).toEqual([])
  })

  test("quick depth skips analyzers that need a build", async () => {
    const root = temp()
    writeFileSync(join(root, "go.mod"), "module x\n")
    const calls: Parameters<typeof fakeExec>[1] = []
    const which = withTools("golangci-lint", "go", "git")
    const report = await runScan({ root, depth: "quick" }, { exec: fakeExec({}, calls), which })
    expect(report.coverage.filter((c) => c.status === "skipped").map((c) => c.recipe)).toEqual(["golangci:lenses", "deadcode:go"])
    expect(calls.some((c) => c.argv.includes("/bin/golangci-lint"))).toBe(false)
  })

  test("an exit code outside the accepted set is a gap carrying the first error line", async () => {
    const root = pythonRepo()
    const exec = fakeExec({ "check --isolated": exited("", 2, "error: invalid value\nmore") })
    const report = await runScan({ root, languages: ["python"] }, { exec, which: withTools("ruff") })
    expect(report.coverage.find((c) => c.recipe === "ruff:lenses")).toMatchObject({
      status: "gap",
      reason: "exit 2: error: invalid value",
    })
  })

  test("a timed-out analyzer is a gap and the scan carries on", async () => {
    const root = pythonRepo()
    const exec: Exec = async (argv) => (argv.includes("--isolated") ? { kind: "timeout", stdout: "", stderr: "" } : exited(""))
    const report = await runScan({ root, languages: ["python"], timeoutSeconds: 7 }, { exec, which: withTools("ruff", "vulture") })
    expect(report.coverage.find((c) => c.recipe === "ruff:lenses")).toMatchObject({ status: "gap", reason: "timed out after 7s" })
    expect(report.coverage.find((c) => c.recipe === "vulture:dead")).toMatchObject({ status: "ran" })
  })

  test("an analyzer that floods its output is a gap naming the stream", async () => {
    const root = pythonRepo()
    const exec: Exec = async (argv) =>
      argv.includes("--isolated") ? { kind: "overflow", stream: "stdout", stdout: "", stderr: "" } : exited("")
    const report = await runScan({ root, languages: ["python"] }, { exec, which: withTools("ruff") })
    expect(report.coverage.find((c) => c.recipe === "ruff:lenses")).toMatchObject({
      status: "gap",
      reason: "stdout exceeded 16 MiB; the tool was ended",
    })
    expect(report.candidates).toEqual([])
  })

  test("the per-analyzer timeout is capped", async () => {
    const root = pythonRepo()
    const seen: number[] = []
    const exec: Exec = async (_argv, options) => {
      seen.push(options.timeoutMs)
      return exited("")
    }
    await runScan({ root, languages: ["python"], timeoutSeconds: 86_400 }, { exec, which: withTools("ruff") })
    expect(Math.max(...seen)).toBe(900_000)
  })

  test("a file list scopes the scan and filters whole-repo recipes to those files", async () => {
    const root = temp()
    writeFileSync(join(root, "go.mod"), "module x\n")
    writeFileSync(join(root, "main.go"), "package main\n")
    writeFileSync(join(root, "other.go"), "package main\n")
    const hits = JSON.stringify({
      Issues: [
        { FromLinter: "unused", Text: "a", Pos: { Filename: "main.go", Line: 1 } },
        { FromLinter: "unused", Text: "b", Pos: { Filename: "other.go", Line: 1 } },
      ],
    })
    const exec = fakeExec({ "--no-config": exited(hits, 1), "linters --json": exited('{"Enabled":[{"name":"unused"}]}') })
    const report = await runScan({ root, files: ["main.go"], allowCode: true }, { exec, which: withTools("golangci-lint") })
    expect(report.languages).toEqual(["go"])
    expect(report.candidates.map((c) => [c.file, c.ruleEnabledInRepo])).toEqual([["main.go", true]])
  })

  test("a symlinked root still yields root-relative files", async () => {
    const real = pythonRepo()
    const link = join(temp(), "link")
    symlinkSync(real, link)
    const abs = JSON.stringify([{ code: "T201", filename: join(realpathSync(real), "a.py"), location: { row: 1 }, message: "m" }])
    const exec = fakeExec({ "check --isolated": exited(abs, 1), "--show-settings": exited("") })
    const report = await runScan({ root: link, languages: ["python"] }, { exec, which: withTools("ruff") })
    expect(report.candidates.map((c) => c.file)).toEqual(["a.py"])
  })

  test("a recipe that needs a repo marker is skipped without one", async () => {
    const root = pythonRepo()
    const report = await runScan({ root, languages: ["python"] }, { exec: fakeExec({}), which: withTools("lint-imports") })
    expect(report.coverage.find((c) => c.recipe === "import-linter:contracts")).toMatchObject({ status: "skipped" })
  })

  test("with a run id the raw output lands under the git dir", async () => {
    const root = pythonRepo()
    const gitDir = join(temp(), ".git")
    mkdirSync(gitDir)
    const exec = fakeExec({
      "rev-parse": exited(`${gitDir}\n`),
      "check --isolated": exited(RUFF_HIT, 1),
      "--show-settings": exited(""),
    })
    const report = await runScan({ root, languages: ["python"], runId: "run-1" }, { exec, which: withTools("ruff", "git") })
    expect(report.rawDir).toBe(join(gitDir, "code-challenge", "run-1", "scan"))
    expect(readFileSync(join(report.rawDir as string, "ruff_lenses.stdout"), "utf8")).toBe(RUFF_HIT)
  })

  test("a run that timed out keeps its diagnostic stdout but records no success marker, and a reused runId drops the earlier marker", async () => {
    const root = pythonRepo()
    const gitDir = join(temp(), ".git")
    mkdirSync(gitDir)
    const git = { "rev-parse": exited(`${gitDir}\n`), "--show-settings": exited("") }
    const which = withTools("ruff", "git")
    const ok = await runScan(
      { root, languages: ["python"], runId: "again" },
      { exec: fakeExec({ ...git, "check --isolated": exited(RUFF_HIT, 1) }), which },
    )
    const raw = ok.rawDir as string
    expect(readFileSync(join(raw, "ruff_lenses.ran"), "utf8")).toBe(ranMarker(RUFF_HIT))

    const slow: Exec = async (argv, options) =>
      argv.includes("--isolated") ? { kind: "timeout", stdout: "partial output", stderr: "" } : fakeExec(git)(argv, options)
    const failed = await runScan({ root, languages: ["python"], runId: "again" }, { exec: slow, which })
    expect(failed.coverage.find((c) => c.recipe === "ruff:lenses")).toMatchObject({ status: "gap" })
    expect(readFileSync(join(raw, "ruff_lenses.stdout"), "utf8")).toBe("partial output")
    expect(existsSync(join(raw, "ruff_lenses.ran"))).toBe(false)
  })

  describe("one call at a time per runId", () => {
    const setup = () => {
      const root = pythonRepo()
      const gitDir = join(temp(), ".git")
      mkdirSync(gitDir)
      const git = { "rev-parse": exited(`${gitDir}\n`), "--show-settings": exited("") }
      return { root, gitDir, git, which: withTools("ruff", "git"), lock: join(gitDir, "code-challenge", "shared", ".lock") }
    }

    test("a second call on the same runId is refused while the first runs, and the first's output stays intact", async () => {
      const { root, git, which, lock } = setup()
      let release = (): void => {}
      const held = new Promise<void>((resolve) => {
        release = resolve
      })
      let running = false
      const slow: Exec = async (argv, options) => {
        if (!argv.includes("--isolated")) return fakeExec(git)(argv, options)
        running = true
        await held
        return exited(RUFF_HIT, 1)
      }
      const first = runScan({ root, languages: ["python"], runId: "shared" }, { exec: slow, which })
      while (!running) await new Promise((resolve) => setTimeout(resolve, 1))
      expect(readFileSync(lock, "utf8")).toBe(`${process.pid}\n`)
      // The refused call is the one that would have timed out: it must not touch the run directory.
      const timingOut: Exec = async (argv, options) =>
        argv.includes("--isolated") ? { kind: "timeout", stdout: "partial output", stderr: "" } : fakeExec(git)(argv, options)
      const refusal = runScan({ root, languages: ["python"], runId: "shared" }, { exec: timingOut, which })
      await expect(refusal).rejects.toThrow(/runId "shared" is in use by another challenge_scan .*use a different runId, or wait/)
      release()
      const ok = await first
      const raw = ok.rawDir as string
      expect(readFileSync(join(raw, "ruff_lenses.stdout"), "utf8")).toBe(RUFF_HIT)
      expect(readFileSync(join(raw, "ruff_lenses.ran"), "utf8")).toBe(ranMarker(RUFF_HIT))
      expect(existsSync(lock)).toBe(false)
    })

    test("the lock is released after a call, so the same runId can be used again", async () => {
      const { root, git, which, lock } = setup()
      const exec = fakeExec({ ...git, "check --isolated": exited(RUFF_HIT, 1) })
      await runScan({ root, languages: ["python"], runId: "shared" }, { exec, which })
      expect(existsSync(lock)).toBe(false)
      await runScan({ root, languages: ["python"], runId: "shared" }, { exec, which })
      expect(existsSync(lock)).toBe(false)
    })

    test("a lock left by a process that is gone is broken", async () => {
      const { root, git, which, lock } = setup()
      mkdirSync(join(lock, ".."), { recursive: true })
      writeFileSync(lock, "2147483646\n")
      const exec = fakeExec({ ...git, "check --isolated": exited(RUFF_HIT, 1) })
      const report = await runScan({ root, languages: ["python"], runId: "shared" }, { exec, which })
      expect(report.coverage.find((c) => c.recipe === "ruff:lenses")).toMatchObject({ status: "ran" })
      expect(existsSync(lock)).toBe(false)
    })

    test("a lock held by a live process is not broken", async () => {
      const { root, git, which, lock } = setup()
      mkdirSync(join(lock, ".."), { recursive: true })
      writeFileSync(lock, `${process.ppid}\n`)
      await expect(runScan({ root, languages: ["python"], runId: "shared" }, { exec: fakeExec(git), which })).rejects.toThrow(/is in use/)
      expect(readFileSync(lock, "utf8")).toBe(`${process.ppid}\n`)
    })
  })

  test("without a run id rawDir is null", async () => {
    const root = pythonRepo()
    const report = await runScan({ root, languages: ["python"] }, { exec: fakeExec({}), which: withTools("ruff") })
    expect(report.rawDir).toBeNull()
  })

  test("the isolated config is written, and biome's vcs block only with a .gitignore", async () => {
    const root = temp()
    writeFileSync(join(root, "tsconfig.json"), "{}")
    writeFileSync(join(root, "x.ts"), "export {}\n")
    const gitDir = join(temp(), ".git")
    mkdirSync(gitDir)
    const exec = fakeExec({ "rev-parse": exited(gitDir) })
    const which = withTools("oxlint", "biome", "git")
    const without = await runScan({ root, languages: ["ts"], runId: "cfg" }, { exec, which })
    const raw = without.rawDir as string
    expect(existsSync(join(raw, "cfg", "oxlint_perf", "oxlintrc.json"))).toBe(true)
    expect(JSON.parse(readFileSync(join(raw, "cfg", "biome_lenses", "biome.json"), "utf8"))).not.toHaveProperty("vcs")
    writeFileSync(join(root, ".gitignore"), "dist\n")
    const withIgnore = await runScan({ root, languages: ["ts"], runId: "cfg2" }, { exec, which })
    const biome = JSON.parse(readFileSync(join(withIgnore.rawDir as string, "cfg", "biome_lenses", "biome.json"), "utf8"))
    expect(biome.vcs).toEqual({ enabled: true, clientKind: "git", useIgnoreFile: true, root: realpathSync(root) })
  })
})

describe("clippy recipe", () => {
  const COMPILED = '{"reason":"compiler-artifact","fresh":false}\n{"reason":"build-finished","success":true}\n'
  const rustRepo = () => {
    const root = temp()
    writeFileSync(join(root, "Cargo.toml"), '[package]\nname="x"\nversion="0.1.0"\n')
    return root
  }
  const tools = withTools("cargo", "git")

  /** An exec that records each clippy `--target-dir`, whether it was empty on arrival, and builds into it. */
  const buildingExec = (inner: Exec, targets: Array<{ dir: string; warm: boolean }>, during: () => Promise<void> = async () => {}): Exec =>
    async (argv, options) => {
      const at = argv.indexOf("--target-dir")
      if (at >= 0) {
        const dir = argv[at + 1] as string
        targets.push({ dir, warm: existsSync(dir) && readdirSync(dir).length > 0 })
        mkdirSync(dir, { recursive: true })
        writeFileSync(join(dir, "built"), "x")
        await during()
        expect(existsSync(join(dir, "built"))).toBe(true)
      }
      return inner(argv, options)
    }

  test("builds all features into a fresh temporary target outside the repository and the git dir, gone after the run", async () => {
    const root = rustRepo()
    const gitDir = join(temp(), ".git")
    mkdirSync(gitDir)
    const targets: Array<{ dir: string; warm: boolean }> = []
    const exec = buildingExec(fakeExec({ "rev-parse": exited(`${gitDir}\n`), clippy: exited(COMPILED) }), targets)
    const report = await runScan({ root, languages: ["rust"], allowCode: true, runId: "r1" }, { exec, which: tools })
    expect(report.coverage.find((c) => c.recipe === "clippy:lenses")).toMatchObject({ status: "ran", analysisClass: "global" })
    expect(targets).toHaveLength(1)
    const dir = targets[0]?.dir ?? ""
    expect(targets[0]?.warm).toBe(false)
    expect(dir).not.toBe("")
    expect(existsSync(dir)).toBe(false)
    expect(dir.startsWith(realpathSync(root))).toBe(false)
    expect(dir.startsWith(gitDir)).toBe(false)
  })

  test("concurrent calls build into different targets, and one finishing leaves the other's build alone", async () => {
    const gitDir = join(temp(), ".git")
    mkdirSync(gitDir)
    const targets: Array<{ dir: string; warm: boolean }> = []
    const inner = fakeExec({ "rev-parse": exited(`${gitDir}\n`), clippy: exited(COMPILED) })
    let release = (): void => {}
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    // The first call's build waits; the second call runs to completion meanwhile and checks the first target is untouched.
    const first = runScan(
      { root: rustRepo(), languages: ["rust"], allowCode: true, runId: "one" },
      { exec: buildingExec(inner, targets, () => held), which: tools },
    )
    while (targets.length < 1) await new Promise((resolve) => setTimeout(resolve, 1))
    await runScan({ root: rustRepo(), languages: ["rust"], allowCode: true, runId: "two" }, { exec: buildingExec(inner, targets), which: tools })
    const [one, two] = targets
    expect(one?.dir).not.toBe(two?.dir)
    expect(existsSync(join(one?.dir as string, "built"))).toBe(true)
    release()
    await first
    expect(existsSync(one?.dir as string)).toBe(false)
  })

  test("the target is removed when the analyzer throws", async () => {
    const targets: Array<{ dir: string; warm: boolean }> = []
    const exec = buildingExec(fakeExec({ clippy: exited(COMPILED) }), targets, async () => {
      throw new Error("boom")
    })
    await expect(runScan({ root: rustRepo(), languages: ["rust"], allowCode: true }, { exec, which: tools })).rejects.toThrow("boom")
    expect(existsSync(targets[0]?.dir as string)).toBe(false)
  })

  test("passes --all-features", async () => {
    const calls: Parameters<typeof fakeExec>[1] = []
    await runScan({ root: rustRepo(), languages: ["rust"], allowCode: true }, { exec: fakeExec({ clippy: exited(COMPILED) }, calls), which: tools })
    expect(calls.find((c) => c.argv.includes("clippy"))?.argv).toContain("--all-features")
  })

  test("a run that compiled no crate and printed no hits is a gap, not a clean result", async () => {
    const warm = '{"reason":"compiler-artifact","fresh":true}\n{"reason":"build-finished","success":true}\n'
    for (const stdout of ["", warm]) {
      const report = await runScan({ root: rustRepo(), languages: ["rust"], allowCode: true }, { exec: fakeExec({ clippy: exited(stdout) }), which: tools })
      expect(report.coverage.find((c) => c.recipe === "clippy:lenses")).toMatchObject({
        status: "gap",
        reason: expect.stringContaining("compiled no crate"),
      })
    }
  })
})

describe("jscpd recipe (relational)", () => {
  const report = (...clones: Array<[string, string]>) =>
    JSON.stringify({ duplicates: clones.map(([a, b]) => ({ lines: 9, firstFile: { name: a, start: 1 }, secondFile: { name: b, start: 2 } })) })
  const exec = (json: string): Exec => async (argv) => {
    const at = argv.indexOf("--output")
    if (at >= 0) writeFileSync(join(argv[at + 1] as string, "jscpd-report.json"), json)
    return exited("")
  }
  const repo = () => {
    const root = temp()
    for (const f of ["a.ts", "b.ts", "c.ts", "d.ts"]) writeFileSync(join(root, f), "export {}\n")
    return root
  }

  test("reads the whole repository and keeps a clone that touches the scoped file on either side", async () => {
    const calls: string[][] = []
    const inner = exec(report(["a.ts", "b.ts"], ["b.ts", "c.ts"], ["c.ts", "d.ts"]))
    const spy: Exec = (argv, options) => {
      calls.push(argv)
      return inner(argv, options)
    }
    const result = await runScan({ root: repo(), files: ["b.ts"], languages: ["ts"], lenses: ["structure"] }, { exec: spy, which: withTools("jscpd") })
    expect(result.candidates.map((c) => [c.file, c.message])).toEqual([
      ["a.ts", "9 duplicated lines also in b.ts:2"],
      ["b.ts", "9 duplicated lines also in c.ts:2"],
    ])
    expect(calls.find((a) => a.includes("--output"))?.at(-1)).toBe(".")
  })

  test("a path selection finds a kept clone through its second file, and still finds it through its first", async () => {
    const result = await runScan(
      { root: repo(), files: ["b.ts"], languages: ["ts"], lenses: ["structure"] },
      { exec: exec(report(["a.ts", "b.ts"])), which: withTools("jscpd") },
    )
    expect(result.candidates.map((c) => [c.file, c.related])).toEqual([["a.ts", ["b.ts"]]])
    for (const path of ["b.ts", "a.ts", "."]) expect(select(result.candidates, { path })).toHaveLength(1)
    expect(select(result.candidates, { path: "c.ts" })).toHaveLength(0)
  })

  test("an unscoped scan keeps every clone", async () => {
    const result = await runScan(
      { root: repo(), languages: ["ts"], lenses: ["structure"] },
      { exec: exec(report(["a.ts", "b.ts"], ["c.ts", "d.ts"])), which: withTools("jscpd") },
    )
    expect(result.candidates).toHaveLength(2)
  })
})

describe("real processes", () => {
  test("runs a tool binary, parses its output and keeps going after a hung one", async () => {
    const root = pythonRepo()
    const bin = temp()
    writeExecutable(join(bin, "ruff"), `case "$*" in *--show-settings*) echo '(T201)';; *) echo '${RUFF_HIT}'; exit 1;; esac\n`)
    writeExecutable(join(bin, "vulture"), "exec sleep 30\n")
    const which = (b: string) => (existsSync(join(bin, b)) ? join(bin, b) : null)
    const report = await runScan({ root, languages: ["python"], timeoutSeconds: 2 }, { which })
    expect(report.candidates.map((c) => c.rule)).toEqual(["PERF401", "T201"])
    expect(report.coverage.find((c) => c.recipe === "vulture:dead")).toMatchObject({
      status: "gap",
      reason: "timed out after 2s",
    })
  })
})

describe("recipe table", () => {
  test("recipe ids are unique", () => {
    const ids = RECIPES.map((r) => r.id)
    expect(new Set(ids).size).toBe(ids.length)
  })

  test("recipes that need a build are exactly the compile-backed analyzers", () => {
    expect(RECIPES.filter((r) => r.needsBuild).map((r) => r.id)).toEqual(["golangci:lenses", "deadcode:go", "clippy:lenses"])
  })

  test("recipes cover the four languages and the shared analyzers", () => {
    expect([...new Set(RECIPES.map((r) => r.language))].sort()).toEqual(["any", "go", "python", "rust", "ts"])
  })
})
