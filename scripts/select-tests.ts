/**
 * Which tests a pull request runs.
 *
 * `selectMode(changes)` decides between three modes and leaves the selection itself to Bun:
 *
 * - `changed`: every changed path is a modified JavaScript or TypeScript file under `plugins/<p>/pi-src/` or
 *   `plugins/<p>/shared/`. CI runs `bun test --changed=<base>`, which follows imports from the changed files to the
 *   tests that can notice them. It adds the plugin-reading tests (`scripts/`, `tests/config.test.ts`,
 *   `tests/renovate.test.ts`), because those read plugin files without importing them.
 * - `readers`: only `docs/**` and root `*.md` changed. CI runs the plugin-reading tests only
 *   (`renovate.test.ts` scans Markdown).
 * - `all`: anything else, an empty diff, and any added, deleted or type-changed file (a test can assert where a
 *   file lives, and a new plugin changes the registered set). An import walk cannot see files that tests read,
 *   such as `lib/`, skills, formulas, bundles, the root config, the lockfile and `.github/`, so those run everything.
 *
 * The merge queue, pushes to main, manual runs and the nightly run use `--all`.
 *
 * CLI: `bun scripts/select-tests.ts --base <ref>` prints `mode=<all|changed|readers>` for `$GITHUB_OUTPUT`.
 */

import { spawnSync } from "node:child_process"
import { appendFileSync } from "node:fs"

export type Change = { status: string; path: string }
export type Mode = "all" | "changed" | "readers"

/** Plugin sources whose tests Bun's import graph can find. */
const IMPORTED_SOURCE = /^plugins\/[^/]+\/(?:pi-src|shared)\/.+\.(?:[cm]?[jt]s|[jt]sx)$/
const DOCS = /^(?:docs\/.*|[^/]+\.md)$/

export function selectMode(changes: readonly Change[]): Mode {
  if (changes.length === 0) return "all"
  if (changes.some(({ status }) => status !== "M")) return "all"
  if (changes.every(({ path }) => IMPORTED_SOURCE.test(path))) return "changed"
  if (changes.every(({ path }) => DOCS.test(path))) return "readers"
  return "all"
}

function git(...args: string[]): string {
  const run = spawnSync("git", args, { encoding: "utf8" })
  if (run.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${run.stderr}`)
  return run.stdout
}

/** `git diff --name-status -z` output: a status, then a path, per entry. With --no-renames each entry has one path. */
export function parseNameStatus(text: string): Change[] {
  const parts = text.split("\0").filter((entry) => entry !== "")
  const changes: Change[] = []
  for (let index = 0; index + 1 < parts.length; index += 2) changes.push({ status: (parts[index] as string).slice(0, 1), path: parts[index + 1] as string })
  return changes
}

function main(argv: string[]): void {
  const base = argv.includes("--base") ? argv[argv.indexOf("--base") + 1] : undefined
  let mode: Mode = "all"
  if (!argv.includes("--all") && base !== undefined) {
    // A base that cannot be resolved gives an empty diff, which selects everything.
    try {
      mode = selectMode(parseNameStatus(git("diff", "--name-status", "--no-renames", "-z", `${base}...HEAD`)))
    } catch {
      mode = "all"
    }
  }
  console.log(`mode ${mode}`)
  const target = process.env.GITHUB_OUTPUT
  if (target) appendFileSync(target, `mode=${mode}\n`)
  else console.log(`mode=${mode}`)
}

if (import.meta.main) main(process.argv.slice(2))
