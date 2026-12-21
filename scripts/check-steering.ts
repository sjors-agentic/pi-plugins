#!/usr/bin/env bun
/**
 * Fail when shipped markdown still carries Oh My Pi steering: `skill://`, `rule://`,
 * `agent://`, `proc://` and the other omp URI schemes, omp tool names, TTSR wording, or
 * omp CLI and config paths. Shipped markdown is every `*.md` under a plugin's `skills/`
 * or `agents/` directory. A `SKILL.md` (or its OpenCode variant `SKILL.opencode.md`) must also open with YAML frontmatter that parses
 * and carries a `name` and a `description`: Claude Code and Codex read it strictly. Every
 * relative markdown link must name a file that exists; an OpenCode variant may name a file that
 * exists only as an OpenCode variant too, since both ship under their plain names. An OMP or pi variant (`<name>.omp.md`,
 * `<name>.pi.md`, which harness-kit ships to that harness alone) may name that harness's tools,
 * so only its frontmatter and links are checked. The per-file rules live in
 * `lib/src/authoring-lint/steering.ts`; this script picks the files and prints the findings.
 * The default scan also checks the wording policy of shipped Pi agents: a read-only agent carries
 * OUTPUT_FILE_RULE word for word, and an agent that writes its own files does not; the code reviewer is
 * read-only and the architect is not.
 *
 *   bun scripts/check-steering.ts           check plugins/*
 *   bun scripts/check-steering.ts <files>   check the named files
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import {
  HARNESS_VARIANT,
  type Finding as LintFinding,
  lintOmpSyntax,
  lintRelativeLinks,
  lintSkillFrontmatter,
  OPENCODE_VARIANT,
} from "../lib/src/authoring-lint.ts"
import { openCodeForms } from "./agent-files.ts"
import { type PiAgent, piAgents } from "./pi-agents.ts"

export type Finding = { file: string; line: number; match: string; reason: string }

const unlinted = (findings: LintFinding[]): Finding[] =>
  findings.map((finding) => ({ file: finding.file, line: finding.line, match: finding.match ?? "", reason: finding.message }))

/** Every steering finding in one markdown text. */
export function checkText(file: string, text: string): Finding[] {
  return unlinted(lintOmpSyntax(file, text))
}

/** Findings for a `SKILL.md` whose frontmatter is not strict YAML with a name and description. */
export function checkSkillFrontmatter(file: string, text: string): Finding[] {
  return unlinted(lintSkillFrontmatter(file, text))
}

/** Findings for relative markdown links in `file` whose target `exists` reports missing. */
export function checkLocalLinks(file: string, text: string, exists: (target: string) => boolean): Finding[] {
  return unlinted(lintRelativeLinks(file, text, exists))
}

/** The rule every read-only Pi agent carries, word for word: it has no `write` or `edit`, so its reply is the file. */
export const OUTPUT_FILE_RULE =
  "You are read-only. Write nothing yourself: your final reply, with no code fence, is saved as the output file the task names, or returned in full when it names none."

/** Findings for Pi agents whose body disagrees with their role: a read-only agent must carry OUTPUT_FILE_RULE, any other must not. */
export function checkOutputFileRule(agents: readonly PiAgent[]): Finding[] {
  return agents.flatMap((agent) => {
    const file = `plugins/${agent.plugin}/common/agents/${agent.id}.pi.md`
    const readOnly = agent.acceptanceRole === "read-only"
    const carries = agent.body.includes(OUTPUT_FILE_RULE)
    if (readOnly && !carries) return [{ file, line: 1, match: "acceptanceRole: read-only", reason: "a read-only agent must carry the output-file rule word for word" }]
    if (!readOnly && carries) return [{ file, line: 1, match: OUTPUT_FILE_RULE, reason: "an agent that writes its own files must not carry the read-only output-file rule" }]
    return []
  })
}

/** Agents whose role is fixed: the code reviewer only reads; the architect writes its design and research documents. */
export const AGENT_ROLES: Readonly<Record<string, "read-only" | "writer">> = {
  "agent-reviewer/code-reviewer": "read-only",
  "architecture/architect": "writer",
}

/** Findings for the agents in `AGENT_ROLES` whose `acceptanceRole` disagrees with the role they are meant to have. */
export function checkAgentRoles(agents: readonly PiAgent[]): Finding[] {
  return agents.flatMap((agent) => {
    const want = AGENT_ROLES[`${agent.plugin}/${agent.id}`]
    if (want === undefined || (agent.acceptanceRole === "read-only") === (want === "read-only")) return []
    const file = `plugins/${agent.plugin}/common/agents/${agent.id}.pi.md`
    return [{ file, line: 1, match: `acceptanceRole: ${agent.acceptanceRole ?? "(none)"}`, reason: `${agent.plugin}/${agent.id} must be ${want}` }]
  })
}

function walk(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) out.push(...walk(full))
    else if (entry.name.endsWith(".md")) out.push(full)
  }
  return out
}

/** The shipped markdown of every plugin under `pluginsDir`. */
export function shippedMarkdown(pluginsDir: string): string[] {
  const files: string[] = []
  for (const plugin of readdirSync(pluginsDir).sort()) {
    for (const sub of ["skills", "agents"]) {
      const dir = path.join(pluginsDir, plugin, "common", sub)
      if (existsSync(dir) && statSync(dir).isDirectory()) files.push(...walk(dir).sort())
    }
  }
  return files
}

/** The formulas of every plugin under `pluginsDir`: `common/formulas/*.formula.toml`. */
export function shippedFormulas(pluginsDir: string): string[] {
  return readdirSync(pluginsDir)
    .sort()
    .flatMap((plugin) => {
      const dir = path.join(pluginsDir, plugin, "common", "formulas")
      if (!existsSync(dir) || !statSync(dir).isDirectory()) return []
      return readdirSync(dir)
        .filter((name) => name.endsWith(".formula.toml"))
        .sort()
        .map((name) => path.join(dir, name))
    })
}

/** What the check found under `root`, and how many files it read; `argv` names files, or is empty to scan every plugin. */
export function scan(root: string, argv: string[]): { findings: Finding[]; summary: string } {
  const plugins = path.join(root, "plugins")
  const files = argv.length > 0 ? argv : shippedMarkdown(plugins)
  // Formulas carry the same steering rules; they hold no markdown links or frontmatter to check.
  const formulas = argv.length > 0 ? [] : shippedFormulas(plugins)
  const formulaFindings = formulas.flatMap((file) => {
    const name = path.relative(root, file)
    return checkText(name, readFileSync(file, "utf8"))
  })
  const findings = formulaFindings.concat(files.flatMap((file) => {
    const name = path.relative(root, path.resolve(file))
    const text = readFileSync(file, "utf8")
    // A formula named on the command line gets the same text-only check as one found by the scan.
    if (file.endsWith(".formula.toml")) return checkText(name, text)
    return [
      ...(openCodeForms("SKILL.md").includes(path.basename(file)) ? checkSkillFrontmatter(name, text) : []),
      ...(HARNESS_VARIANT.test(file) ? [] : checkText(name, text)),
      ...checkLocalLinks(file, text, (target) => existsSync(target) || (OPENCODE_VARIANT.test(file) && existsSync(openCodeForms(target)[1]))).map(
        (finding) => ({ ...finding, file: name }),
      ),
    ]
  }))
  if (argv.length === 0) {
    const agents = piAgents(plugins)
    findings.push(...checkOutputFileRule(agents), ...checkAgentRoles(agents))
  }
  const summary = argv.length > 0 ? `${files.length} file(s) clean` : `${files.length} markdown and ${formulas.length} formula file(s) clean`
  return { findings, summary }
}

function main(argv: string[]): number {
  const { findings, summary } = scan(path.resolve(import.meta.dir, ".."), argv)
  for (const finding of findings) console.error(`${finding.file}:${finding.line}: ${finding.reason}`)
  if (findings.length > 0) {
    console.error(`check-steering: ${findings.length} finding(s) in ${new Set(findings.map((f) => f.file)).size} file(s)`)
    return 1
  }
  console.log(`check-steering: ${summary}`)
  return 0
}

if (import.meta.main) process.exit(main(process.argv.slice(2)))
