/**
 * Which test files a pull request runs.
 *
 * `selectTests(changes, tests)` maps the paths a pull request changed to the test files that can notice the
 * change. It is a path map, not an import walker, and it fails closed: a path it does not know selects every
 * test, and so does an empty diff or a selection that comes out empty for a diff that is not docs only.
 *
 * - A modified file under `plugins/<p>/{pi-src,shared,pi}/`, or the plugin's `package.json`, `CHANGELOG.md` or
 *   `README.md`, selects the tests under `plugins/<p>/`, `tests/<p>-*` and the tests that read plugin files from
 *   outside the plugin: everything under `scripts/`, `tests/config.test.ts` and `tests/renovate.test.ts`.
 * - An added, deleted or type-changed file there selects everything: a test can assert where a file lives, in
 *   another plugin (`trunk-dev` reads the `beads` runner) or in a registry, and a new plugin changes the
 *   registered set. Renames are reported as a delete and an add (`--no-renames`).
 * - A changed test file selects itself.
 * - `docs/**` and root `*.md` select the plugin-reading tests above (`renovate.test.ts` scans Markdown).
 * - Everything else selects everything: `lib/` (inlined into every bundle), `scripts/`, `tests/`,
 *   `plugins/<p>/common/` (skills, agents and formulas that repo-wide tests read), the root config, the
 *   lockfile and `.github/`.
 *
 * The merge queue, pushes to main, manual runs and the nightly run use `--all` and run everything.
 *
 * CLI: `bun scripts/select-tests.ts --base <ref> --list <file>` writes the selected paths, NUL separated, to
 * `<file>` and prints `mode=<all|files|none>` and `count=<n>` lines for `$GITHUB_OUTPUT`. In mode `all` the list
 * is empty and the caller runs `bun test` without paths, so Bun's own discovery decides.
 */

import { spawnSync } from "node:child_process"
import { appendFileSync, writeFileSync } from "node:fs"

export type Change = { status: string; path: string }
export type Selection = { mode: "all" | "files" | "none"; files: string[]; reason: string }

/** The file names `bun test` discovers: `.test`, `_test`, `.spec`, `_spec` before a JavaScript or TypeScript extension. */
const TEST_FILE = /[._](?:test|spec)\.(?:[cm]?[jt]s|[jt]sx)$/
const PLUGIN_SOURCE = /^plugins\/([^/]+)\/(?:(?:pi-src|shared|pi)\/|package\.json$|CHANGELOG\.md$|README\.md$)/
const DOCS = /^(?:docs\/.*|[^/]+\.md)$/
const PLUGIN_READERS = (file: string) => file.startsWith("scripts/") || file === "tests/config.test.ts" || file === "tests/renovate.test.ts"

export function selectTests(changes: readonly Change[], allTests: readonly string[]): Selection {
  const tests = allTests.filter((file) => TEST_FILE.test(file))
  const everything = (reason: string): Selection => ({ mode: "all", files: [], reason })
  if (changes.length === 0) return everything("no changed path found")
  const plugins = new Set<string>()
  const direct = new Set<string>()
  let readers = false
  for (const { status, path } of changes) {
    const plugin = PLUGIN_SOURCE.exec(path)?.[1]
    // First: a file added, deleted or changed in kind under a plugin, a test file included, can change the registered set.
    if (plugin !== undefined && status !== "M") return everything(`${path} was ${status === "A" ? "added" : status === "D" ? "deleted" : "changed in kind"}`)
    if (TEST_FILE.test(path)) direct.add(path)
    else if (plugin !== undefined) {
      plugins.add(plugin)
      readers = true
    } else if (DOCS.test(path)) readers = true
    else return everything(`${path} is read by tests of every plugin`)
  }
  const chosen = tests.filter(
    (file) =>
      direct.has(file) ||
      (readers && PLUGIN_READERS(file)) ||
      [...plugins].some((plugin) => file.startsWith(`plugins/${plugin}/`) || file.startsWith(`tests/${plugin}-`)),
  )
  if (chosen.length === 0 && !changes.every(({ path }) => DOCS.test(path))) return everything("the paths select no test")
  return { mode: chosen.length === 0 ? "none" : "files", files: chosen, reason: `plugins: ${[...plugins].sort().join(", ") || "none"}; test files: ${direct.size}` }
}

function git(...args: string[]): string {
  const run = spawnSync("git", args, { encoding: "utf8" })
  if (run.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${run.stderr}`)
  return run.stdout
}

const nul = (text: string) => text.split("\0").filter((entry) => entry !== "")

/** `git diff --name-status -z` output: a status, then a path, per entry. With --no-renames each entry has one path. */
export function parseNameStatus(text: string): Change[] {
  const parts = nul(text)
  const changes: Change[] = []
  for (let index = 0; index + 1 < parts.length; index += 2) changes.push({ status: (parts[index] as string).slice(0, 1), path: parts[index + 1] as string })
  return changes
}

function main(argv: string[]): void {
  const option = (name: string) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined)
  const tests = nul(git("ls-files", "-z")).filter((file) => TEST_FILE.test(file)).sort()
  let selection: Selection
  const base = option("--base")
  if (argv.includes("--all") || base === undefined) selection = { mode: "all", files: [], reason: "run everything" }
  else {
    // A base that cannot be resolved gives an empty diff, which selects everything.
    let changes: Change[] = []
    try {
      changes = parseNameStatus(git("diff", "--name-status", "--no-renames", "-z", `${base}...HEAD`))
    } catch {
      changes = []
    }
    selection = selectTests(changes, tests)
  }
  console.log(`mode ${selection.mode}: ${selection.mode === "all" ? "all" : selection.files.length} of ${tests.length} test files (${selection.reason})`)
  const list = option("--list")
  if (list) writeFileSync(list, selection.files.map((file) => `./${file}\0`).join(""))
  const lines = [`mode=${selection.mode}`, `count=${selection.mode === "all" ? tests.length : selection.files.length}`]
  const target = process.env.GITHUB_OUTPUT
  if (target) appendFileSync(target, `${lines.join("\n")}\n`)
  else console.log(lines.join("\n"))
}

if (import.meta.main) main(process.argv.slice(2))
