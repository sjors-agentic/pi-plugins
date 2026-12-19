import { afterAll, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { redact, seanceRead } from "./read.ts"

const dir = mkdtempSync(join(tmpdir(), "seance-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const lines = (entries: object[]) => `${entries.map((entry) => JSON.stringify(entry)).join("\n")}\n`
const project = join(dir, "--home-x--")
mkdirSync(project)
writeFileSync(
  join(project, "2026-12-01T00-00-00-000Z_abc123.jsonl"),
  lines([
    { type: "session", id: "abc123", cwd: "/home/x" },
    { type: "message", message: { role: "user", content: [{ type: "text", text: "fix the build" }] } },
    { type: "message", message: { role: "assistant", content: [{ type: "text", text: "On it." }, { type: "toolCall", name: "bash", arguments: { command: "bun test" } }] } },
    { type: "message", message: { role: "toolResult", toolName: "bash", isError: false, content: [{ type: "text", text: "3 pass\n0 fail" }] } },
    { type: "compaction", summary: "earlier work summarised" },
    { type: "message", message: { role: "user", content: [{ type: "text", text: "token ghp_abcdefghijklmnopqrstuvwxyz0123456789" }] } },
  ]),
)

describe("seanceRead", () => {
  test("lists sessions with their project and first request, and filters by query", () => {
    expect(seanceRead(dir, {})).toContain("abc123")
    expect(seanceRead(dir, {})).toContain("fix the build")
    expect(seanceRead(dir, { query: "nothing like it" })).toBe("no sessions found")
  })

  test("renders turns in order with tool calls, results and compaction summaries", () => {
    const text = seanceRead(dir, { session: "abc" })
    expect(text).toContain("[0] user: fix the build")
    expect(text).toContain('[1] assistant: On it.\n-> bash({"command":"bun test"})')
    expect(text).toContain("[2] bash result: 3 pass 0 fail")
    expect(text).toContain("[3] [compaction summary] earlier work summarised")
  })

  test("redacts secrets, pages with next, and filters with match", () => {
    expect(seanceRead(dir, { session: "abc123" })).not.toContain("ghp_")
    expect(seanceRead(dir, { session: "abc123", max_chars: 1000, from: 4 })).toContain("[redacted]")
    expect(seanceRead(dir, { session: "abc123", match: "compaction" })).toBe("[3] [compaction summary] earlier work summarised")
    expect(seanceRead(dir, { session: "zzz" })).toContain("no session matches")
  })

  test("redact leaves ordinary text alone", () => {
    expect(redact("plain text")).toBe("plain text")
  })
})
