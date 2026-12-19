import { expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { checkMcp, referencedServers, registeredServers } from "./check-mcp.ts"

const write = (file: string, text: string) => {
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, text)
}

test("a server is named by a selector, a tool name or an MCP server phrase", () => {
  const text = "tools: mcp:context7, mcp:aws-mcp/search\nCall `mcp__wire_dsl__render`. The `cel-expr` MCP server helps. Use the MCP server `docs`."
  expect(referencedServers(text).map((hit) => hit.server)).toEqual(["context7", "aws-mcp", "wire_dsl", "cel-expr", "docs"])
})

test("a skill that names an unregistered server fails, and - and _ are the same in a name", () => {
  const root = mkdtempSync(path.join(tmpdir(), "check-mcp-"))
  try {
    write(path.join(root, "a/common/.mcp.json"), JSON.stringify({ mcpServers: { "wire-dsl": { command: "x" }, off: { command: "y", enabled: false } } }))
    write(path.join(root, "a/pi-src/ext.ts"), 'const SERVER = "playwright"\npi.registerMcpServer(SERVER, {})\npi.registerMcpServer("inline", {})')
    write(path.join(root, "a/common/skills/s/SKILL.md"), "Use mcp__wire_dsl__render, mcp:playwright and mcp:inline/tool.")
    write(path.join(root, "b/common/agents/x.pi.md"), "tools: mcp:ghost")
    expect(registeredServers(path.join(root, "a")).sort()).toEqual(["inline", "playwright", "wire-dsl"])
    expect(checkMcp(root).map((finding) => finding.server)).toEqual(["ghost"])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test("every shipped skill and agent names only registered MCP servers", () => {
  expect(checkMcp(path.join(import.meta.dir, "..", "plugins"))).toEqual([])
})
