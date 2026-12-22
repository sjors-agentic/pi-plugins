/** Shared types for the challenge_scan tool: recipes, normalised candidates and the report. */

import { LENSES, type Lens } from "../lenses.ts"

export { LENSES, type Lens }

export const LANGUAGES = ["ts", "python", "go", "rust"] as const
export type Language = (typeof LANGUAGES)[number]

export const DEPTHS = ["quick", "standard", "deep"] as const
export type Depth = (typeof DEPTHS)[number]

/** One normalised analyzer hit. `file` is relative to the target root. */
export type Candidate = {
  lens: Lens
  tool: string
  rule: string
  /** Root-relative path; null when the analyzer's module could not be mapped to a file. */
  file: string | null
  line: number | null
  message: string
  /** The other files the candidate involves (the second copy of a duplicate); a `path` selection matches them too. Absent when none. */
  related?: string[]
  /** Whether the repo's own config enables the rule; null when that is not cheap to tell. */
  ruleEnabledInRepo: boolean | null
}

/**
 * What a parser extracts before lens and repo-config tagging. `related` names the other files a hit
 * involves (the second copy of a duplicate), so a scoped scan keeps a hit that touches the scope from either side.
 */
export type Hit = { rule: string; file: string | null; line: number | null; message: string; related?: string[] }

export type ParserId =
  | "biome-json"
  | "oxlint-json"
  | "eslint-json"
  | "knip-json"
  | "jscpd-json"
  | "depcruise-json"
  | "ruff-json"
  | "vulture-text"
  | "import-linter-text"
  | "golangci-json"
  | "deadcode-json"
  | "clippy-json"
  | "machete-text"
  | "lizard-csv"

/**
 * How a recipe's binary is found.
 * - `local`: a binary on PATH only.
 * - `bunx`, `uvx`, `go-run`: the local binary when present, else a one-off run of `package`.
 * - `tool-dir`: a binary under the scan tools directory (eslint needs its plugin beside it).
 * Nothing is ever installed globally; an unavailable tool is reported as a coverage gap.
 */
export type InstallKind = "local" | "bunx" | "uvx" | "go-run" | "tool-dir"

/**
 * How much of the repository a recipe must see to judge the scoped files.
 * - `local`: each file alone; the scoped files are passed as arguments.
 * - `relational`: the scoped files against the rest of the repository (duplication); the whole repository is read
 *   and a hit stays when it touches a scoped file on either side.
 * - `global`: a whole-program result (builds, unused code, dependency graphs); the whole repository runs and hits
 *   are filtered to the scoped files. Code made dead by a removed caller outside the scope is not seen.
 */
export type AnalysisClass = "local" | "relational" | "global"

export type RecipeContext = {
  root: string
  hasGitignore: boolean
  toolsDir: string
  /** The tool runs from its config directory, not the root, so root-relative settings (vcs) cannot apply. */
  fromConfigDir: boolean
}

export type Recipe = {
  id: string
  tool: string
  /** `any` runs once for the whole scan, whatever languages were selected. */
  language: Language | "any"
  analysisClass: AnalysisClass
  lenses: readonly Lens[]
  /** Lens for a rule, first match wins; `lenses[0]` otherwise. */
  lensRules?: ReadonlyArray<readonly [RegExp, Lens]>
  /** The binary name looked up on PATH (or in the tools directory). */
  binary: string
  install: InstallKind
  /** Package for a one-off run (bunx -p, uvx --from, go run); its exact version is in pins.ts. */
  package?: string
  /** Path inside a Go module to run (`go run <module>/<subpath>@<version>`). */
  subpath?: string
  /**
   * Arguments. Tokens: `{cfg}` the isolated config directory, `{files}` the scoped files
   * (or `.`), `{out}` a per-run output directory, `{scratch}` the recipe's scratch directory (see `scratch`).
   */
  args: readonly string[]
  /** Files written into the isolated config directory before the run. */
  configFiles?: (ctx: RecipeContext) => Record<string, string>
  /**
   * The tool builds into `{scratch}`: a new temporary directory for each invocation (never under the repository or the
   * run directory, and never shared by concurrent calls), removed when the recipe finishes. A warm cache cannot hide hits.
   */
  scratch?: true
  /** The recipe reads this file under `{out}` instead of stdout. */
  outputFile?: string
  /**
   * Set when the tool executes repository code or writes build output: what it runs and writes.
   * Such a recipe only runs when the scan input sets allowCode.
   */
  executes?: string
  /**
   * Config files at the root that override `--config-path`. When one exists the recipe runs from its
   * own config directory on an explicit list of files that are not git-ignored.
   */
  repoConfigNames?: readonly string[]
  /** Quick depth skips recipes that need a build or type-check. */
  needsBuild: boolean
  acceptedExitCodes: readonly number[]
  parser: ParserId
  /** `files`: scoped files are passed as arguments (analysisClass `local`). `repo`: runs on the whole repo and hits are filtered. */
  scope: "files" | "repo"
  /** Extensions a `files` recipe accepts. */
  extensions?: readonly string[]
  /** Run only when the root holds one of these files (a repo config marker). */
  requiresMarker?: readonly string[]
}

export type CoverageStatus = "ran" | "skipped" | "gap"
/** One recipe's outcome. `analysisClass` is absent on a scan-wide entry (recipe `*`). */
export type CoverageEntry = {
  recipe: string
  tool: string
  language: string
  analysisClass?: AnalysisClass
  status: CoverageStatus
  reason?: string
}
export type Timing = { recipe: string; tool: string; ms: number; exitCode: number | null }

export type ScanInput = {
  root?: string
  files?: string[]
  languages?: Language[]
  lenses?: Lens[]
  depth?: Depth
  timeoutSeconds?: number
  runId?: string
  /** Also run recipes that execute repository or downloaded code; without it they are coverage gaps. The tool honours it only with the operator's grant (see `ALLOW_CODE_ENV`). */
  allowCode?: boolean
}

export type ScanReport = {
  root: string
  languages: Language[]
  depth: Depth
  candidates: Candidate[]
  coverage: CoverageEntry[]
  timings: Timing[]
  rawDir: string | null
}
