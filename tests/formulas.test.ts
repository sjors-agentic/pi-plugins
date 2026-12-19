import { describe, expect, test } from "bun:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { checkText } from "../scripts/check-steering.ts"

// Checks that span plugins: the formulas of every plugin follow the repository's steering rules. A plugin's own tests cover the rest
// of its formulas without importing another plugin.

const PLUGINS = path.resolve(import.meta.dir, "../plugins")

type Step = { id: string; metadata?: Record<string, unknown> }

const formulas = readdirSync(PLUGINS).flatMap((plugin) => {
  const directory = path.join(PLUGINS, plugin, "common", "formulas")
  if (!existsSync(directory)) return []
  return readdirSync(directory)
    .filter((file) => file.endsWith(".formula.toml"))
    .map((file) => {
      const text = readFileSync(path.join(directory, file), "utf8")
      return { plugin, file, text, steps: (Bun.TOML.parse(text) as { steps?: Step[] }).steps ?? [] }
    })
})

describe("formula steering", () => {
  test("formulas exist to check", () => {
    expect(formulas.length).toBeGreaterThan(0)
  })

  for (const { plugin, file, text } of formulas) {
    test(`${plugin} ${file} carries no omp steering`, () => {
      expect(checkText(file, text)).toEqual([])
    })
  }
})
