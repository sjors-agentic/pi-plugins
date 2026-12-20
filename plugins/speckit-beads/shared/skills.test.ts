import { describe, expect, test } from "bun:test"
import {
  ANALYZE_REDIRECT,
  IMPLEMENT_REDIRECT,
  MARKER,
  rewriteSkill,
  TASKSTOISSUES_REASON,
  TASKSTOISSUES_SKILLS,
} from "./skills.ts"

const on = { implement: true, analyze: true, taskstoissues: true }
const off = { implement: false, analyze: false, taskstoissues: false }

describe("rewriteSkill", () => {
  test("replaces the upstream implement skill with the beads route", () => {
    const next = rewriteSkill({ id: "speckit-implement", content: "process tasks.md" }, on, TASKSTOISSUES_REASON)
    expect(next?.content).toBe(IMPLEMENT_REDIRECT)
    expect(next?.content?.startsWith(MARKER)).toBe(true)
  })

  test("replaces every taskstoissues name, including the spec-kit 1.2 github extension", () => {
    for (const id of TASKSTOISSUES_SKILLS)
      expect(rewriteSkill({ id, content: "x" }, on, TASKSTOISSUES_REASON)?.content).toContain(TASKSTOISSUES_REASON)
  })

  test("puts the beads route ahead of the upstream analyze command and keeps its analysis", () => {
    const upstream = "Run `check-prerequisites.sh --json --require-spec --require-tasks --include-tasks`. Abort if tasks.md is missing."
    for (const id of ["speckit-analyze", "speckit.analyze"]) {
      const content = rewriteSkill({ id, content: upstream }, on, TASKSTOISSUES_REASON)?.content
      expect(content?.startsWith(`${ANALYZE_REDIRECT}\n`)).toBe(true)
      expect(content?.endsWith(upstream)).toBe(true)
    }
    expect(ANALYZE_REDIRECT).toContain("--require-spec")
    expect(ANALYZE_REDIRECT).toContain("bd list --parent <implement-step-id>")
  })

  test("leaves rewritten, unrelated and switched-off skills alone", () => {
    expect(rewriteSkill({ id: "speckit-analyze", content: `${ANALYZE_REDIRECT}\nupstream` }, on, TASKSTOISSUES_REASON)).toBeUndefined()
    expect(rewriteSkill({ id: "speckit-analyze", content: "x" }, off, TASKSTOISSUES_REASON)).toBeUndefined()
    expect(rewriteSkill({ id: "speckit-implement", content: IMPLEMENT_REDIRECT }, on, TASKSTOISSUES_REASON)).toBeUndefined()
    expect(rewriteSkill({ id: "speckit-tasks", content: "x" }, on, TASKSTOISSUES_REASON)).toBeUndefined()
    expect(rewriteSkill({ id: "speckit-implement", content: "x" }, off, TASKSTOISSUES_REASON)).toBeUndefined()
    expect(rewriteSkill({ id: "speckit-github-taskstoissues-extra", content: "x" }, on, TASKSTOISSUES_REASON)).toBeUndefined()
  })
})
