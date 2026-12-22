import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { ranMarker } from "./scan/recipes.ts"
import { MAX_RUN_FILE_BYTES, validateRun } from "./validate.ts"

// git init + rev-parse measured at ~60 ms each on a loaded machine; 30 s leaves ample headroom.
setDefaultTimeout(30_000)

type Execute = (input: unknown, context: unknown) => Promise<{ content: string; metadata: { ok: boolean; errors?: string[] } }>
const call = { sessionID: "ses_1", agent: "build", messageID: "msg_1", id: "call_1", signal: new AbortController().signal }

const report = {
  run_id: "20261120-101200-http",
  target: "src/http.ts",
  depth: "standard",
  mode: "autonomous",
  created: "2026-11-20T10:12:00Z",
  lenses: ["stability"],
  summary: { found: 1, accepted: 0, deferred: 1, rejected: 0, dropped: 0 },
  findings: [
    {
      id: "F1",
      lens: "stability",
      title: "unbounded retry",
      location: { path: "src/http.ts", line: 40 },
      also_at: [{ path: "src/client.ts", line: 12 }],
      recurs: 2,
      claim: "the retry loop has no cap",
      evidence: { tier: "proven", detail: "src/http.ts:40-60" },
      impact: "medium",
      blast_radius: "low",
      test_protection: "not-applicable",
      status: "deferred",
    },
  ],
  gaps: [],
}
const line = {
  ts: "2026-11-20T10:15:00Z",
  run_id: "20261120-101200-http",
  phase: "INTAKE",
  kind: "inference",
  subject: "pluggability expected",
  choice: "no",
  reason: "no second provider",
  by: "agent",
}
const good = { "report.json": JSON.stringify(report), "decisions.jsonl": `${JSON.stringify(line)}\n${JSON.stringify(line)}\n` }

let base: string
let repo: string
let runs: string
beforeAll(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), "challenge-validate-")))
  repo = join(base, "repo")
  mkdirSync(repo)
  execFileSync("git", ["init", "-q"], { cwd: repo })
  runs = join(repo, ".git", "code-challenge")
  mkdirSync(runs)
})
afterAll(() => rmSync(base, { recursive: true, force: true }))

function runDir(name: string, files: Record<string, string>): string {
  const dir = join(runs, name)
  mkdirSync(dir, { recursive: true })
  for (const [file, text] of Object.entries(files)) writeFileSync(join(dir, file), text)
  return dir
}

describe("validateRun", () => {
  test("a valid report with recurring locations and a valid decisions log pass", () => {
    expect(validateRun(runDir("ok", good))).toEqual([])
  })

  test("errors name the file and, for the log, the line", () => {
    const dir = runDir("bad", {
      "report.json": JSON.stringify({ ...report, depth: "thorough" }),
      "decisions.jsonl": `${JSON.stringify(line)}\n${JSON.stringify({ ...line, kind: "guess" })}\nnot json\n`,
    })
    const errors = validateRun(dir)
    expect(errors).toHaveLength(3)
    expect(errors[0]).toStartWith("report.json $.depth:")
    expect(errors[1]).toStartWith("decisions.jsonl:2 $.kind:")
    expect(errors[2]).toStartWith("decisions.jsonl:3:")
  })

  test("a missing file keeps the error code, and an empty log is reported", () => {
    const errors = validateRun(runDir("missing", { "decisions.jsonl": "\n" }))
    expect(errors).toEqual(["report.json: ENOENT: no such file or directory", "decisions.jsonl: has no lines"])
  })

  test("an unreadable file keeps its code", () => {
    const dir = runDir("denied", good)
    // A directory where the file belongs: not a regular file, so the code names why.
    rmSync(join(dir, "report.json"))
    mkdirSync(join(dir, "report.json"))
    expect(validateRun(dir)).toEqual(["report.json: not a regular file"])
  })

  test("a symlinked file is refused, never followed", () => {
    const dir = runDir("link-file", { "decisions.jsonl": good["decisions.jsonl"] })
    writeFileSync(join(base, "outside.json"), JSON.stringify(report))
    symlinkSync(join(base, "outside.json"), join(dir, "report.json"))
    expect(validateRun(dir)).toEqual(["report.json: not a regular file"])
  })

  test("a file over the byte cap is refused without being parsed", () => {
    const dir = runDir("big", { ...good, "report.json": " ".repeat(MAX_RUN_FILE_BYTES + 1) })
    expect(validateRun(dir)).toEqual([`report.json: larger than ${MAX_RUN_FILE_BYTES} bytes`])
  })

  describe("typed coverage", () => {
    const withCoverage = (coverage: unknown[]) => ({ ...good, "report.json": JSON.stringify({ ...report, coverage }) })
    const ran = { recipe: "ruff:lenses", tool: "ruff", language: "python", analysisClass: "local", status: "ran" }

    /** Write scan/<stem>.stdout and, unless `marker` is null, scan/<stem>.ran (default: the success marker for that stdout). */
    const scanFiles = (dir: string, stdout: string | null, marker: string | null | undefined = undefined) => {
      mkdirSync(join(dir, "scan"), { recursive: true })
      if (stdout !== null) writeFileSync(join(dir, "scan", "ruff_lenses.stdout"), stdout)
      const content = marker === undefined ? ranMarker(stdout ?? "") : marker
      if (content !== null) writeFileSync(join(dir, "scan", "ruff_lenses.ran"), content)
    }

    test("a ran row with its stdout and the success marker for it passes, and a gap with a reason passes", () => {
      const dir = runDir("cov-ok", withCoverage([ran, { ...ran, recipe: "clippy:lenses", tool: "clippy", status: "gap", reason: "not installed" }]))
      scanFiles(dir, "[]")
      expect(validateRun(dir)).toEqual([])
    })

    test("a ran row with no scan output is an error that tells how to keep it", () => {
      const errors = validateRun(runDir("cov-no-raw", withCoverage([ran])))
      expect(errors).toHaveLength(1)
      expect(errors[0]).toStartWith("report.json $.coverage[0]: status ran, but scan/ruff_lenses.stdout is missing")
      expect(errors[0]).toContain("pass runId to challenge_scan")
    })

    test("a marker without the raw stdout does not validate a ran row", () => {
      const dir = runDir("cov-marker-only", withCoverage([ran]))
      scanFiles(dir, null, ranMarker("[]"))
      expect(validateRun(dir)).toEqual([expect.stringContaining("scan/ruff_lenses.stdout is missing")])
    })

    test("raw stdout alone, left by a failed or timed-out analyzer, does not validate a ran row", () => {
      const dir = runDir("cov-stdout-only", withCoverage([ran]))
      scanFiles(dir, "partial", null)
      expect(validateRun(dir)).toEqual([expect.stringContaining("scan/ruff_lenses.ran is missing")])
    })

    test("a marker for other output, as a timed-out call sharing the runId leaves it, does not validate a ran row", () => {
      const dir = runDir("cov-other-output", withCoverage([ran]))
      scanFiles(dir, "partial from the call that timed out", ranMarker("[]"))
      expect(validateRun(dir)).toEqual([expect.stringContaining("does not match scan/ruff_lenses.stdout")])
    })

    test("a symlinked stdout is refused, never followed", () => {
      const dir = runDir("cov-stdout-link", withCoverage([ran]))
      scanFiles(dir, null, ranMarker("[]"))
      writeFileSync(join(base, "outside.stdout"), "[]")
      symlinkSync(join(base, "outside.stdout"), join(dir, "scan", "ruff_lenses.stdout"))
      expect(validateRun(dir)).toEqual([expect.stringContaining("scan/ruff_lenses.stdout is unusable")])
    })

    test.each(["skipped", "gap", "not-applicable"])("a %s row without a reason is an error", (status) => {
      expect(validateRun(runDir(`cov-${status}`, withCoverage([{ ...ran, status }])))).toEqual([
        `report.json $.coverage[0]: status ${status} needs a reason`,
      ])
    })

    test("the schema refuses an unknown status and an unknown analysis class", () => {
      const errors = validateRun(runDir("cov-schema", withCoverage([{ ...ran, status: "ok", analysisClass: "wide", reason: "r" }])))
      expect(errors.map((e) => e.split(":")[0])).toEqual(["report.json $.coverage[0].analysisClass", "report.json $.coverage[0].status"])
    })

    test("a report without coverage still validates", () => {
      expect(validateRun(runDir("cov-absent", good))).toEqual([])
    })
  })

  test("a FIFO is refused and never blocks the read", () => {
    const dir = runDir("fifo", { "decisions.jsonl": good["decisions.jsonl"] })
    execFileSync("mkfifo", [join(dir, "report.json")])
    expect(validateRun(dir)).toEqual(["report.json: not a regular file"])
  })
})
