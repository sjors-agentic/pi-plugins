import { existsSync } from "node:fs"
import { dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { installFormulas } from "@srobroek/pi-lib/formulas"

export const SETUP_TOOL = "design_setup"

export const SETUP_DESCRIPTION =
  "Copy the nine design beads formulas into a beads workspace's .beads/formulas/.\n" +
  "Identical copies stay; divergent ones are refused unless force=true; symlinked paths are always refused."

export const SETUP_INPUT = {
  workspace: "Beads workspace root (contains .beads/); default the session directory",
  force: "Overwrite design formulas that differ from the shipped ones",
} as const

/** Larger tiers first; `mol-` formulas are the bondable pieces. */
export const FORMULAS = [
  "design-system",
  "design-surface",
  "design-touch",
  "mol-design-a11y",
  "mol-design-component",
  "mol-design-iterate",
  "mol-design-motion",
  "mol-design-responsive",
  "mol-design-tokens",
] as const

/** The bundle in `pi/extensions/` sits one level below `pi/formulas/`; a source run uses `common/formulas/`. */
const HERE = dirname(fileURLToPath(import.meta.url))
export const FORMULAS_DIR =
  [join(HERE, "..", "formulas"), join(HERE, "..", "common", "formulas")].find((dir) => existsSync(dir)) ??
  join(HERE, "..", "formulas")

/** Run `design_setup`: copy the formulas into `<workspace>/.beads/formulas/`, workspace relative to `cwd`. */
export function runSetup(cwd: string, workspace: string | undefined, force: boolean): { ok: boolean; text: string } {
  const result = installFormulas({ workspace: resolve(cwd, workspace ?? "."), cwd, force, names: FORMULAS, sourceDir: FORMULAS_DIR })
  return { ok: result.ok, text: result.ok ? result.text : `${SETUP_TOOL}: ${result.text}` }
}
