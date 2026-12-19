import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test"
import { cpSync, mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

// bd 1.4.0 fills `{{var}}` into step labels and metadata (gastownhall/beads#5754); 1.3.x left them literal.
// A free-text title is not a safe label (a comma breaks `bd list --label`, 255 characters fails the pour), so only
// the spec id of the speckit formulas is a label.
// Pours the shipped formulas into a scratch embedded store with a real bd. Skipped without bd 1.4.0 or later.
// Measured: one `bd init` plus two pours took about 6 s on an idle machine.
setDefaultTimeout(60_000)

const PLUGINS = path.resolve(import.meta.dir, "../plugins")

function bdVersion(): [number, number] | undefined {
  if (Bun.which("bd") === null) return undefined
  const match = /(\d+)\.(\d+)\.\d+/.exec(String(Bun.spawnSync(["bd", "--version"], { stdout: "pipe", stderr: "pipe" }).stdout))
  return match ? [Number(match[1]), Number(match[2])] : undefined
}

const version = bdVersion()
const supported = version !== undefined && (version[0] > 1 || (version[0] === 1 && version[1] >= 4))

type Issue = { id: string; labels?: string[]; metadata?: Record<string, unknown> }

describe.skipIf(!supported)("shipped formulas against a real bd 1.4.0 or later", () => {
  const root = mkdtempSync(path.join(tmpdir(), "formula-vars-"))
  afterAll(() => rmSync(root, { recursive: true, force: true }))
  const env = {
    PATH: process.env.PATH ?? "",
    HOME: root,
    BEADS_DOLT_SHARED_SERVER: "",
    GIT_AUTHOR_NAME: "t",
    GIT_AUTHOR_EMAIL: "t@example.com",
    GIT_COMMITTER_NAME: "t",
    GIT_COMMITTER_EMAIL: "t@example.com",
  }
  const bd = (args: string[]): string => {
    const result = Bun.spawnSync(["bd", ...args], { cwd: root, env, stdout: "pipe", stderr: "pipe" })
    expect(result.exitCode, `bd ${args.join(" ")}: ${String(result.stderr)}`).toBe(0)
    return String(result.stdout)
  }
  const listed = (label: string): Issue[] => JSON.parse(bd(["list", "--all", "--limit", "0", "--label", label, "--json"]))

  // One scratch store for the file. Each test pours its own formula with its own vars and reads back only what
  // it poured, so any test runs alone (`bun test -t '<name>'`) and in any order.
  beforeAll(() => {
    Bun.spawnSync(["git", "init", "-q"], { cwd: root, env })
    bd(["init", "--non-interactive", "--skip-hooks", "--skip-agents", "-p", "fm"])
    const formulas = path.join(root, ".beads", "formulas")
    mkdirSync(formulas, { recursive: true })
    for (const file of ["beads/common/formulas/beads-feature.formula.toml", "speckit-beads/common/formulas/speckit-lean.formula.toml"])
      cpSync(path.join(PLUGINS, file), path.join(formulas, path.basename(file)))
  })

  const pourLean = (feature: string) =>
    Bun.spawnSync(
      ["bd", "mol", "pour", "speckit-lean", "--var", `feature=${feature}`, "--var", "autonomous=no", "--var", `title=${feature} (speckit-lean)`],
      { cwd: root, env, stdout: "pipe", stderr: "pipe" },
    )

  test("beads-feature pours a comma title and a 245-character title, and no label carries the title", () => {
    bd(["mol", "pour", "beads-feature", "--var", "title=Login, page"])
    bd(["mol", "pour", "beads-feature", "--var", `title=${"x".repeat(245)}`])
    const steps = listed("feature:design")
    expect(steps.length).toBe(2)
    const labels = JSON.parse(bd(["list", "--all", "--limit", "0", "--json"])).flatMap((issue: Issue) => issue.labels ?? [])
    expect(labels.some((label: string) => label.includes("{{") || label.includes("Login") || label.includes("xxx"))).toBe(false)
    expect(listed("feature:review").length).toBe(2)
  })

  test("speckit-lean steps carry the spec id in a label, and a pour fills it in", () => {
    expect(pourLean("001-demo").exitCode).toBe(0)
    const steps = listed("spec:001-demo")
    expect(steps.length).toBeGreaterThan(10)
    expect(steps.every((step) => (step.labels ?? []).some((label) => label.startsWith("speckit:")))).toBe(true)
  })

  test("speckit-lean pours a 246-character slug, whose spec:<id> label is 255 characters, and refuses 247", () => {
    const atLimit = `002-${"a".repeat(246)}`
    expect(`spec:${atLimit}`.length).toBe(255)
    expect(pourLean(atLimit).exitCode).toBe(0)
    expect(listed(`spec:${atLimit}`).length).toBeGreaterThan(10)
    const over = pourLean(`003-${"a".repeat(247)}`)
    expect(over.exitCode).not.toBe(0)
  })
})
