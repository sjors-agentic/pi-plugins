import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test"
import { execFileSync } from "node:child_process"
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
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

  test("a FIFO is refused and never blocks the read", () => {
    const dir = runDir("fifo", { "decisions.jsonl": good["decisions.jsonl"] })
    execFileSync("mkfifo", [join(dir, "report.json")])
    expect(validateRun(dir)).toEqual(["report.json: not a regular file"])
  })
})
