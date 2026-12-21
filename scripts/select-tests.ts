/**
 * Which test files a pull request runs.
 *
 * `selectTests(changed, tests)` maps the paths a pull request changed to the test files that can notice the
 * change. It is a path map, not an import walker, and it fails closed: a path it does not know selects every
 * test, and so does an empty diff.
 *
 * - `plugins/<p>/{pi-src,shared,pi}/**`, `plugins/<p>/package.json` and the changelog and readme of a plugin
 *   select the tests under `plugins/<p>/` and `tests/<p>-*.test.ts`. No plugin imports another plugin.
 * - A changed `*.test.ts` selects itself.
 * - `docs/**` and the root `*.md` files select nothing: no test reads them.
 * - Everything else selects everything: `lib/` (inlined into every bundle), `scripts/`, `tests/`,
 *   `plugins/<p>/common/` (skills, agents and formulas that repo-wide tests read), the root config, the lockfile
 *   and `.github/`.
 *
 * The merge queue, pushes to main, manual runs and the nightly run use `--all` and run everything.
 *
 * CLI: `bun scripts/select-tests.ts --base <ref>` prints `files=<paths>` and `all=<true|false>` lines for
 * `$GITHUB_OUTPUT`; `--all` selects every test file. Test files come from `git ls-files`.
 */

import { spawnSync } from "node:child_process"
import { appendFileSync } from "node:fs"

export type Selection = { all: boolean; files: string[]; reason: string }

const PLUGIN_SOURCE = /^plugins\/([^/]+)\/(?:(?:pi-src|shared|pi)\/|package\.json$|CHANGELOG\.md$|README\.md$)/
const DOCS = /^(?:docs\/.*|[^/]+\.md)$/

export function selectTests(changed: readonly string[], tests: readonly string[]): Selection {
  if (changed.length === 0) return { all: true, files: [...tests], reason: "no changed path found" }
  const plugins = new Set<string>()
  const direct = new Set<string>()
  for (const path of changed) {
    const plugin = PLUGIN_SOURCE.exec(path)?.[1]
    if (plugin !== undefined) plugins.add(plugin)
    else if (path.endsWith(".test.ts")) direct.add(path)
    else if (!DOCS.test(path)) return { all: true, files: [...tests], reason: `${path} is read by tests of every plugin` }
  }
  const chosen = tests.filter(
    (file) => direct.has(file) || [...plugins].some((plugin) => file.startsWith(`plugins/${plugin}/`) || file.startsWith(`tests/${plugin}-`)),
  )
  return { all: false, files: chosen, reason: `plugins: ${[...plugins].sort().join(", ") || "none"}; test files: ${direct.size}` }
}

function git(...args: string[]): string {
  const run = spawnSync("git", args, { encoding: "utf8" })
  if (run.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${run.stderr}`)
  return run.stdout
}

function main(argv: string[]): void {
  const lines = (text: string) => text.split("\n").filter((line) => line !== "")
  const tests = lines(git("ls-files", "*.test.ts")).sort()
  const baseAt = argv.indexOf("--base")
  let selection: Selection
  if (argv.includes("--all") || baseAt < 0) selection = { all: true, files: tests, reason: "run everything" }
  else {
    const base = argv[baseAt + 1] ?? ""
    // A base that cannot be resolved fails closed.
    let changed: string[] = []
    try {
      changed = lines(git("diff", "--name-only", `${base}...HEAD`))
    } catch {
      changed = []
    }
    selection = selectTests(changed, tests)
  }
  console.log(`selected ${selection.files.length} of ${tests.length} test files (${selection.reason})`)
  const out = [`all=${selection.all}`, `count=${selection.files.length}`, `files=${selection.files.map((file) => `./${file}`).join(" ")}`]
  const target = process.env.GITHUB_OUTPUT
  if (target) appendFileSync(target, `${out.join("\n")}\n`)
  else console.log(out.join("\n"))
}

if (import.meta.main) main(process.argv.slice(2))
