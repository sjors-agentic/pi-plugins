/**
 * Test lanes. `bun test` runs the PR lane. `TEST_LANE=nightly bun test` (`bun run test:nightly`) runs the
 * nightly lane: the same suite plus the tests that cost minutes or need a tool CI does not install for a PR.
 *
 * - `nightlyDescribe` and `nightlyTest` are skipped in the PR lane, by design and visibly (a `skip` line per
 *   test), and run in the nightly lane.
 * - `requireTool` is for a test that needs a program. A missing program is a failure in the lane that selected
 *   the test, never a skip: a lane that quietly ran nothing proves nothing.
 */

import { describe, test } from "bun:test"
import { existsSync } from "node:fs"
import { join } from "node:path"

export type Lane = "pr" | "nightly"

export const lane: Lane = process.env.TEST_LANE === "nightly" ? "nightly" : "pr"

/** `describe` in the nightly lane, `describe.skip` in the PR lane. */
export const nightlyDescribe = lane === "nightly" ? describe : describe.skip

/** `test` in the nightly lane, `test.skip` in the PR lane. */
export const nightlyTest = lane === "nightly" ? test : test.skip

/**
 * The path of `name` on PATH, or in the repository's `node_modules/.bin` (where `bun install` puts `pi`).
 * Throws when it is in neither, and says how the lane gets it.
 */
export function requireTool(name: string, repoRoot?: string): string {
  const found = Bun.which(name)
  if (found !== null) return found
  const local = repoRoot === undefined ? undefined : join(repoRoot, "node_modules", ".bin", name)
  if (local !== undefined && existsSync(local)) return local
  throw new Error(
    `the ${lane} test lane needs \`${name}\` and it is not on PATH. ` +
      "Install the tools in .mise.toml (`mise install`) and the packages (`bun install`), then run the lane again.",
  )
}

/** `requireTool("bd")`, and fails when its version is older than `major.minor`. */
export function requireBd(major: number, minor: number): void {
  requireTool("bd")
  const out = String(Bun.spawnSync(["bd", "--version"], { stdout: "pipe", stderr: "pipe" }).stdout)
  const match = /(\d+)\.(\d+)\.\d+/.exec(out)
  const [have, haveMinor] = match ? [Number(match[1]), Number(match[2])] : [0, 0]
  if (have < major || (have === major && haveMinor < minor))
    throw new Error(`these tests need bd ${major}.${minor} or later; \`bd --version\` said: ${out.trim() || "(nothing)"}`)
}
