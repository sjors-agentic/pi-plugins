/** Test helpers shared by the plugins' tests: a bd store stand-in, bd environment scrubbing and a pi agent directory. */

import { existsSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import type { StoreResolver } from "./beads-store.ts"

/**
 * A stand-in for `bd where`: the nearest `.beads` walking up from the cwd, or from the write's `-C`
 * directory, as bd does. The test preload makes it every test's default store resolver, so no test
 * runs the real `bd`.
 */
export const nearestBeadsStore: StoreResolver = (cwd, _env, selectors = []) => {
  const c = selectors.indexOf("-C")
  let dir = resolve(cwd, c >= 0 ? (selectors[c + 1] ?? ".") : ".")
  for (;;) {
    const candidate = join(dir, ".beads")
    if (existsSync(candidate)) return realpathSync(candidate)
    const parent = dirname(dir)
    if (parent === dir) return undefined
    dir = parent
  }
}

/**
 * Whether `name` is a variable `bd` reads: anything starting with `BEADS_` or `BD_`
 * (`BEADS_DIR`, `BEADS_DB`, `BEADS_ACTOR`, `BD_ACTOR`, `BD_DB`, `BD_SOCKET`,
 * `BEADS_DOLT_SERVER_*`, `BEADS_DOLT_SHARED_SERVER`, ...). The OpenCode server, and so a
 * test process, can inherit these from another project's shell; they carry that project's
 * ledger, actor or dolt server routing, so a test that runs a real `bd` would act on it.
 * A prefix rule covers variables a later `bd` release adds. `HARNESS_BEADS_PIN` and
 * `MY_BD_X` do not match.
 */
export function isBeadsEnvKey(name: string): boolean {
  return name.startsWith("BEADS_") || name.startsWith("BD_")
}

/**
 * A copy of `process.env` for a test child: every {@link isBeadsEnvKey} variable removed,
 * then `extra` applied. A key in `extra` with value `undefined` is left unset.
 */
export function scrubbedBeadsEnv(extra: Record<string, string | undefined> = {}): Record<string, string> {
  const env: Record<string, string | undefined> = { ...process.env }
  for (const key of Object.keys(env)) if (isBeadsEnvKey(key)) delete env[key]
  Object.assign(env, extra)
  return Object.fromEntries(Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined))
}

/**
 * A fresh pi agent directory under `parent` whose `settings.json` holds `settings`: a string is
 * written as it is, anything else as JSON. Returns the directory.
 */
export function piAgentDir(parent: string, settings: unknown): string {
  const dir = mkdtempSync(join(parent, "agent-"))
  writeFileSync(join(dir, "settings.json"), typeof settings === "string" ? settings : JSON.stringify(settings))
  return dir
}

/** Run `body` with `PI_CODING_AGENT_DIR` set to `dir`, so pi's `getAgentDir()` returns it, then restore the old value. */
export function withPiAgentDir<T>(dir: string, body: () => T): T {
  const before = process.env.PI_CODING_AGENT_DIR
  process.env.PI_CODING_AGENT_DIR = dir
  try {
    return body()
  } finally {
    if (before === undefined) delete process.env.PI_CODING_AGENT_DIR
    else process.env.PI_CODING_AGENT_DIR = before
  }
}
