import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test"
import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { type Change, parseNameStatus, selectTests } from "./select-tests.ts"

// The CLI tests start git and bun: 0.2 s each alone; 30 s leaves headroom for a loaded machine (AGENTS.md, Testing).
setDefaultTimeout(30_000)

const TESTS = [
  "lib/src/backoff.test.ts",
  "plugins/ratchet/pi-src/controller.test.ts",
  "plugins/ratchet/shared/x.test.ts",
  "plugins/delivery/shared/cleanup.test.ts",
  "plugins/trunk-dev/shared/flag-cleanup.test.ts",
  "tests/ratchet-e2e.test.ts",
  "tests/config.test.ts",
  "tests/renovate.test.ts",
  "tests/formula-pours-real-bd.test.ts",
  "scripts/check-mcp.test.ts",
]

const modified = (...paths: string[]): Change[] => paths.map((path) => ({ status: "M", path }))

describe("selectTests", () => {
  test("a modified plugin source selects that plugin's tests, its tests/<plugin>-* files and the plugin-reading tests, and no other plugin's", () => {
    const got = selectTests(modified("plugins/ratchet/pi-src/controller.ts", "plugins/ratchet/pi/extensions/ratchet.js"), TESTS)
    expect(got.mode).toBe("files")
    expect(got.files).toEqual([
      "plugins/ratchet/pi-src/controller.test.ts",
      "plugins/ratchet/shared/x.test.ts",
      "tests/ratchet-e2e.test.ts",
      "tests/config.test.ts",
      "tests/renovate.test.ts",
      "scripts/check-mcp.test.ts",
    ])
  })

  test("two plugins select the tests of both", () => {
    const got = selectTests(modified("plugins/ratchet/shared/a.ts", "plugins/delivery/pi-src/b.ts"), TESTS)
    expect(got.files).toContain("plugins/delivery/shared/cleanup.test.ts")
    expect(got.files).toContain("plugins/ratchet/pi-src/controller.test.ts")
    expect(got.files).not.toContain("lib/src/backoff.test.ts")
  })

  test.each([
    ["lib", "lib/src/backoff.ts"],
    ["plugin common (skills, agents, formulas)", "plugins/ratchet/common/skills/x/SKILL.md"],
    ["a script", "scripts/check-mcp.ts"],
    ["the lockfile", "bun.lock"],
    ["the workflow", ".github/workflows/ci.yml"],
    ["a path nobody maps", "something/new.txt"],
  ])("%s selects every test", (_name, path) => {
    expect(selectTests(modified(path, "plugins/ratchet/pi-src/controller.ts"), TESTS).mode).toBe("all")
  })

  test.each(["A", "D", "T"])("a file under a plugin with status %s selects every test", (status) => {
    expect(selectTests([{ status, path: "plugins/beads/shared/bd-embedded-write-runner.ts" }], TESTS).mode).toBe("all")
  })

  test("an empty diff selects every test", () => {
    expect(selectTests([], TESTS).mode).toBe("all")
  })

  test("docs and root Markdown select the plugin-reading tests only: renovate.test.ts scans Markdown", () => {
    const got = selectTests(modified("docs/engineering.md", "README.md"), TESTS)
    expect(got.files).toEqual(["tests/config.test.ts", "tests/renovate.test.ts", "scripts/check-mcp.test.ts"])
  })

  test("a changed test file selects itself", () => {
    expect(selectTests(modified("tests/ratchet-e2e.test.ts"), TESTS).files).toEqual(["tests/ratchet-e2e.test.ts"])
  })

  test("a test file added under a new plugin selects every test: the registry tests must see the new plugin", () => {
    const smoke = "plugins/new-plugin/shared/smoke.test.ts"
    expect(selectTests([{ status: "A", path: smoke }], [...TESTS, smoke]).mode).toBe("all")
  })

  test("a diff that only deletes a test file selects every test rather than none", () => {
    expect(selectTests([{ status: "D", path: "tests/gone.test.ts" }], TESTS).mode).toBe("all")
  })

  test("a test file Bun discovers by another name is in the pool", () => {
    expect(selectTests(modified("tests/x.spec.ts"), [...TESTS, "tests/x.spec.ts"]).files).toEqual(["tests/x.spec.ts"])
  })
})

describe("parseNameStatus", () => {
  test("reads status and path pairs, spaces and all", () => {
    expect(parseNameStatus("M\0plugins/a/pi-src/two words.ts\0D\0tests/b.test.ts\0")).toEqual([
      { status: "M", path: "plugins/a/pi-src/two words.ts" },
      { status: "D", path: "tests/b.test.ts" },
    ])
  })
})

describe("the CLI against a real repository", () => {
  const roots: string[] = []
  afterEach(() => {
    for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
  })

  function repo(): string {
    const root = mkdtempSync(join(tmpdir(), "select-tests-"))
    roots.push(root)
    const run = (...args: string[]) => expect(spawnSync("git", args, { cwd: root }).status).toBe(0)
    run("init", "-q", "-b", "main")
    run("config", "user.email", "t@t")
    run("config", "user.name", "t")
    mkdirSync(join(root, "plugins", "p", "common"), { recursive: true })
    mkdirSync(join(root, "plugins", "p", "shared"), { recursive: true })
    mkdirSync(join(root, "docs"))
    writeFileSync(join(root, "plugins", "p", "common", "skill.md"), "skill\n")
    writeFileSync(join(root, "plugins", "p", "shared", "a.test.ts"), "// t\n")
    writeFileSync(join(root, "plugins", "p", "shared", "two words.test.ts"), "// t\n")
    run("add", "-A")
    run("commit", "-q", "-m", "base")
    return root
  }

  const select = (root: string) => {
    const list = join(root, "..", `${root.split("/").pop()}.list`)
    const output = join(root, "..", `${root.split("/").pop()}.output`)
    // GITHUB_OUTPUT is set in CI, and the CLI then writes the mode there instead of stdout; read it from a file of our own.
    const run = spawnSync("bun", [join(import.meta.dir, "select-tests.ts"), "--base", "HEAD~1", "--list", list], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, GITHUB_OUTPUT: output },
    })
    expect(run.status, run.stderr).toBe(0)
    const mode = /^mode=(\w+)$/m.exec(readFileSync(output, "utf8"))?.[1]
    const files = readFileSync(list, "utf8")
      .split("\0")
      .filter((file) => file !== "")
    rmSync(list, { force: true })
    rmSync(output, { force: true })
    return { mode, files }
  }

  test("a file moved from plugin common into docs selects everything: a rename shows its source path", () => {
    const root = repo()
    const run = (...args: string[]) => expect(spawnSync("git", args, { cwd: root }).status).toBe(0)
    run("mv", "plugins/p/common/skill.md", "docs/skill.md")
    run("commit", "-q", "-m", "move")
    expect(select(root).mode).toBe("all")
  })

  test("changed test files select themselves, and a name with a space stays one argument", () => {
    const root = repo()
    writeFileSync(join(root, "plugins", "p", "shared", "a.test.ts"), "// changed\n")
    writeFileSync(join(root, "plugins", "p", "shared", "two words.test.ts"), "// changed\n")
    expect(spawnSync("git", ["commit", "-q", "-am", "edit"], { cwd: root }).status).toBe(0)
    const got = select(root)
    expect(got.mode).toBe("files")
    expect(got.files).toEqual(["./plugins/p/shared/a.test.ts", "./plugins/p/shared/two words.test.ts"])
  })
})
