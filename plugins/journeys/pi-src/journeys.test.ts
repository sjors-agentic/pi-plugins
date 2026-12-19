import { describe, expect, test } from "bun:test"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import journeys from "./journeys.ts"

type Tool = { name: string; execute: (...args: unknown[]) => Promise<{ content: { text: string }[] }> }

function indexTool(): Tool {
  const tools: Tool[] = []
  journeys({ registerTool: (tool: Tool) => tools.push(tool) } as never)
  const tool = tools.find((t) => t.name === "journeys_index")
  if (tool === undefined) throw new Error("journeys_index not registered")
  return tool
}

describe("journeys_index without a confirmation UI (a subagent)", () => {
  const run = async (params: Record<string, unknown>) => {
    const cwd = mkdtempSync(join(tmpdir(), "journeys-hasui-"))
    try {
      const ctx = { cwd, hasUI: false, ui: { confirm: async () => true } }
      const result = await indexTool().execute("id", { journeysDir: join(cwd, "journeys"), ...params }, undefined, undefined, ctx)
      return result.content[0]?.text ?? ""
    } finally {
      rmSync(cwd, { recursive: true, force: true })
    }
  }

  test("index is not refused: it only rewrites the derived INDEX.md", async () => {
    expect(await run({ command: "index" })).not.toContain("refused because confirmation UI is unavailable")
  })

  test("prune is refused, with or without yes", async () => {
    expect(await run({ command: "prune" })).toContain("prune refused because confirmation UI is unavailable")
    expect(await run({ command: "prune", yes: true })).toContain("prune refused because confirmation UI is unavailable")
  })
})
