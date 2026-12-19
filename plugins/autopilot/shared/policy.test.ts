import { afterAll, beforeAll, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { endsWithQuestion, holdsLane, identifyRoot, isAskTool, ownWorktreeAsk, recordableLane, reviewExportAsk, rootIntact } from "./policy.ts"

test.each([
  ["question", true],
  ["parley_ask", true],
  ["parley.wait", true],
  ["tools.parley_end", true],
  ["ask_question", true],
  ["read", false],
  ["autopilot_log", false],
])("isAskTool(%p) is %p", (tool, expected) => {
  expect(isAskTool(tool)).toBe(expected)
})

test.each([
  ["explore", false],
  ["code-reviewer", false],
  ["researcher", false],
  ["scout", false],
  ["coder", true],
  ["general", true],
  [undefined, true],
])("holdsLane(%p) is %p", (agent, expected) => {
  expect(holdsLane(agent)).toBe(expected)
})

test.each([
  ["Done. Should I also update the docs?", true],
  ["Plan:\n\nLet me know which one you prefer.", true],
  ["Closed the bead. What is left: nothing?\n\nMoving on to the next item.", false],
  ["", false],
])("endsWithQuestion(%p)", (text, expected) => {
  expect(endsWithQuestion(text)).toBe(expected)
})

// --- auto-allow of the run's own worktrees ---------------------------------------------------

let base: string
let lane: string
let alias: string
let outside: string
const canon = (path: string): string | undefined => {
  try {
    return realpathSync(path)
  } catch {
    return undefined
  }
}

beforeAll(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), "autopilot-policy-")))
  lane = join(base, "lane")
  outside = join(base, "outside")
  alias = join(base, "alias")
  mkdirSync(lane)
  mkdirSync(`${lane}-x`)
  mkdirSync(outside)
  symlinkSync(outside, join(lane, "escape"))
  symlinkSync(lane, alias)
})

afterAll(() => rmSync(base, { recursive: true, force: true }))

const asks = (resources: string[], over: { action?: string; effect?: "allow" | "deny" | "ask"; roots?: string[] } = {}) =>
  ownWorktreeAsk({ action: over.action ?? "external_directory", effect: over.effect ?? "ask", resources, roots: over.roots ?? [lane], canon })

test.each([
  ["a recorded root", () => [`${lane}/*`], true],
  ["a symlink alias of a recorded root (the /local/home vs /home mismatch)", () => [`${alias}/*`], true],
  ["a sibling that only shares the prefix", () => [`${lane}-x/*`], false],
  ["a path under the root", () => [`${lane}/src/*`], false],
  ["a symlink inside the root that leads outside", () => [`${lane}/escape/*`], false],
  ["a root that is not recorded", () => [`${outside}/*`], false],
  ["a wildcard root", () => [`${base}/la*/*`], false],
  ["a single-character wildcard root", () => [`${base}/lan?/*`], false],
  ["a root with no trailing /*", () => [lane], false],
  ["a relative root", () => ["lane/*"], false],
  ["a root that does not exist", () => [`${base}/gone/*`], false],
  ["two resources when one is not recorded", () => [`${lane}/*`, `${outside}/*`], false],
  ["no resources", () => [], false],
])("external_directory ask for %s: allowed is %p", (_name, resources, expected) => {
  expect(asks(resources())).toBe(expected)
})

test.each(["allow", "deny"] as const)("an external_directory %s effect is not touched", (effect) => {
  expect(asks([`${lane}/*`], { effect })).toBe(false)
})

test.each(["shell", "edit", "delivery_land", "read"])("a %s ask for a recorded root is not touched", (action) => {
  expect(asks([`${lane}/*`], { action })).toBe(false)
})

test("no recorded roots allows nothing", () => {
  expect(asks([`${lane}/*`], { roots: [] })).toBe(false)
})

// --- root identity and lane recording --------------------------------------------------------

const probe =
  (table: Record<string, { dir?: boolean; link?: boolean; dev?: string; ino?: string }>) =>
  (path: string) => {
    const entry = table[path]
    return entry === undefined ? undefined : { isDirectory: entry.dir ?? true, isSymbolicLink: entry.link ?? false, dev: entry.dev ?? "1", ino: entry.ino ?? "10" }
  }
const real = (map: Record<string, string>) => (path: string) => map[path]

test("identifyRoot records the real path with dev and ino of a plain directory", () => {
  expect(identifyRoot("/w/a", probe({ "/w/a": {} }), real({ "/w/a": "/real/a" }))).toEqual({ path: "/w/a", real: "/real/a", dev: "1", ino: "10" })
})

test.each([
  ["a symlink", { "/w/a": { link: true } }],
  ["a file", { "/w/a": { dir: false } }],
  ["a path that does not exist", {}],
])("identifyRoot refuses %s", (_name, table) => {
  expect(identifyRoot("/w/a", probe(table), real({ "/w/a": "/real/a" }))).toBeUndefined()
})

describe("rootIntact", () => {
  const recorded = { path: "/w/a", real: "/real/a", dev: "1", ino: "10" }
  const canonical = real({ "/w/a": "/real/a" })
  test.each([
    ["the same directory", { "/w/a": {} }, canonical, true],
    ["removed", {}, canonical, false],
    ["replaced by a symlink", { "/w/a": { link: true } }, real({ "/w/a": "/elsewhere" }), false],
    ["replaced by a symlink to the same place", { "/w/a": { link: true } }, canonical, false],
    ["recreated with another inode", { "/w/a": { ino: "11" } }, canonical, false],
    ["on another device", { "/w/a": { dev: "2" } }, canonical, false],
    ["resolving elsewhere", { "/w/a": {} }, real({ "/w/a": "/real/b" }), false],
    ["replaced by a file", { "/w/a": { dir: false } }, canonical, false],
  ])("%s", (_name, table, canon, expected) => {
    expect(rootIntact(recorded, probe(table), canon)).toBe(expected)
  })
})

describe("recordableLane", () => {
  const base = { agent: "coder", directory: "/w/a", listed: new Set(["/real/a", "/real/main"]), primary: new Set(["/real/main"]), canon: real({ "/w/a": "/real/a", "/w/main": "/real/main", "/w/gone": "/real/gone" }), linked: (dir: string) => dir !== "/w/main" }
  test("a writer in a listed, linked, non-primary worktree is recorded", () => {
    expect(recordableLane(base)).toBe(true)
  })
  test.each(["explore", "researcher", "code-reviewer", "pr-reviewer", "security-auditor", "scout", "debug", "operator", "plan"])("a %s lane is not recorded", (agent) => {
    expect(recordableLane({ ...base, agent })).toBe(false)
  })
  test("the primary checkout is not recorded, even though the project lists it", () => {
    expect(recordableLane({ ...base, directory: "/w/main" })).toBe(false)
  })
  test("a directory the project does not list is not recorded", () => {
    expect(recordableLane({ ...base, directory: "/w/gone" })).toBe(false)
  })
  test("a directory without a linked-worktree marker is not recorded", () => {
    expect(recordableLane({ ...base, linked: () => false })).toBe(false)
  })
})

// --- read access to the exported review directory ----------------------------------------------

describe("reviewExportAsk", () => {
  let review: string
  beforeAll(() => {
    review = join(base, "run", "review")
    mkdirSync(join(review, "abc", "files", "src"), { recursive: true })
    symlinkSync(outside, join(review, "abc", "escape"))
    symlinkSync(review, join(base, "review-alias"))
  })
  const reviewAsk = (resources: string[], over: { action?: string; effect?: "allow" | "deny" | "ask"; root?: string | undefined } = {}) =>
    reviewExportAsk({ action: over.action ?? "external_directory", effect: over.effect ?? "ask", resources, root: "root" in over ? over.root : review, canon })

  test.each([
    ["the review directory", () => [`${review}/*`], true],
    ["an exported directory", () => [`${review}/abc/files/src/*`], true],
    ["a symlink alias of the review directory", () => [`${join(base, "review-alias")}/*`], true],
    ["a sibling that only shares the prefix", () => [`${review}-x/*`], false],
    ["the run directory above it", () => [`${join(base, "run")}/*`], false],
    ["a `..` climb out of it", () => [`${review}/abc/../../*`], false],
    ["a symlink inside it that leads outside", () => [`${review}/abc/escape/*`], false],
    ["a wildcard in the directory", () => [`${review}/a*/*`], false],
    ["a single-character wildcard", () => [`${review}/ab?/*`], false],
    ["no trailing /*", () => [review], false],
    ["a relative directory", () => ["review/*"], false],
    ["a directory that does not exist", () => [`${review}/gone/*`], false],
    ["two resources when one is outside", () => [`${review}/*`, `${outside}/*`], false],
    ["no resources", () => [], false],
  ])("external_directory ask for %s: allowed is %p", (_name, resources, expected) => {
    expect(reviewAsk(resources())).toBe(expected)
  })

  test.each(["allow", "deny"] as const)("an external_directory %s effect is not touched", (effect) => {
    expect(reviewAsk([`${review}/*`], { effect })).toBe(false)
  })

  test.each(["shell", "edit", "autopilot_merge", "read"])("a %s ask for the review directory is not touched", (action) => {
    expect(reviewAsk([`${review}/*`], { action })).toBe(false)
  })

  test("a run with no usable review directory allows nothing", () => {
    expect(reviewAsk([`${review}/*`], { root: undefined })).toBe(false)
  })
})
