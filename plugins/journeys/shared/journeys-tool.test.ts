import { afterEach, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { installFormulas, REQUIRED_FORMULAS } from "./journeys-tool.ts"

// The wording of each refusal is part of the interface: the journeys skill reads it. The install itself is tested in
// lib/src/formulas.test.ts; these tests pin the mapping from a failure to the journeys text.

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true })
})

function fixture(): { root: string; repo: string; shipped: string } {
  const root = mkdtempSync(join(tmpdir(), "journeys-install-"))
  roots.push(root)
  const repo = join(root, "repo")
  const shipped = join(root, "shipped")
  mkdirSync(join(repo, ".beads"), { recursive: true })
  mkdirSync(shipped)
  for (const name of REQUIRED_FORMULAS) writeFileSync(join(shipped, `${name}.formula.toml`), `formula = "${name}"\n`)
  return { root, repo, shipped }
}

describe("journeys installFormulas", () => {
  test("copies the formulas once, then reports them unchanged", () => {
    const { repo, shipped } = fixture()
    expect(installFormulas(repo, false, "/", shipped)).toMatchObject({ ok: true, text: "formulas: 2 copied, 0 unchanged" })
    expect(installFormulas(repo, false, "/", shipped)).toMatchObject({ ok: true, text: "formulas: 0 copied, 2 unchanged" })
  })

  test("refuses a repository without .beads", () => {
    const { root, shipped } = fixture()
    mkdirSync(join(root, "bare"))
    expect(installFormulas(join(root, "bare"), false, "/", shipped).text).toBe(`ERROR not a Beads workspace: ${join(root, "bare")}`)
  })

  test("refuses a symlinked formulas directory, and writes nothing through it", () => {
    const { root, repo, shipped } = fixture()
    mkdirSync(join(root, "elsewhere"))
    symlinkSync(join(root, "elsewhere"), join(repo, ".beads", "formulas"))
    expect(installFormulas(repo, true, "/", shipped)).toEqual({ ok: false, text: `ERROR unsafe symlink: ${join(repo, ".beads", "formulas")}` })
    expect(readdirSync(join(root, "elsewhere"))).toEqual([])
  })

  test("refuses a missing required formula with the required wording", () => {
    const { repo, shipped } = fixture()
    rmSync(join(shipped, `${REQUIRED_FORMULAS[0]}.formula.toml`))
    expect(installFormulas(repo, false, "/", shipped).text).toBe(`ERROR required formula missing or unsafe: ${join(shipped, `${REQUIRED_FORMULAS[0]}.formula.toml`)}`)
  })

  test("refuses a divergent copy unless force", () => {
    const { repo, shipped } = fixture()
    mkdirSync(join(repo, ".beads", "formulas"))
    const local = join(repo, ".beads", "formulas", `${REQUIRED_FORMULAS[0]}.formula.toml`)
    writeFileSync(local, "formula = \"local\"\n")
    expect(installFormulas(repo, false, "/", shipped).text).toBe(`ERROR refusing to overwrite divergent formula files: ${local}`)
    expect(installFormulas(repo, true, "/", shipped)).toMatchObject({ ok: true, copied: 2 })
  })
})
