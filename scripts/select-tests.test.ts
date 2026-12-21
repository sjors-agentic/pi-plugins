import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test"
import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { type Change, parseNameStatus, selectMode } from "./select-tests.ts"

// The CLI tests start git and bun: 0.2 s each alone; 30 s leaves headroom for a loaded machine (AGENTS.md, Testing).
setDefaultTimeout(30_000)

const modified = (...paths: string[]): Change[] => paths.map((path) => ({ status: "M", path }))

describe("selectMode", () => {
  test("modified plugin sources that Bun's import graph can follow select `changed`", () => {
    expect(selectMode(modified("plugins/ratchet/pi-src/controller.ts", "plugins/delivery/shared/cleanup.test.ts"))).toBe("changed")
  })

  test("docs and root Markdown select only the plugin-reading tests: renovate.test.ts scans Markdown", () => {
    expect(selectMode(modified("docs/engineering.md", "README.md"))).toBe("readers")
  })

  test.each([
    ["lib", "lib/src/backoff.ts"],
    ["plugin common (skills, agents, formulas)", "plugins/ratchet/common/skills/x/SKILL.md"],
    ["a generated bundle", "plugins/ratchet/pi/extensions/ratchet.js"],
    ["a plugin's package.json", "plugins/ratchet/package.json"],
    ["a script", "scripts/check-mcp.ts"],
    ["a root-level test", "tests/ratchet-e2e.test.ts"],
    ["a test next to the plugin root", "plugins/new-plugin/smoke.test.ts"],
    ["the lockfile", "bun.lock"],
    ["the workflow", ".github/workflows/ci.yml"],
    ["a path nobody maps", "something/new.txt"],
  ])("%s selects every test, even beside a plugin source", (_name, path) => {
    expect(selectMode(modified(path, "plugins/ratchet/pi-src/controller.ts"))).toBe("all")
  })

  test.each(["A", "D", "T"])("a source file with status %s selects every test: the registered set can change", (status) => {
    expect(selectMode([{ status, path: "plugins/beads/shared/runner.ts" }])).toBe("all")
  })

  test("an empty diff selects every test", () => {
    expect(selectMode([])).toBe("all")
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
    writeFileSync(join(root, "plugins", "p", "shared", "a.ts"), "export {}\n")
    run("add", "-A")
    run("commit", "-q", "-m", "base")
    return root
  }

  const modeOf = (root: string, ...args: string[]) => {
    const output = join(root, "..", `${root.split("/").pop()}.output`)
    // GITHUB_OUTPUT is set in CI, and the CLI then writes the mode there instead of stdout; read it from a file of our own.
    const run = spawnSync("bun", [join(import.meta.dir, "select-tests.ts"), ...args], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, GITHUB_OUTPUT: output },
    })
    expect(run.status, run.stderr).toBe(0)
    const mode = /^mode=(\w+)$/m.exec(readFileSync(output, "utf8"))?.[1]
    rmSync(output, { force: true })
    return mode
  }

  test("a file moved from plugin common into docs selects everything: a rename shows its source path", () => {
    const root = repo()
    const run = (...args: string[]) => expect(spawnSync("git", args, { cwd: root }).status).toBe(0)
    run("mv", "plugins/p/common/skill.md", "docs/skill.md")
    run("commit", "-q", "-m", "move")
    expect(modeOf(root, "--base", "HEAD~1")).toBe("all")
  })

  test("a modified plugin source selects `changed`, and `--all` overrides it", () => {
    const root = repo()
    writeFileSync(join(root, "plugins", "p", "shared", "a.ts"), "export const x = 1\n")
    expect(spawnSync("git", ["commit", "-q", "-am", "edit"], { cwd: root }).status).toBe(0)
    expect(modeOf(root, "--base", "HEAD~1")).toBe("changed")
    expect(modeOf(root, "--base", "HEAD~1", "--all")).toBe("all")
  })

  test("a base that cannot be resolved selects everything", () => {
    expect(modeOf(repo(), "--base", "no-such-ref")).toBe("all")
  })
})
