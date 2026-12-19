#!/usr/bin/env bun
/**
 * Fail when a skill or agent relies on an MCP server that no plugin registers.
 *
 * Registered servers are the enabled keys of `plugins/<name>/common/.mcp.json` (harness-kit turns them into the package's
 * `mcp-servers.ts`) and the servers a `pi-src` extension registers with `registerMcpServer(<name>, ...)`.
 * A skill, agent or formula names a server as `mcp:<server>` or `mcp:<server>/<tool>` (a tool selector), as
 * `mcp__<server>__<tool>` (a tool name), in a front-matter list (`mcp: [a, b]`), or in prose as
 * "`<server>` MCP server" or "MCP server `<server>`".
 * Names compare with `-` and `_` the same, because pi derives tool names from the server name.
 * A server the user must supply goes into `scripts/mcp-allowlist.txt` with a reason. Kiro Crew's own servers
 * (`mcp__kirocrew_*`) are never allowed: standalone pi has none.
 *
 *   bun scripts/check-mcp.ts                check plugins/*
 *   bun scripts/check-mcp.ts <plugins-dir>  check another plugins directory
 */

import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"

export type Finding = { file: string; server: string; how: string }

export const normalize = (name: string): string => name.toLowerCase().replaceAll("-", "_")

/** The server names a markdown text relies on, with how each was named. */
export function referencedServers(text: string): { server: string; how: string }[] {
  const found: { server: string; how: string }[] = []
  for (const match of text.matchAll(/\bmcp:([A-Za-z0-9][A-Za-z0-9_-]*)(?:\/[A-Za-z0-9_*-]+)?/g)) found.push({ server: match[1] as string, how: match[0] })
  for (const match of text.matchAll(/\bmcp__([A-Za-z0-9]+(?:_[A-Za-z0-9]+)*?)__[A-Za-z0-9_*]+/g)) found.push({ server: match[1] as string, how: match[0] })
  for (const match of text.matchAll(/`([A-Za-z0-9][A-Za-z0-9_-]*)`\s+MCP(?:\s+server)?\b/gi)) found.push({ server: match[1] as string, how: match[0] })
  for (const match of text.matchAll(/\bMCP\s+server\s+`([A-Za-z0-9][A-Za-z0-9_-]*)`/gi)) found.push({ server: match[1] as string, how: match[0] })
  for (const match of text.matchAll(/^mcp:[ \t]*\[([^\]\n]*)\]/gm)) {
    for (const name of (match[1] as string).split(",").map((item) => item.trim().replace(/^["']|["']$/g, ""))) if (name) found.push({ server: name, how: match[0] })
  }
  return found
}

/** Servers a user supplies, one per line as `<server>  # <reason>`; a line without a reason is an error. */
export function parseAllowlist(text: string): string[] {
  const names: string[] = []
  for (const [index, raw] of text.split("\n").entries()) {
    const line = raw.trim()
    if (!line || line.startsWith("#")) continue
    const [name, reason] = line.split("#", 2).map((part) => part.trim())
    if (!name || !reason) throw new Error(`mcp-allowlist line ${index + 1}: write "<server>  # <reason>"`)
    names.push(name)
  }
  return names
}

/** The server names a plugin registers: its `.mcp.json` keys and the names its extensions pass to `registerMcpServer`. */
export function registeredServers(pluginDir: string): string[] {
  const names: string[] = []
  const file = path.join(pluginDir, "common", ".mcp.json")
  if (existsSync(file)) {
    const servers = (JSON.parse(readFileSync(file, "utf8")) as { mcpServers?: Record<string, { enabled?: boolean }> }).mcpServers ?? {}
    // A server with `enabled: false` is left out of the pi package, so it is not registered.
    names.push(...Object.entries(servers).filter(([, server]) => server.enabled !== false).map(([name]) => name))
  }
  const source = path.join(pluginDir, "pi-src")
  if (existsSync(source)) {
    for (const name of readdirSync(source).filter((entry) => /\.tsx?$/.test(entry) && !entry.endsWith(".test.ts"))) {
      const text = readFileSync(path.join(source, name), "utf8")
      for (const call of text.matchAll(/registerMcpServer\(\s*([A-Za-z_][A-Za-z0-9_]*|"[^"]+")/g)) {
        const arg = call[1] as string
        if (arg.startsWith('"')) names.push(arg.slice(1, -1))
        else {
          // The constant is declared in this plugin's pi-src, possibly in another file.
          for (const other of readdirSync(source).filter((entry) => /\.tsx?$/.test(entry))) {
            const declared = new RegExp(`(?:const|let)\\s+${arg}\\s*=\\s*"([^"]+)"`).exec(readFileSync(path.join(source, other), "utf8"))
            if (declared) names.push(declared[1] as string)
          }
        }
      }
    }
  }
  return names
}

function textFiles(directory: string): string[] {
  if (!existsSync(directory)) return []
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(md|toml)$/.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name))
}

export function checkMcp(root: string, allowlist: readonly string[] = []): Finding[] {
  const plugins = readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory())
  const registered = new Set([...plugins.flatMap((plugin) => registeredServers(path.join(root, plugin.name))), ...allowlist].map(normalize))
  const findings: Finding[] = []
  for (const plugin of plugins) {
    const dir = path.join(root, plugin.name)
    const sources = ["skills", "agents", "formulas"].map((name) => path.join(dir, "common", name)).concat(path.join(dir, "agents.src"))
    for (const file of sources.flatMap(textFiles)) {
      const seen = new Set<string>()
      for (const { server, how } of referencedServers(readFileSync(file, "utf8"))) {
        if ((registered.has(normalize(server)) && !normalize(server).startsWith("kirocrew_")) || seen.has(normalize(server))) continue
        seen.add(normalize(server))
        findings.push({ file: path.relative(path.join(root, ".."), file), server, how })
      }
    }
  }
  return findings
}

if (import.meta.main) {
  const root = process.argv[2] ?? path.join(import.meta.dir, "..", "plugins")
  const allowFile = path.join(import.meta.dir, "mcp-allowlist.txt")
  const findings = checkMcp(root, existsSync(allowFile) ? parseAllowlist(readFileSync(allowFile, "utf8")) : [])
  for (const finding of findings) {
    const crew = normalize(finding.server).startsWith("kirocrew_")
    console.error(`${finding.file}: relies on MCP server "${finding.server}" (${finding.how}), ${crew ? "a Kiro Crew server that standalone pi does not have; delete the line" : "which no plugin registers; add it to a plugin's common/.mcp.json, register it in pi-src, or list it in scripts/mcp-allowlist.txt with a reason"}`)
  }
  if (findings.length > 0) {
    console.error(`check-mcp: ${findings.length} finding(s)`)
    process.exit(1)
  }
  console.log("check-mcp: every MCP server that a skill or agent names is registered")
}
