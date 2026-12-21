import { afterEach, describe, expect, test } from "bun:test"
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { installFormulas, REQUIRED_FORMULAS } from "./journeys-tool.ts"

// The wording of each refusal is part of the interface: the journeys skill reads it. The install itself is tested in
// lib/src/formulas.test.ts; these tests pin the mapping from a failure to the journeys text.

const roots: string[] = []
afterEach(() => {
  for (const root of roots.splice(0)) {
    // A test that revoked permissions gives them back, so the cleanup can remove the tree.
    for (const dir of [join(root, "repo", ".beads", "formulas"), join(root, "shipped")]) {
      try {
        chmodSync(dir, 0o755) // check-test-executables: directory permission, not a script
      } catch {}
    }
    rmSync(root, { recursive: true, force: true })
  }
})

function fixture(): { root: string; repo: string; shipped: string } {
  // The installer reports real paths, so the fixture root is canonical (a symlinked TMPDIR changes the lexical one).
  const root = realpathSync(mkdtempSync(join(tmpdir(), "journeys-install-")))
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
    expect(installFormulas(repo, false, "/", shipped)).toMatchObject({ ok: true, text: "formulas: 2 copied, 0 unchanged", copied: 2, unchanged: 0 })
    expect(installFormulas(repo, false, "/", shipped)).toMatchObject({ ok: true, text: "formulas: 0 copied, 2 unchanged", copied: 0, unchanged: 2 })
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

  test("refuses a shipped directory that does not exist", () => {
    const { root, repo } = fixture()
    expect(installFormulas(repo, false, "/", join(root, "absent")).text).toBe(`ERROR no formula sources: ${join(root, "absent")}`)
  })

  test("refuses a formulas path that is a file", () => {
    const { repo, shipped } = fixture()
    writeFileSync(join(repo, ".beads", "formulas"), "")
    expect(installFormulas(repo, false, "/", shipped).text).toBe(`ERROR unsafe formula destination: ${join(repo, ".beads", "formulas")}`)
  })

  test("refuses a symlinked required formula in the shipped directory", () => {
    const { repo, shipped } = fixture()
    const file = join(shipped, `${REQUIRED_FORMULAS[1]}.formula.toml`)
    rmSync(file)
    symlinkSync(join(shipped, `${REQUIRED_FORMULAS[0]}.formula.toml`), file)
    expect(installFormulas(repo, false, "/", shipped).text).toBe(`ERROR required formula missing or unsafe: ${file}`)
    expect(readdirSync(join(repo, ".beads"))).toEqual([])
  })

  test("collects every unsafe destination formula before refusing, in order", () => {
    const { root, repo, shipped } = fixture()
    mkdirSync(join(repo, ".beads", "formulas"))
    const first = join(repo, ".beads", "formulas", `${REQUIRED_FORMULAS[0]}.formula.toml`)
    const second = join(repo, ".beads", "formulas", `${REQUIRED_FORMULAS[1]}.formula.toml`)
    symlinkSync(join(root, "shipped", `${REQUIRED_FORMULAS[1]}.formula.toml`), first)
    mkdirSync(second)
    expect(installFormulas(repo, true, "/", shipped).text).toBe(`ERROR unsafe formula destinations: ${first}, ${second}`)
  })

  // Root ignores file modes, so these three cannot fail there.
  describe.skipIf(process.getuid?.() === 0)("a permission failure", () => {
    test("an unreadable second shipped formula is refused with its error code, and the first formula is not copied", () => {
      const { repo, shipped } = fixture()
      const second = join(shipped, `${REQUIRED_FORMULAS[1]}.formula.toml`)
      chmodSync(second, 0o000)
      try {
        const result = installFormulas(repo, false, "/", shipped)
        expect(result.text).toBe(`ERROR required formula missing or unsafe: ${second} (EACCES)`)
      } finally {
        chmodSync(second, 0o644)
      }
      expect(readdirSync(join(repo, ".beads"))).toEqual([])
    })

    test("an unreadable formulas directory is refused as unsafe destinations with its code", () => {
      const { repo, shipped } = fixture()
      const formulas = join(repo, ".beads", "formulas")
      mkdirSync(formulas)
      chmodSync(join(repo, ".beads"), 0o000)
      try {
        expect(installFormulas(repo, false, "/", shipped).text).toBe(`ERROR unsafe formula destinations: ${formulas} (EACCES)`)
      } finally {
        chmodSync(join(repo, ".beads"), 0o755) // check-test-executables: directory permission, not a script
      }
    })

    test("an unlistable shipped directory is refused as an unsafe source with its code", () => {
      const { repo, shipped } = fixture()
      chmodSync(shipped, 0o111) // check-test-executables: directory permission, not a script
      try {
        expect(installFormulas(repo, false, "/", shipped).text).toBe(`ERROR unsafe formula source: ${shipped} (EACCES)`)
      } finally {
        chmodSync(shipped, 0o755) // check-test-executables: directory permission, not a script
      }
    })

    test("a failed second write names that destination and the formula already copied", () => {
      const { repo, shipped } = fixture()
      const formulas = join(repo, ".beads", "formulas")
      mkdirSync(formulas)
      const second = join(formulas, `${REQUIRED_FORMULAS[1]}.formula.toml`)
      writeFileSync(second, "formula = \"local\"\n")
      chmodSync(second, 0o444)
      const result = installFormulas(repo, true, "/", shipped)
      expect(result.ok).toBe(false)
      expect(result.text).toBe(`ERROR cannot write formula destination: ${second} (EACCES); already copied: ${REQUIRED_FORMULAS[0]}`)
    })

    test("a formulas directory that cannot be written is refused with the write error", () => {
      const { repo, shipped } = fixture()
      const formulas = join(repo, ".beads", "formulas")
      mkdirSync(formulas)
      chmodSync(formulas, 0o555) // check-test-executables: directory permission, not a script
      const result = installFormulas(repo, false, "/", shipped)
      expect(result.ok).toBe(false)
      expect(result.text).toMatch(new RegExp(`^ERROR cannot write formula destination: ${formulas.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/.+ \\(EACCES\\)$`))
    })
  })
})
