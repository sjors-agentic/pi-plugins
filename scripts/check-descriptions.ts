#!/usr/bin/env bun
/**
 * Keep what our plugins add to every model request small. Fails when:
 *
 * - a tool's first description line runs past TOOL_FIRST_LINE characters, or its input schema past
 *   TOOL_SCHEMA characters (pi sends every registered tool's full definition on each request);
 * - a skill description runs past SKILL_DESCRIPTION, or an agent description past
 *   AGENT_DESCRIPTION (both are listed on every request);
 * - a `shared/instructions/*.md` block that a hook adds to the system prompt runs past
 *   CONTEXT_BLOCK characters.
 *
 * Tools are read by running each pi extension's default export against a recording stand-in for the
 * extension API, so no host, model or network is involved; everything else is read from the files. The
 * per-file rules live in `lib/src/authoring-lint/descriptions.ts`; this script walks the plugins.
 *
 *   bun scripts/check-descriptions.ts                check plugins/*
 *   bun scripts/check-descriptions.ts <plugins-dir>  check another plugins directory
 */

import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import {
  type Finding as LintFinding,
  lintAgentDescription,
  lintContextBlock,
  lintSkillDescription,
  lintTool,
  type ToolInfo,
} from "../lib/src/authoring-lint.ts"
import { parseSkillFile } from "../lib/src/skill-files.ts"
import { readBuild } from "./build.ts"

export { AGENT_DESCRIPTION, CONTEXT_BLOCK, SKILL_DESCRIPTION, TOOL_FIRST_LINE, type ToolInfo } from "../lib/src/authoring-lint.ts"

/** Findings that are accepted for now, by `<kind>:<name>`, each with the reason. */
const EXEMPT: Record<string, string> = {
  "tool:git_read": "pi tool text that predates this check; trim it in the description follow-up",
  "tool:beads_preflight": "pi tool text that predates this check; trim it in the description follow-up",
  "tool:challenge_scan": "pi tool text that predates this check; trim it in the description follow-up",
  "tool:dep_scan": "pi tool text that predates this check; trim it in the description follow-up",
  "tool:dep_apply": "pi tool text that predates this check; trim it in the description follow-up",
  "tool:find_tools_scan": "pi tool text that predates this check; trim it in the description follow-up",
  "tool:journeys_index": "pi tool text that predates this check; trim it in the description follow-up",
  "tool:journey_install_formulas": "pi tool text that predates this check; trim it in the description follow-up",
  "tool:parley_ask": "pi tool text that predates this check; trim it in the description follow-up",
  "tool:safety_secret_store": "pi tool text that predates this check; trim it in the description follow-up",
  "tool:worktrunk_preflight": "pi tool text that predates this check; trim it in the description follow-up",
  "block:speckit-beads/speckit-workflow.md":
    "added only in SpecKit repositories, and its MUST rules redirect the upstream /speckit.* skills on every turn",
}

export type Finding = { key: string; where: string; reason: string }

const keyed = (key: string, findings: LintFinding[]): Finding[] =>
  findings.map((finding) => ({ key, where: finding.file, reason: finding.message }))

/** Findings for one registered tool. */
export function checkTool(plugin: string, tool: ToolInfo): Finding[] {
  return keyed(`tool:${tool.name}`, lintTool(`plugins/${plugin} tool ${tool.name}`, { ...tool, options: { codemode: false } }, true))
}

/** Findings for one `SKILL.md`. */
export function checkSkill(file: string, text: string): Finding[] {
  return keyed(`skill:${parseSkillFile(text).name}`, lintSkillDescription(file, text))
}

/** Findings for one agent file. */
export function checkAgent(file: string, text: string): Finding[] {
  return keyed(`agent:${path.basename(file, ".pi.md")}`, lintAgentDescription(file, text))
}

/** Findings for one context-hook instructions block. */
export function checkBlock(plugin: string, name: string, text: string): Finding[] {
  return keyed(`block:${plugin}/${name}`, lintContextBlock(`plugins/${plugin}/shared/instructions/${name}`, text))
}

/** Drop the exempt findings, and report an exemption that no longer matches a finding. */
export function unexempted(findings: readonly Finding[], exempt: Record<string, string> = EXEMPT): Finding[] {
  const keys = new Set(findings.map((finding) => finding.key))
  const stale = Object.keys(exempt)
    .filter((key) => !keys.has(key))
    .map((key) => ({ key, where: "scripts/check-descriptions.ts", reason: `exemption ${key} matches nothing; remove it` }))
  return [...findings.filter((finding) => exempt[finding.key] === undefined), ...stale]
}

function files(directory: string, keep: (name: string) => boolean): string[] {
  if (!existsSync(directory)) return []
  return readdirSync(directory)
    .filter(keep)
    .sort()
    .map((name) => path.join(directory, name))
}

type PiTool = { name?: unknown; description?: unknown; parameters?: unknown }

/** The tools a plugin's pi extensions register, read by calling each extension with a recording API stand-in. */
async function pluginTools(root: string, plugin: string): Promise<{ tools: ToolInfo[]; problems: Finding[] }> {
  const dir = path.join(root, plugin)
  const tools: ToolInfo[] = []
  const problems: Finding[] = []
  const build = readBuild(dir)
  for (const [out, source] of Object.entries(build?.piEntries ?? {})) {
    const entry = ["ts", "tsx"].map((ext) => path.join(dir, "pi-src", `${source}.${ext}`)).find(existsSync)
    if (entry === undefined) continue
    const registered: PiTool[] = []
    // SAFETY: the stand-in answers every other API call with a no-op function; only registerTool is recorded.
    const pi = new Proxy({ registerTool: (tool: PiTool) => void registered.push(tool), events: { on: () => () => {}, emit: () => {} } } as Record<string | symbol, unknown>, {
      get: (target, key) => (key in target ? target[key] : () => {}),
    })
    try {
      const module = (await import(entry)) as { default?: (api: unknown) => unknown }
      if (typeof module.default === "function") await module.default(pi)
    } catch (error) {
      problems.push({ key: `extension:${plugin}/${out}`, where: `plugins/${plugin}/pi-src/${source}`, reason: `could not register its tools to check them: ${(error as Error).message}` })
    }
    for (const tool of registered) tools.push({ name: String(tool.name), description: String(tool.description ?? ""), input: tool.parameters } as unknown as ToolInfo)
  }
  return { tools, problems }
}

export async function checkPlugins(root: string): Promise<Finding[]> {
  const findings: Finding[] = []
  for (const plugin of readdirSync(root).sort()) {
    if (!existsSync(path.join(root, plugin, "package.json"))) continue
    const { tools, problems } = await pluginTools(root, plugin)
    findings.push(...problems)
    for (const tool of tools) findings.push(...checkTool(plugin, tool))
    for (const skill of files(path.join(root, plugin, "common", "skills"), () => true)) {
      const file = ["SKILL.pi.md", "SKILL.md"].map((name) => path.join(skill, name)).find(existsSync)
      if (file !== undefined) findings.push(...checkSkill(file, readFileSync(file, "utf8")))
    }
    for (const file of files(path.join(root, plugin, "common", "agents"), (name) => name.endsWith(".pi.md")))
      findings.push(...checkAgent(file, readFileSync(file, "utf8")))
    for (const file of files(path.join(root, plugin, "shared", "instructions"), (name) => name.endsWith(".md")))
      findings.push(...checkBlock(plugin, path.basename(file), readFileSync(file, "utf8")))
  }
  return findings
}

if (import.meta.main) {
  const root = process.argv[2] ?? path.join(import.meta.dir, "..", "plugins")
  const findings = unexempted(await checkPlugins(root))
  for (const finding of findings) console.error(`${finding.where}: ${finding.reason}`)
  if (findings.length > 0) {
    console.error(`check-descriptions: ${findings.length} finding(s)`)
    process.exit(1)
  }
  console.log("check-descriptions: tools, skills, agents and context blocks are within their limits")
  process.exit(0)
}
