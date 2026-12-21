import { describe, expect, test } from "bun:test"
import { selectTests } from "./select-tests.ts"

const TESTS = [
  "lib/src/backoff.test.ts",
  "plugins/ratchet/pi-src/controller.test.ts",
  "plugins/ratchet/shared/x.test.ts",
  "plugins/delivery/shared/cleanup.test.ts",
  "tests/ratchet-e2e.test.ts",
  "tests/formulas.test.ts",
  "scripts/check-mcp.test.ts",
]

describe("selectTests", () => {
  test("a plugin source change selects that plugin's tests and its tests/<plugin>-* files, and no other plugin's", () => {
    const got = selectTests(["plugins/ratchet/pi-src/controller.ts", "plugins/ratchet/pi/extensions/ratchet.js"], TESTS)
    expect(got.all).toBe(false)
    expect(got.files).toEqual(["plugins/ratchet/pi-src/controller.test.ts", "plugins/ratchet/shared/x.test.ts", "tests/ratchet-e2e.test.ts"])
  })

  test("two plugins select the tests of both", () => {
    const got = selectTests(["plugins/ratchet/shared/a.ts", "plugins/delivery/pi-src/b.ts"], TESTS)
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
    const got = selectTests([path, "plugins/ratchet/pi-src/controller.ts"], TESTS)
    expect(got.all).toBe(true)
    expect(got.files).toEqual(TESTS)
  })

  test("an empty diff selects every test", () => {
    expect(selectTests([], TESTS).all).toBe(true)
  })

  test("docs and root markdown select nothing", () => {
    expect(selectTests(["docs/engineering.md", "README.md"], TESTS)).toMatchObject({ all: false, files: [] })
  })

  test("a changed test file selects itself", () => {
    expect(selectTests(["tests/formulas.test.ts"], TESTS).files).toEqual(["tests/formulas.test.ts"])
  })
})
