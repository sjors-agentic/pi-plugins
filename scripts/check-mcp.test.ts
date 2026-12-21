import { expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { checkMcp, parseAllowlist, referencedServers, registeredServers } from "./check-mcp.ts"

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

test("a front-matter list, an agents.src file and a formula count, and the allowlist covers a user-supplied server", () => {
  const root = mkdtempSync(path.join(tmpdir(), "check-mcp-"))
  try {
    write(path.join(root, "a/common/.mcp.json"), JSON.stringify({ mcpServers: { known: { command: "x" } } }))
    write(path.join(root, "a/agents.src/x.md"), "---\nmcp: [known, ghost-one]\n---\nbody")
    write(path.join(root, "a/common/formulas/f.formula.toml"), 'description = "Use mcp__ghost_two__run and mcp__supplied__run"')
    expect(referencedServers("---\nmcp: [a, \"b\"]\n---").map((hit) => hit.server)).toEqual(["a", "b"])
    expect(checkMcp(root, ["supplied"]).map((finding) => finding.server).sort()).toEqual(["ghost-one", "ghost_two"])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test("a Kiro Crew server fails even when something registers it", () => {
  const root = mkdtempSync(path.join(tmpdir(), "check-mcp-"))
  try {
    write(path.join(root, "a/common/.mcp.json"), JSON.stringify({ mcpServers: { kirocrew_core: { command: "x" } } }))
    write(path.join(root, "a/common/skills/s/SKILL.md"), "Call mcp__kirocrew_core__spawn_run.")
    expect(checkMcp(root, ["kirocrew_core"]).map((finding) => finding.server)).toEqual(["kirocrew_core"])
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test("an allowlist line needs a reason", () => {
  expect(parseAllowlist("# header\n\nsupplied  # the user runs it\n")).toEqual(["supplied"])
  expect(() => parseAllowlist("supplied\n")).toThrow("line 1")
})

// The strict form: no allowlist, so an allowlisted server that no plugin registers cannot hide a reference here.
test("every shipped skill and agent names only registered MCP servers", () => {
  expect(checkMcp(path.join(import.meta.dir, "..", "plugins"))).toEqual([])
})
