import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from "bun:test"
import { cpSync, mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

// bd 1.4.0 fails a pour when a kept step's needs, depends_on or waits_for names a step whose
// condition drops it (gastownhall/beads#6437); bd 1.3.x dropped that edge without a word.
// This pours every shipped formula for every combination of its condition vars into a scratch
// embedded store with a real bd, and checks that the steps a pour keeps wait for each other in
// the order the full formula gives them. Skipped without bd 1.4.0 or later.
// Measured: about 4 s per pour; 46 tests took 3 minutes on a busy host.
setDefaultTimeout(600_000)

const ROOT = path.resolve(import.meta.dir, "..")
const CONDITION = /^\s*!?\{\{(\w+)\}\}\s*(?:(?:==|!=)\s*(\S+))?\s*$/
// Values for required vars that a condition does not read; each matches its var's pattern.
const SAMPLE: Record<string, string> = {
  feature: "001-demo",
  journey_id: "J1",
  pe_id: "PE-ABC123",
  slug: "demo",
  step_id: "S1",
  validated_sha: "0".repeat(40),
}

type VarDef = { default?: string; enum?: string[]; pattern?: string; required?: boolean }
type Step = { id: string; condition?: string; needs?: string[]; depends_on?: string[]; children?: Step[] }
type Branch = { from: string; steps: string[]; join: string }
type Formula = {
  formula: string
  type?: string
  vars?: Record<string, VarDef>
  steps?: Step[]
  compose?: { branch?: Branch[] }
}
type Issue = { id: string; dependencies?: { depends_on_id: string; type: string }[] }

function bdVersion(): [number, number] | undefined {
  if (Bun.which("bd") === null) return undefined
  const out = String(Bun.spawnSync(["bd", "--version"], { stdout: "pipe", stderr: "pipe" }).stdout)
  const match = /(\d+)\.(\d+)\.\d+/.exec(out)
  return match ? [Number(match[1]), Number(match[2])] : undefined
}

const version = bdVersion()
const supported = version !== undefined && (version[0] > 1 || (version[0] === 1 && version[1] >= 4))

function* allSteps(steps: Step[] | undefined): Generator<Step> {
  for (const step of steps ?? []) {
    yield step
    yield* allSteps(step.children)
  }
}

/** Every value worth trying for each var a condition reads; undefined leaves the var unset. */
function conditionValues(formula: Formula): Map<string, (string | undefined)[]> {
  const seen = new Map<string, Set<string | undefined>>()
  for (const step of allSteps(formula.steps)) {
    const match = CONDITION.exec(step.condition ?? "")
    if (!match) continue
    const [, name = "", literal] = match
    const values = seen.get(name) ?? new Set<string | undefined>()
    for (const value of literal === undefined ? ["true", "false"] : [literal]) values.add(value)
    seen.set(name, values)
  }
  const result = new Map<string, (string | undefined)[]>()
  for (const [name, found] of seen) {
    const def = formula.vars?.[name] ?? {}
    const alternatives = /^\^\((.*)\)\$$/.exec(def.pattern ?? "")
    const values = new Set<string | undefined>(def.enum ?? alternatives?.[1]?.split("|") ?? found)
    if (!def.required) values.add(undefined)
    result.set(name, [...values])
  }
  return result
}

function combinations(values: Map<string, (string | undefined)[]>): Record<string, string | undefined>[] {
  let combos: Record<string, string | undefined>[] = [{}]
  for (const [name, options] of values)
    combos = combos.flatMap((combo) => options.map((value) => ({ ...combo, [name]: value })))
  return combos
}

/** waiter -> every step it waits for, directly or through other steps. */
function closure(edges: Iterable<[string, string]>): Set<string> {
  const next = new Map<string, Set<string>>()
  for (const [waiter, waited] of edges) next.set(waiter, (next.get(waiter) ?? new Set()).add(waited))
  const reach = new Set<string>()
  for (const start of next.keys()) {
    const stack = [...(next.get(start) ?? [])]
    const visited = new Set<string>()
    while (stack.length > 0) {
      const step = stack.pop() as string
      if (visited.has(step)) continue
      visited.add(step)
      reach.add(`${start} -> ${step}`)
      stack.push(...(next.get(step) ?? []))
    }
  }
  return reach
}

/** The order of the formula with every step kept: needs, depends_on and branch rules. */
function declaredEdges(formula: Formula): [string, string][] {
  const edges: [string, string][] = []
  for (const step of allSteps(formula.steps))
    for (const waited of [...(step.needs ?? []), ...(step.depends_on ?? [])]) edges.push([step.id, waited])
  for (const branch of formula.compose?.branch ?? [])
    for (const step of branch.steps) edges.push([step, branch.from], [branch.join, step])
  return edges
}

const formulas: { file: string; formula: Formula }[] = []
for (const file of new Bun.Glob("plugins/*/common/**/*.formula.toml").scanSync({ cwd: ROOT })) {
  const formula = Bun.TOML.parse(await Bun.file(path.join(ROOT, file)).text()) as Formula
  if ((formula.type ?? "workflow") === "workflow") formulas.push({ file, formula })
}
formulas.sort((a, b) => a.file.localeCompare(b.file))

test("the shipped formulas are found", () => {
  expect(formulas.map(({ formula }) => formula.formula)).toContain("beads-feature")
})

// One scratch store per formula, built in beforeAll, and one test per var combination. A pour
// makes its own molecule, so a test reads only the issues under its own root.
describe.skipIf(!supported)("every shipped formula pours on bd 1.4.0 for every var combination", () => {
  for (const { file, formula } of formulas) {
    describe(formula.formula, () => {
      let root = ""
      const env = () => ({
        PATH: process.env.PATH ?? "",
        HOME: root,
        BEADS_DOLT_SHARED_SERVER: "",
        GIT_AUTHOR_NAME: "t",
        GIT_AUTHOR_EMAIL: "t@example.com",
        GIT_COMMITTER_NAME: "t",
        GIT_COMMITTER_EMAIL: "t@example.com",
      })
      const bd = (args: string[]) =>
        Bun.spawnSync(["bd", ...args], { cwd: root, env: env(), stdout: "pipe", stderr: "pipe" })
      const ok = (args: string[]): string => {
        const result = bd(args)
        expect(result.exitCode, `bd ${args.join(" ")}: ${String(result.stderr)}`).toBe(0)
        return String(result.stdout)
      }

      beforeAll(() => {
        root = mkdtempSync(path.join(tmpdir(), "formula-pours-"))
        Bun.spawnSync(["git", "init", "-q"], { cwd: root, env: env() })
        ok(["init", "--non-interactive", "--skip-hooks", "--skip-agents", "-p", "fp"])
        const target = path.join(root, ".beads", "formulas")
        mkdirSync(target, { recursive: true })
        // Every shipped formula, so a formula that names another one can resolve it.
        for (const shipped of formulas) cpSync(path.join(ROOT, shipped.file), path.join(target, path.basename(shipped.file)))
      })
      afterAll(() => rmSync(root, { recursive: true, force: true }))

      const stepIds = new Set([...allSteps(formula.steps)].map((step) => step.id))
      const order = closure(declaredEdges(formula))
      const required = Object.entries(formula.vars ?? {}).filter(([, def]) => def.required)
      const values = conditionValues(formula)
      for (const combo of combinations(values)) {
        test(`${JSON.stringify(combo)} pours and keeps the full order between the steps it keeps`, () => {
          const vars = { ...combo }
          for (const [name, def] of required) if (!values.has(name)) vars[name] = def.enum?.[0] ?? SAMPLE[name] ?? "x"
          const args = Object.entries(vars).flatMap(([name, value]) => (value === undefined ? [] : ["--var", `${name}=${value}`]))
          const label = `${file} ${JSON.stringify(combo)}`
          const poured = bd(["mol", "pour", formula.formula, "--json", ...args])
          expect(poured.exitCode, `${label}: ${String(poured.stderr)}`).toBe(0)
          const out = String(poured.stdout)
          const mapping = JSON.parse(out.slice(out.indexOf("{"))).id_mapping as Record<string, string>
          const stepOf = new Map<string, string>()
          for (const [key, id] of Object.entries(mapping)) {
            const step = key.slice(formula.formula.length + 1)
            if (stepIds.has(step)) stepOf.set(id, step)
          }
          const issues = JSON.parse(ok(["list", "--parent", mapping[formula.formula] as string, "--all", "--limit", "0", "--json"])) as Issue[]
          const edges: [string, string][] = []
          for (const issue of issues)
            for (const dep of issue.dependencies ?? []) {
              const [waiter, waited] = [stepOf.get(issue.id), stepOf.get(dep.depends_on_id)]
              if (dep.type === "blocks" && waiter && waited) edges.push([waiter, waited])
            }
          const kept = new Set(stepOf.values())
          const want = [...order].filter((edge) => edge.split(" -> ").every((step) => kept.has(step))).sort()
          expect([...closure(edges)].sort(), label).toEqual(want)
        })
      }
    })
  }
})
