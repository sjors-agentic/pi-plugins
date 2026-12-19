// Creates the baseline release tag `<name>--v<version>` for every plugin that has none, at a ref (default HEAD).
//
// multi-semantic-release derives the next version of a plugin from the commits since its last tag. A repository
// that starts from existing versions has no tags, so the first release would ignore the current versions. Run this
// once on main after the first merge, before enabling the release workflow (docs/engineering.md).
//
//   bun scripts/seed-release-tags.ts [--ref <ref>] [--push]   tags the missing baselines; --push pushes them

import { spawnSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"

const root = path.resolve(import.meta.dir, "..")
const args = process.argv.slice(2)
const push = args.includes("--push")
const refAt = args.indexOf("--ref")
const ref = refAt >= 0 ? (args[refAt + 1] ?? "HEAD") : "HEAD"

function git(...gitArgs: string[]): { ok: boolean; out: string } {
  const result = spawnSync("git", gitArgs, { cwd: root, encoding: "utf8" })
  return { ok: result.status === 0, out: `${result.stdout}${result.stderr}`.trim() }
}

/** The baseline tag of every plugin directory, from its package.json name and version. */
export function baselineTags(pluginsDir: string): string[] {
  return readdirSync(pluginsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(path.join(pluginsDir, entry.name, "package.json")))
    .map((entry) => {
      const manifest = JSON.parse(readFileSync(path.join(pluginsDir, entry.name, "package.json"), "utf8")) as { name: string; version: string }
      return `${manifest.name}--v${manifest.version}`
    })
}

if (import.meta.main) {
  const created: string[] = []
  for (const tag of baselineTags(path.join(root, "plugins"))) {
    if (git("rev-parse", "--verify", "--quiet", `refs/tags/${tag}`).ok) continue
    const result = git("tag", tag, ref)
    if (!result.ok) throw new Error(`git tag ${tag} failed: ${result.out}`)
    created.push(tag)
  }
  console.log(created.length === 0 ? "every plugin already has its baseline tag" : `tagged ${ref}:\n${created.join("\n")}`)
  if (push && created.length > 0) {
    const result = git("push", "origin", ...created.map((tag) => `refs/tags/${tag}`))
    if (!result.ok) throw new Error(`pushing the tags failed: ${result.out}`)
    console.log(`pushed ${created.length} tag(s)`)
  }
}
