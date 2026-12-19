import { expect, setDefaultTimeout, test } from "bun:test"
import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { baselineTags, missingOnRemote, seedTags } from "./seed-release-tags.ts"

test("a baseline tag is <name>--v<version> for each plugin directory that has a package.json", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "seed-tags-"))
  try {
    mkdirSync(path.join(dir, "beads"))
    writeFileSync(path.join(dir, "beads", "package.json"), JSON.stringify({ name: "beads", version: "1.2.3" }))
    mkdirSync(path.join(dir, "empty"))
    writeFileSync(path.join(dir, "notes.md"), "not a plugin")
    expect(baselineTags(dir)).toEqual(["beads--v1.2.3"])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

// Real git work in a temp work repo plus a bare "origin": measured cost is well under the default, but spawn-heavy.
setDefaultTimeout(30_000)

function sh(cwd: string, ...args: string[]): string {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" })
  if (r.status !== 0) throw new Error(`git ${args.join(" ")}: ${r.stderr}`)
  return r.stdout.trim()
}

/** A work repo with two plugins and a bare origin; returns the paths. */
function fixture(): { dir: string; work: string; origin: string } {
  const dir = mkdtempSync(path.join(tmpdir(), "seed-tags-"))
  const work = path.join(dir, "work")
  const origin = path.join(dir, "origin.git")
  mkdirSync(origin)
  sh(origin, "init", "--bare", "-q")
  mkdirSync(path.join(work, "plugins"), { recursive: true })
  for (const name of ["a", "b"]) {
    mkdirSync(path.join(work, "plugins", name))
    writeFileSync(path.join(work, "plugins", name, "package.json"), JSON.stringify({ name, version: "1.0.0" }))
  }
  sh(work, "init", "-q")
  sh(work, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "--allow-empty", "-q", "-m", "x")
  sh(work, "add", ".")
  sh(work, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "plugins")
  sh(work, "remote", "add", "origin", origin)
  return { dir, work, origin }
}

const remoteTags = (origin: string) => sh(origin, "tag", "-l").split("\n").filter(Boolean).sort()

test("missingOnRemote ignores peeled entries and lists only absent tags", () => {
  const out = "abc\trefs/tags/a--v1.0.0\ndef\trefs/tags/a--v1.0.0^{}"
  expect(missingOnRemote(["a--v1.0.0", "b--v1.0.0"], out)).toEqual(["b--v1.0.0"])
  expect(missingOnRemote(["a--v1.0.0"], "")).toEqual(["a--v1.0.0"])
})

test("--push pushes baseline tags that exist locally but not on origin", () => {
  const { dir, work, origin } = fixture()
  try {
    sh(work, "tag", "a--v1.0.0")
    sh(work, "tag", "b--v1.0.0")
    const log: string[] = []
    seedTags(work, path.join(work, "plugins"), "HEAD", true, (l) => log.push(l))
    expect(remoteTags(origin)).toEqual(["a--v1.0.0", "b--v1.0.0"])
    expect(log.join("\n")).toContain("pushed 2 tag(s)")
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("--push pushes nothing when origin already has every baseline tag", () => {
  const { dir, work, origin } = fixture()
  try {
    sh(work, "tag", "a--v1.0.0")
    sh(work, "tag", "b--v1.0.0")
    sh(work, "push", "-q", "origin", "refs/tags/a--v1.0.0", "refs/tags/b--v1.0.0")
    const log: string[] = []
    seedTags(work, path.join(work, "plugins"), "HEAD", true, (l) => log.push(l))
    expect(log.join("\n")).toContain("origin already has every baseline tag")
    expect(remoteTags(origin)).toEqual(["a--v1.0.0", "b--v1.0.0"])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("--push tags and pushes when the tags exist nowhere, and only pushes the one origin lacks", () => {
  const { dir, work, origin } = fixture()
  try {
    seedTags(work, path.join(work, "plugins"), "HEAD", true, () => {})
    expect(remoteTags(origin)).toEqual(["a--v1.0.0", "b--v1.0.0"])
    sh(origin, "tag", "-d", "b--v1.0.0")
    const log: string[] = []
    seedTags(work, path.join(work, "plugins"), "HEAD", true, (l) => log.push(l))
    expect(log.join("\n")).toContain("pushed 1 tag(s)")
    expect(remoteTags(origin)).toEqual(["a--v1.0.0", "b--v1.0.0"])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test("without --push nothing reaches origin", () => {
  const { dir, work, origin } = fixture()
  try {
    seedTags(work, path.join(work, "plugins"), "HEAD", false, () => {})
    expect(remoteTags(origin)).toEqual([])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
