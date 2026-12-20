import { expect, test } from "bun:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { parseSkillFile } from "../lib/src/skill-files.ts"

const PLUGINS = path.join(import.meta.dir, "..", "plugins")
/** A router row ends in the member's file, relative to the router's own skill directory. */
const ROUTER_ROW = /^\|.*\|\s*`(\.\.\/[\w-]+\/SKILL\.md)`\s*\|\s*$/

/** Every shipped skill whose body is a "situation → Read file" table. */
function routers() {
  const out: { plugin: string; name: string; rows: string[]; text: string }[] = []
  for (const plugin of readdirSync(PLUGINS)) {
    const dir = path.join(PLUGINS, plugin, "common", "skills")
    if (!existsSync(dir)) continue
    for (const name of readdirSync(dir)) {
      const file = path.join(dir, name, "SKILL.md")
      if (!existsSync(file)) continue
      const text = readFileSync(file, "utf8")
      if (!text.includes("| Read file |")) continue
      const rows = text.split("\n").flatMap((line) => ROUTER_ROW.exec(line)?.[1] ?? [])
      out.push({ plugin, name, rows, text })
    }
  }
  return out
}

test("router skills exist", () => {
  expect(routers().length).toBeGreaterThan(0)
})

/** Every skill an agent names in its `skills:` frontmatter. pi-subagents leaves a hidden skill out of a child's prompt. */
function agentSkills(): Map<string, string[]> {
  const out = new Map<string, string[]>()
  for (const plugin of readdirSync(PLUGINS)) {
    const dir = path.join(PLUGINS, plugin, "common", "agents")
    if (!existsSync(dir)) continue
    for (const file of readdirSync(dir)) {
      const line = /^skills:\s*(.+)$/m.exec(readFileSync(path.join(dir, file), "utf8"))?.[1]
      for (const name of line?.split(",").map((word) => word.trim()).filter(Boolean) ?? []) out.set(name, [...(out.get(name) ?? []), `${plugin}/${file}`])
    }
  }
  return out
}

/** Router members that stay listed although no agent names them: skills in other plugins name them, and a hidden skill cannot be read across packages. */
const LISTED_MEMBERS = new Set([
  "ci-github-actions",
  "ops-no-global-cargo-target",
  "ops-toolchain-cache-policy",
  "toolchain-api",
  "toolchain-languages",
  "toolchain-quality-observability",
])

function skillFiles() {
  const out: { plugin: string; name: string; file: string; text: string }[] = []
  for (const plugin of readdirSync(PLUGINS)) {
    const dir = path.join(PLUGINS, plugin, "common", "skills")
    if (!existsSync(dir)) continue
    for (const name of readdirSync(dir)) {
      const file = path.join(dir, name, "SKILL.md")
      if (existsSync(file)) out.push({ plugin, name, file, text: readFileSync(file, "utf8") })
    }
  }
  return out
}

test("each router is listed and routes to hidden skills of its own plugin, or to a listed member that an agent or another plugin names", () => {
  const named = agentSkills()
  for (const router of routers()) {
    const info = parseSkillFile(router.text)
    expect(info.disableModelInvocation).toBeUndefined()
    expect(info.description?.length ?? 0, `${router.name} description`).toBeLessThanOrEqual(120)
    expect(router.rows.length).toBeGreaterThan(1)
    for (const row of router.rows) {
      const file = path.join(PLUGINS, router.plugin, "common", "skills", router.name, row)
      const id = path.basename(path.dirname(file))
      expect(existsSync(file), `${router.name} routes to missing ${router.plugin}/${id}`).toBe(true)
      const hidden = parseSkillFile(readFileSync(file, "utf8")).disableModelInvocation
      if (LISTED_MEMBERS.has(id) || named.has(id)) expect(hidden, `${router.name} member ${id} must stay listed`).toBeUndefined()
      else expect(hidden, `${router.name} member ${id} is still listed`).toBe(true)
    }
  }
})

test("no skill an agent names in skills: is hidden, because pi-subagents drops hidden skills from a child's prompt", () => {
  const hidden = new Set(skillFiles().filter((skill) => parseSkillFile(skill.text).disableModelInvocation).map((skill) => skill.name))
  for (const [name, agents] of agentSkills()) expect(hidden.has(name), `${name} is hidden but ${agents.join(", ")} names it`).toBe(false)
})

/** Hidden skills no router names, and the other way each one is reached. */
const OTHER_ROUTES: Record<string, (plugin: string) => boolean> = {
  // The /ratchet command starts it as `/skill:ratchet`, and `ratchet_command` returns the file's path.
  ratchet: (plugin) => {
    const source = readFileSync(path.join(PLUGINS, plugin, "pi-src", "ratchet.ts"), "utf8")
    return source.includes("/skill:ratchet") && source.includes("ratchetSkillPath()")
  },
}

test("every hidden skill is reachable: from a router by a relative path that exists in the built pi tree, or by its listed route", () => {
  const routed = new Set<string>()
  for (const router of routers()) {
    for (const row of router.rows) {
      const built = path.join(PLUGINS, router.plugin, "pi", "skills", router.name, row)
      expect(existsSync(built), `${router.name} row ${row} is missing from the built pi tree`).toBe(true)
      routed.add(`${router.plugin}/${path.basename(path.dirname(row))}`)
    }
  }
  const hidden = skillFiles().filter((skill) => parseSkillFile(skill.text).disableModelInvocation)
  expect(hidden.length).toBeGreaterThan(0)
  for (const { plugin, name } of hidden) {
    if (routed.has(`${plugin}/${name}`)) continue
    expect(OTHER_ROUTES[name]?.(plugin), `hidden skill ${plugin}/${name} has no router row and no listed route`).toBe(true)
  }
})

/** A hidden skill's name that a skill uses for something else, with the reason. */
const NOT_THE_SKILL: Record<string, string> = {
  ratchet: "the `ratchet` tool that pins GitHub Actions, not this plugin's skill",
}

/** Every `SKILL.md` and `references/**.md` file of every skill, with the skill directory it is read from. */
function skillMarkdown() {
  const out: { plugin: string; skill: string; file: string; text: string }[] = []
  const walk = (plugin: string, skill: string, dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(plugin, skill, file)
      else if (entry.name.endsWith(".md") && (dir.endsWith(skill) ? entry.name === "SKILL.md" : file.includes(`${path.sep}references${path.sep}`)))
        out.push({ plugin, skill, file, text: readFileSync(file, "utf8") })
    }
  }
  for (const { plugin, name } of skillFiles()) walk(plugin, name, path.join(PLUGINS, plugin, "common", "skills", name))
  return out
}

test("a hidden skill is named in backticks by no other skill, but by a ../<id>/SKILL.md path that exists in the built pi tree", () => {
  const files = skillMarkdown()
  const hidden = skillFiles().filter((skill) => parseSkillFile(skill.text).disableModelInvocation && !NOT_THE_SKILL[skill.name])
  expect(hidden.length).toBeGreaterThan(0)
  for (const target of hidden) {
    const byName = new RegExp(`\`${target.name}\``)
    for (const other of files.filter((file) => file.skill !== target.name || file.plugin !== target.plugin))
      expect(byName.test(other.text), `${other.plugin}/${other.skill} (${path.relative(PLUGINS, other.file)}) names hidden skill ${target.plugin}/${target.name}; use ../${target.name}/SKILL.md relative to the skill directory, or the plugin's guide`).toBe(false)
  }
  let paths = 0
  for (const file of files) {
    for (const [, id] of file.text.matchAll(/`\.\.\/([\w-]+)\/SKILL\.md`/g)) {
      paths++
      const built = path.join(PLUGINS, file.plugin, "pi", "skills", file.skill, "..", id as string, "SKILL.md")
      expect(existsSync(built), `${file.plugin}/${file.skill} points at ../${id}/SKILL.md, missing from the built pi tree`).toBe(true)
    }
  }
  expect(paths).toBeGreaterThan(0)
})
