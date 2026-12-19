import { expect, test } from "bun:test"
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { FORMULAS, FORMULAS_DIR, runSetup } from "./formulas.ts"

test("the setup list names every shipped formula and nothing else", () => {
  const shipped = readdirSync(FORMULAS_DIR)
    .filter((file) => file.endsWith(".formula.toml"))
    .map((file) => file.replace(/\.formula\.toml$/, ""))
  expect([...FORMULAS].sort() as string[]).toEqual(shipped.sort())
})

test("setup copies the formulas into .beads/formulas, then reports them unchanged", () => {
  const workspace = mkdtempSync(join(tmpdir(), "design-setup-"))
  try {
    mkdirSync(join(workspace, ".beads"))
    const first = runSetup("/unused", workspace, false)
    expect(first.ok).toBe(true)
    for (const name of FORMULAS) expect(existsSync(join(workspace, ".beads", "formulas", `${name}.formula.toml`))).toBe(true)
    expect(runSetup("/unused", workspace, false).ok).toBe(true)
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})

test("setup refuses a workspace without .beads", () => {
  const workspace = mkdtempSync(join(tmpdir(), "design-setup-"))
  try {
    const result = runSetup("/unused", workspace, false)
    expect(result.ok).toBe(false)
    expect(result.text).toStartWith("design_setup:")
  } finally {
    rmSync(workspace, { recursive: true, force: true })
  }
})
