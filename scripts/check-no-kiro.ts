#!/usr/bin/env bun
/**
 * Fail when a tracked file mentions Kiro, KAS or Crew. This repo is pi only; the words survive only in CHANGELOG files.
 *
 *   bun scripts/check-no-kiro.ts           check the tracked files of the repository
 *   bun scripts/check-no-kiro.ts <dir>     check every file under <dir> (used by the test)
 */

import { readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"

export type Finding = { file: string; line: number; text: string }

// `Crew` and `KAS` are case-sensitive, so lower-case prose such as "the crew" passes. `kiro` matches in any case.
// check-mcp names the Kiro Crew servers (`kirocrew_*`) it rejects, so its source and test must spell them.
const SKIPPED_FILE = /(^|\/)(CHANGELOG\.md|bun\.lock|check-no-kiro(\.test)?\.ts|check-mcp(\.test)?\.ts)$/

// The checker's own name (`no-kiro`) is not a reference.
export const matches = (line: string): boolean => {
  const text = line.replaceAll("no-kiro", "")
  return /kiro/i.test(text) || /\b(KAS|Crew)\b/.test(text)
}

export function scanText(file: string, text: string): Finding[] {
  if (SKIPPED_FILE.test(file)) return []
  return text.split("\n").flatMap((line, index) => (matches(line) ? [{ file, line: index + 1, text: line.trim().slice(0, 160) }] : []))
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry === ".git") continue
    const full = path.join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

function trackedFiles(root: string): string[] {
  const result = Bun.spawnSync(["git", "ls-files", "-z"], { cwd: root })
  if (result.exitCode !== 0) return walk(root).map((file) => path.relative(root, file))
  return result.stdout.toString().split("\0").filter(Boolean)
}

export function check(root: string, files: string[]): Finding[] {
  return files.flatMap((file) => {
    const bytes = readFileSync(path.join(root, file))
    if (bytes.includes(0)) return []
    return scanText(file, bytes.toString("utf8"))
  })
}

if (import.meta.main) {
  const root = path.resolve(process.argv[2] ?? path.join(import.meta.dir, ".."))
  const files = process.argv[2] ? walk(root).map((file) => path.relative(root, file)) : trackedFiles(root)
  const findings = check(root, files)
  for (const finding of findings) console.error(`${finding.file}:${finding.line}: ${finding.text}`)
  if (findings.length > 0) {
    console.error(`\n${findings.length} reference(s) to Kiro, KAS or Crew. Remove them; only CHANGELOG files may keep them.`)
    process.exit(1)
  }
  console.log("no Kiro, KAS or Crew references")
}
