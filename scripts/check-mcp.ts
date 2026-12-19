#!/usr/bin/env bun
/**
 * Fail when a skill or agent relies on an MCP server that no plugin registers.
 *
 * Registered servers are the enabled keys of `plugins/<name>/common/.mcp.json` (harness-kit turns them into the package's
 * `mcp-servers.ts`) and the servers a `pi-src` extension registers with `registerMcpServer(<name>, ...)`.
 * A skill or agent names a server as `mcp:<server>` or `mcp:<server>/<tool>` (a tool selector), as
 * `mcp__<server>__<tool>` (a tool name), or in prose as "`<server>` MCP server" or "MCP server `<server>`".
 * Names compare with `-` and `_` the same, because pi derives tool names from the server name.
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
  return found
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

function markdownFiles(directory: string): string[] {
  if (!existsSync(directory)) return []
  return readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .map((entry) => path.join(entry.parentPath, entry.name))
}

export function checkMcp(root: string): Finding[] {
  const plugins = readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory())
  const registered = new Set(plugins.flatMap((plugin) => registeredServers(path.join(root, plugin.name))).map(normalize))
  const findings: Finding[] = []
  for (const plugin of plugins) {
    const dir = path.join(root, plugin.name, "common")
    for (const file of [...markdownFiles(path.join(dir, "skills")), ...markdownFiles(path.join(dir, "agents"))]) {
      const seen = new Set<string>()
      for (const { server, how } of referencedServers(readFileSync(file, "utf8"))) {
        if (registered.has(normalize(server)) || seen.has(normalize(server))) continue
        seen.add(normalize(server))
        findings.push({ file: path.relative(path.join(root, ".."), file), server, how })
      }
    }
  }
  return findings
}

if (import.meta.main) {
  const root = process.argv[2] ?? path.join(import.meta.dir, "..", "plugins")
  const findings = checkMcp(root)
  for (const finding of findings) console.error(`${finding.file}: relies on MCP server "${finding.server}" (${finding.how}), which no plugin registers; add it to a plugin's common/.mcp.json or register it in pi-src`)
  if (findings.length > 0) {
    console.error(`check-mcp: ${findings.length} finding(s)`)
    process.exit(1)
  }
  console.log("check-mcp: every MCP server that a skill or agent names is registered")
}
