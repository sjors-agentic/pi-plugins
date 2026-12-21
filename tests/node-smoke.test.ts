import { beforeAll, expect, setDefaultTimeout, test } from "bun:test"
import { spawnSync } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

// pi runs extensions on Node. Every built bundle must import there and its factory must complete on a host that
// records what it is given, with no Bun global. One node process imports every bundle and awaits its factory, so the check takes about a
// second. It proves that each bundle imports and its factory returns without throwing. It does not prove that a tool
// is registered: a factory may register inside a session event this host never fires, and one factory registers nothing.
setDefaultTimeout(60_000)

const ROOT = path.resolve(import.meta.dir, "..")

// The host answers every call with undefined, except the two the bundles use while registering: `registerTool`
// (recorded) and `events` (an emitter that accepts listeners).
const RUNNER = `
import { pathToFileURL } from "node:url"
import { writeFileSync } from "node:fs"
const results = []
for (const file of process.argv.slice(2)) {
  const registered = []
  const emitter = { on: () => () => {}, off: () => {}, emit: () => {} }
  const host = new Proxy({}, { get: (_target, key) => (key === "registerTool" ? (tool) => registered.push(tool.name) : key === "events" ? emitter : () => undefined) })
  try {
    const mod = await import(pathToFileURL(file).href)
    await mod.default(host)
    results.push({ file, ok: true, tools: registered })
  } catch (error) {
    results.push({ file, ok: false, error: String(error) })
  }
}
writeFileSync(process.env.SMOKE_RESULTS, JSON.stringify(results))
`

beforeAll(() => {
  // A missing node fails the test: a host without it proves nothing about the runtime pi uses.
  if (Bun.which("node") === null) throw new Error("node is not on PATH: install the Node version in package.json engines (CI: actions/setup-node)")
})

test("every built extension bundle imports and its default factory completes under node", () => {
  const bundles = [...new Bun.Glob("plugins/*/pi/extensions/*.js").scanSync({ cwd: ROOT })].sort().map((file) => path.join(ROOT, file))
  expect(bundles.length).toBeGreaterThan(20)
  const dir = mkdtempSync(path.join(tmpdir(), "node-smoke-"))
  try {
    const runner = path.join(dir, "run.mjs")
    writeFileSync(runner, RUNNER)
    const resultsFile = path.join(dir, "results.json")
    // A bundle that leaves a timer or a socket open would keep node alive after the runner is done: bound it, and kill it.
    // PI_SUBAGENT_CHILD is cleared so a bundle takes its normal-session path (herdr-core returns early in a child).
    const run = spawnSync("node", [runner, ...bundles], {
      cwd: dir,
      encoding: "utf8",
      timeout: 30_000,
      killSignal: "SIGKILL",
      maxBuffer: 16 * 1024 * 1024,
      env: { ...process.env, SMOKE_RESULTS: resultsFile, PI_SUBAGENT_CHILD: "" },
    })
    expect(run.error?.message ?? run.signal ?? run.status, run.stderr.slice(-2000)).toBe(0)
    const results = JSON.parse(readFileSync(resultsFile, "utf8")) as { file: string; ok: boolean; error?: string }[]
    expect(results.map((result) => path.relative(ROOT, result.file))).toEqual(bundles.map((file) => path.relative(ROOT, file)))
    expect(results.filter((result) => !result.ok).map((result) => `${path.relative(ROOT, result.file)}: ${result.error}`)).toEqual([])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
