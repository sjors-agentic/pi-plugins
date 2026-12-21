import { beforeAll, expect, setDefaultTimeout, test } from "bun:test"
import { spawnSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

// pi runs extensions on Node. Every built bundle must load there and register on a host that records what it
// is given, with no Bun global. One node process loads all of them, so the whole check takes about a second.
setDefaultTimeout(60_000)

const ROOT = path.resolve(import.meta.dir, "..")

// The host answers every call with undefined, except the two the bundles use while registering: `registerTool`
// (recorded) and `events` (an emitter that accepts listeners).
const RUNNER = `
import { pathToFileURL } from "node:url"
const results = []
for (const file of process.argv.slice(2)) {
  const registered = []
  const emitter = { on: () => () => {}, off: () => {}, emit: () => {} }
  const host = new Proxy({}, { get: (_target, key) => (key === "registerTool" ? (tool) => registered.push(tool.name) : key === "events" ? emitter : () => undefined) })
  try {
    const mod = await import(pathToFileURL(file).href)
    await mod.default?.(host)
    results.push({ file, ok: true, tools: registered })
  } catch (error) {
    results.push({ file, ok: false, error: String(error) })
  }
}
console.log(JSON.stringify(results))
`

beforeAll(() => {
  // A missing node fails the test: a host without it proves nothing about the runtime pi uses.
  if (Bun.which("node") === null) throw new Error("node is not on PATH; .mise.toml and setup-node install it")
})

test("every built extension bundle loads and registers under node", () => {
  const bundles = [...new Bun.Glob("plugins/*/pi/extensions/*.js").scanSync({ cwd: ROOT })].sort().map((file) => path.join(ROOT, file))
  expect(bundles.length).toBeGreaterThan(20)
  const dir = mkdtempSync(path.join(tmpdir(), "node-smoke-"))
  try {
    const runner = path.join(dir, "run.mjs")
    writeFileSync(runner, RUNNER)
    const run = spawnSync("node", [runner, ...bundles], { cwd: dir, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 })
    expect(run.status, run.stderr.slice(-2000)).toBe(0)
    const results = JSON.parse(run.stdout) as { file: string; ok: boolean; error?: string }[]
    expect(results.map((result) => path.relative(ROOT, result.file))).toEqual(bundles.map((file) => path.relative(ROOT, file)))
    expect(results.filter((result) => !result.ok).map((result) => `${path.relative(ROOT, result.file)}: ${result.error}`)).toEqual([])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
