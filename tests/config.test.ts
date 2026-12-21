import { expect, test } from "bun:test"
import { spawnSync } from "node:child_process"
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { loadConfig } from "@srobroek/harness-kit"
import { parse } from "yaml"

const root = path.join(import.meta.dir, "..")
const json = (file: string) => JSON.parse(readFileSync(path.join(root, file), "utf8"))

test("harness-kit.json is valid and targets pi only", () => {
  const config = loadConfig(root)
  expect(config.harnesses).toEqual(["pi"])
  expect(config.marketplace.name).toBe("pi-plugins")
})

const pluginNames = readdirSync(path.join(root, "plugins"), { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort()

type ReleaseConfig = {
  "release-type": string
  "include-component-in-tag": boolean
  "include-v-in-tag": boolean
  "tag-separator": string
  "separate-pull-requests": boolean
  "always-update": boolean
  "changelog-sections": { type: string; hidden?: boolean }[]
  packages: Record<string, { component: string }>
}
const config = json("release-please-config.json") as ReleaseConfig
const manifest = json(".release-please-manifest.json") as Record<string, string>

test("release-please releases every plugin and no other package", () => {
  expect(pluginNames.length).toBeGreaterThan(0)
  expect(Object.keys(config.packages).sort()).toEqual(pluginNames.map((name) => `plugins/${name}`))
  expect(Object.keys(manifest).sort()).toEqual(Object.keys(config.packages).sort())
})

test("the manifest holds each plugin's current version", () => {
  for (const name of pluginNames) expect(manifest[`plugins/${name}`]).toBe(json(`plugins/${name}/package.json`).version)
})

// release-please parses a tag as <component><one separator character>v<version>, so the tag <name>--v1.2.3 needs the component
// "<name>-" and the separator "-". With the component "<name>" it would not find the existing tags and would release from scratch.
test("release-please cuts tags in the existing <name>--vX.Y.Z format", () => {
  expect(config["include-component-in-tag"]).toBe(true)
  expect(config["include-v-in-tag"]).toBe(true)
  expect(config["tag-separator"]).toBe("-")
  for (const name of pluginNames) {
    const { component } = config.packages[`plugins/${name}`] ?? { component: "" }
    const version = json(`plugins/${name}/package.json`).version as string
    expect(`${component}${config["tag-separator"]}v${version}`).toBe(`${name}--v${version}`)
  }
})

// release-please opens a release only for a commit type whose changelog section is visible. The old flow cut a patch for
// refactor: and docs: too, and a minor for feat:.
test("feat, fix, refactor and docs commits release; chores do not", () => {
  const visible = (type: string) => config["changelog-sections"].some((section) => section.type === type && section.hidden !== true)
  for (const type of ["feat", "fix", "refactor", "docs"]) expect(visible(type)).toBe(true)
  for (const type of ["chore", "ci", "test", "build", "style"]) expect(visible(type)).toBe(false)
})

test("one release PR covers every changed plugin and follows main", () => {
  expect(config["separate-pull-requests"]).toBe(false)
  // Without it release-please leaves the PR branch alone when its notes are unchanged, and the regenerate jobs never run.
  expect(config["always-update"]).toBe(true)
  expect(config["release-type"]).toBe("node")
})

test("the families file lists every plugin with its tag prefix and no release candidate", () => {
  const families = parse(readFileSync(path.join(root, ".github/release-families.yml"), "utf8")) as {
    "release-workflow": string
    "release-please-config": string
    "release-please-manifest": string
    heavy: { job: string; workflow: string }
    components: { name: string; path: string; "require-rc": boolean; families: { kind: string; prefix: string }[] }[]
  }
  expect(families["release-workflow"]).toBe(".github/workflows/release.yml")
  expect(families["release-please-config"]).toBe("release-please-config.json")
  expect(families["release-please-manifest"]).toBe(".release-please-manifest.json")
  expect(families.heavy).toEqual({ job: "heavy / heavy-gate", workflow: ".github/workflows/ci.yml" })
  expect(families.components.map((component) => component.name).sort()).toEqual(pluginNames)
  for (const component of families.components) {
    expect(component.path).toBe(`plugins/${component.name}`)
    expect(component["require-rc"]).toBe(false)
    expect(component.families).toEqual([{ kind: "stable", prefix: `${component.name}--` }])
  }
})

/** A GitHub expression, built so the linter does not read it as a stray template placeholder. */
const expr = (body: string) => "$" + `{{ ${body} }}`

type Job = { needs?: string | string[]; uses?: string; if?: string; permissions?: Record<string, string> }
const release = parse(readFileSync(path.join(root, ".github/workflows/release.yml"), "utf8")) as { jobs: Record<string, Job> }
const needs = (job: Job) => [job.needs ?? []].flat()

// The heavy tier gates every publish: a failed `just verify-heavy` publishes nothing.
test("a publish waits for the heavy tier and for the release", () => {
  const publish = release.jobs.publish as Job
  expect(release.jobs.heavy?.uses).toBe("./.github/workflows/heavy.yml")
  expect(needs(publish)).toEqual(expect.arrayContaining(["please", "heavy"]))
  expect(publish.uses).toBe("./.github/workflows/publish-pi.yml")
  expect(publish.permissions?.["id-token"]).toBe("write")
  expect(release.jobs.republish?.uses).toBe("./.github/workflows/publish-pi.yml")
})

// A republish must not override the gate: the heavy tier runs on the tag first.
test("a republish publishes only the commit the heavy tier verified", () => {
  const withInputs = (name: string) => (release.jobs[name] as { with?: Record<string, string> }).with ?? {}
  expect(release.jobs["republish-heavy"]?.uses).toBe("./.github/workflows/heavy.yml")
  expect(needs(release.jobs["republish-heavy"] as Job)).toEqual(["resolve"])
  expect(needs(release.jobs.republish as Job)).toEqual(expect.arrayContaining(["resolve", "republish-heavy"]))
  // One resolution of the tag feeds both the heavy run and the publish check.
  expect(withInputs("republish-heavy").ref).toBe(expr("needs.resolve.outputs.sha"))
  expect(withInputs("republish")["expect-sha"]).toBe(expr("needs.resolve.outputs.sha"))
  expect(withInputs("publish")["expect-sha"]).toBe(expr("github.sha"))
})

// The regenerate build runs repository code, so only the push job may hold the App token.
test("the job that builds mints no App token and the job that pushes runs no build", () => {
  const jobs = parse(readFileSync(path.join(root, ".github/workflows/release.yml"), "utf8")).jobs as Record<string, { steps?: { uses?: string; run?: string }[] }>
  const text = (name: string) => JSON.stringify(jobs[name]?.steps ?? [])
  expect(text("build")).toContain("just build")
  expect(text("build")).not.toContain("create-github-app-token")
  expect(text("push")).toContain("create-github-app-token")
  expect(text("push")).not.toContain("just build")
})

test("release.yml pushes nothing to main: the release goes through a release PR", () => {
  const text = readFileSync(path.join(root, ".github/workflows/release.yml"), "utf8")
  expect(text).toContain("release-please.yml@")
  expect(text).not.toMatch(/semantic-release|harness-kit\/\.github\/workflows\/release/)
  expect(text).not.toMatch(/git push[^\n]*\bmain\b/)
})

// The republish resolves its tag once and pins heavy and the publish to that commit, so the resolver must return the
// commit of an annotated tag (its peeled line), not the tag object, and the commit of a lightweight tag.
test("the republish resolver returns the commit of an annotated and of a lightweight tag", () => {
  const jobs = parse(readFileSync(path.join(root, ".github/workflows/release.yml"), "utf8")).jobs as Record<string, { outputs?: Record<string, string>; steps?: { id?: string; run?: string }[] }>
  expect(jobs.resolve?.outputs?.sha).toBe(expr("steps.tag.outputs.sha"))
  const script = jobs.resolve?.steps?.find((step) => step.id === "tag")?.run ?? ""
  expect(script).not.toBe("")

  const dir = mkdtempSync(path.join(tmpdir(), "resolve-"))
  try {
    const git = (...args: string[]) => spawnSync("git", ["-C", path.join(dir, "remote"), "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { encoding: "utf8" })
    spawnSync("git", ["init", "-q", path.join(dir, "remote")])
    git("commit", "-q", "--allow-empty", "-m", "c")
    git("tag", "-a", "plug--v1.2.3", "-m", "annotated")
    git("tag", "plug--v1.2.4")
    git("tag", "other--v1.2.3")
    const commit = git("rev-parse", "HEAD").stdout.trim()
    // ls-remote matches the end of a ref name: this tag must not shadow plug--v1.2.4.
    git("commit", "-q", "--allow-empty", "-m", "d")
    git("tag", "-a", "nested/refs/tags/plug--v1.2.4", "-m", "nested")
    const resolve = (tag: string) => {
      const output = path.join(dir, "out")
      rmSync(output, { force: true })
      // The script reads https://github.com/<repo>.git; point that URL at the temporary repository.
      const env = {
        ...process.env,
        PLUGIN: "plug",
        TAG: tag,
        REPO: "o/r",
        GITHUB_OUTPUT: output,
        GIT_CONFIG_COUNT: "1",
        GIT_CONFIG_KEY_0: `url.${path.join(dir, "remote")}.insteadOf`,
        GIT_CONFIG_VALUE_0: "https://github.com/o/r.git",
      }
      const result = spawnSync("bash", ["-c", script], { env, encoding: "utf8" })
      return { status: result.status, sha: result.status === 0 ? readFileSync(output, "utf8").trim() : "" }
    }
    expect(resolve("plug--v1.2.3")).toEqual({ status: 0, sha: `sha=${commit}` })
    expect(resolve("plug--v1.2.4")).toEqual({ status: 0, sha: `sha=${commit}` })
    expect(resolve("plug--v9.9.9").status).not.toBe(0)
    expect(resolve("other--v1.2.3").status).not.toBe(0)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
