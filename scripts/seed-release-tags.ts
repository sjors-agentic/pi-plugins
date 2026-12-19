// Creates the baseline release tag `<name>--v<version>` for every plugin that has none, at a ref (default HEAD).
//
// multi-semantic-release derives the next version of a plugin from the commits since its last tag. A repository
// that starts from existing versions has no tags, so the first release would ignore the current versions. Run this
// once on main after the first merge, before enabling the release workflow (docs/engineering.md).
//
//   bun scripts/seed-release-tags.ts [--ref <ref>] [--push]   tags the missing baselines; --push pushes every baseline tag origin lacks

import { spawnSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"

const root = path.resolve(import.meta.dir, "..")

function git(cwd: string, ...gitArgs: string[]): { ok: boolean; out: string } {
  const result = spawnSync("git", gitArgs, { cwd, encoding: "utf8" })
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

/** The baseline tags that `git ls-remote --tags origin` output does not list. */
export function missingOnRemote(tags: string[], lsRemote: string): string[] {
  const remote = new Set(
    lsRemote
      .split("\n")
      .map((line) => line.split("\t")[1]?.replace(/\^\{\}$/, ""))
      .filter((ref): ref is string => Boolean(ref)),
  )
  return tags.filter((tag) => !remote.has(`refs/tags/${tag}`))
}

/** Tags the missing baselines locally; with `push`, pushes every baseline tag origin lacks, even one that already existed locally. */
export function seedTags(cwd: string, pluginsDir: string, ref: string, push: boolean, log: (line: string) => void = console.log): void {
  const baselines = baselineTags(pluginsDir)
  const created: string[] = []
  for (const tag of baselines) {
    if (git(cwd, "rev-parse", "--verify", "--quiet", `refs/tags/${tag}`).ok) continue
    const result = git(cwd, "tag", tag, ref)
    if (!result.ok) throw new Error(`git tag ${tag} failed: ${result.out}`)
    created.push(tag)
  }
  log(created.length === 0 ? "every plugin already has its baseline tag" : `tagged ${ref}:\n${created.join("\n")}`)
  if (!push) return
  const remote = git(cwd, "ls-remote", "--tags", "origin")
  if (!remote.ok) throw new Error(`git ls-remote --tags origin failed: ${remote.out}`)
  const missing = missingOnRemote(baselines, remote.out)
  if (missing.length === 0) {
    log("origin already has every baseline tag")
    return
  }
  const result = git(cwd, "push", "origin", ...missing.map((tag) => `refs/tags/${tag}`))
  if (!result.ok) throw new Error(`pushing the tags failed: ${result.out}`)
  log(`pushed ${missing.length} tag(s) to origin:\n${missing.join("\n")}`)
}

if (import.meta.main) {
  const args = process.argv.slice(2)
  const refAt = args.indexOf("--ref")
  seedTags(root, path.join(root, "plugins"), refAt >= 0 ? (args[refAt + 1] ?? "HEAD") : "HEAD", args.includes("--push"))
}
