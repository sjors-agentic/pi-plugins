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

/** Router members that stay listed: skills in other plugins name them, and a hidden skill cannot be read across packages. */
const LISTED_MEMBERS = new Set([
  "ci-github-actions",
  "ops-no-global-cargo-target",
  "ops-toolchain-cache-policy",
  "toolchain-api",
  "toolchain-languages",
  "toolchain-quality-observability",
])

test("each router is listed and routes to hidden skills of its own plugin, or to a listed member named elsewhere", () => {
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
      if (LISTED_MEMBERS.has(id)) expect(hidden, `${router.name} member ${id} must stay listed`).toBeUndefined()
      else expect(hidden, `${router.name} member ${id} is still listed`).toBe(true)
    }
  }
})

/** Hidden skills no router names, and the other way each one is reached. */
const OTHER_ROUTES: Record<string, (plugin: string) => boolean> = {
  // An agent lists it in its `skills:` frontmatter, so pi-subagents injects it by name.
  "review-security": (plugin) =>
    readdirSync(path.join(PLUGINS, plugin, "common", "agents")).some((file) =>
      /^skills:.*\breview-security\b/m.test(readFileSync(path.join(PLUGINS, plugin, "common", "agents", file), "utf8")),
    ),
  // The /ratchet command starts it as `/skill:ratchet`.
  ratchet: (plugin) => readFileSync(path.join(PLUGINS, plugin, "pi-src", "ratchet.ts"), "utf8").includes("/skill:ratchet"),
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
  const hidden: { plugin: string; name: string }[] = []
  for (const plugin of readdirSync(PLUGINS)) {
    const dir = path.join(PLUGINS, plugin, "common", "skills")
    if (!existsSync(dir)) continue
    for (const name of readdirSync(dir)) {
      const file = path.join(dir, name, "SKILL.md")
      if (existsSync(file) && parseSkillFile(readFileSync(file, "utf8")).disableModelInvocation) hidden.push({ plugin, name })
    }
  }
  expect(hidden.length).toBeGreaterThan(0)
  for (const { plugin, name } of hidden) {
    if (routed.has(`${plugin}/${name}`)) continue
    expect(OTHER_ROUTES[name]?.(plugin), `hidden skill ${plugin}/${name} has no router row and no listed route`).toBe(true)
  }
})
