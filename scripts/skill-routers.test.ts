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

/** Every `SKILL.md` of every plugin. */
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

test("every skill is listed: no source SKILL.md sets disable-model-invocation", () => {
  // Hiding saved about 170 tokens per request and broke every route that names a skill (pi-subagents drops
  // a hidden skill from a child's prompt). A later hide is a deliberate change to this test.
  for (const skill of skillFiles())
    expect(parseSkillFile(skill.text).disableModelInvocation, `${skill.plugin}/${skill.name} sets disable-model-invocation`).toBeUndefined()
})

test("each router routes to skills of its own plugin", () => {
  for (const router of routers()) {
    expect(parseSkillFile(router.text).description?.length ?? 0, `${router.name} description`).toBeLessThanOrEqual(120)
    expect(router.rows.length).toBeGreaterThan(1)
    for (const row of router.rows) {
      const file = path.join(PLUGINS, router.plugin, "common", "skills", router.name, row)
      expect(existsSync(file), `${router.name} routes to missing ${router.plugin}/${path.basename(path.dirname(file))}`).toBe(true)
    }
  }
})

/** Every `SKILL.md` and `references/**.md` file of every skill, with the skill it belongs to. */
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

test("every ../<id>/SKILL.md path in a skill or its references exists in the built pi tree", () => {
  let paths = 0
  for (const file of skillMarkdown()) {
    for (const [, id] of file.text.matchAll(/`\.\.\/([\w-]+)\/SKILL\.md`/g)) {
      paths++
      const built = path.join(PLUGINS, file.plugin, "pi", "skills", file.skill, "..", id as string, "SKILL.md")
      expect(existsSync(built), `${file.plugin}/${file.skill} points at ../${id}/SKILL.md, missing from the built pi tree`).toBe(true)
    }
  }
  expect(paths).toBeGreaterThan(0)
})
