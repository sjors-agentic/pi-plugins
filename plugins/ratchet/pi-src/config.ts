/**
 * Run config (spec: Run lifecycle, Metrics, Rigor, Stop rules). `validateConfig` turns what the agent
 * passes to `ratchet_init` into a normalized, frozen `RunConfig`: defaults filled, directions and
 * budgets parsed, stop rules in numbers. It has no pi imports.
 */

import { type Budget, parseBudget } from "./engine/budget.ts"
import { banditRefusal } from "./engine/policy-frontier.ts"
import { type Direction, defaultDirection, type MetricRole, PRESET_NAMES, type PresetName, type RigorOverrides } from "./engine/rigor.ts"
import type { ModelPrice } from "./engine/spend.ts"
import { DEFAULT_STOP, parseDuration, type StopConfig } from "./engine/stop.ts"

export type MetricConfig = {
  name: string
  role: MetricRole
  direction: Direction
  /** Guards only. */
  budget?: Budget
  /** The budget as the user wrote it, for the setup packet. */
  budgetText?: string
}

export type PrSetting = "ready" | "draft" | "off"

/** The `frontier` policy settings (spec: Gate > `frontier` policy). They have no effect under `ratchet`. */
export type FrontierConfig = {
  /** Most members the frontier holds; the most crowded is evicted beyond it. */
  cap: number
  /** How the parent of the next candidate is chosen. */
  parent: "least-explored" | "bandit"
  /** Every N gated rounds all members are re-measured and the frontier is rebuilt. */
  remeasureEvery: number
  /** Completed children a member needs before the bandit samples. */
  banditMinChildren: number
}

export const DEFAULT_FRONTIER: FrontierConfig = { cap: 5, parent: "least-explored", remeasureEvery: 5, banditMinChildren: 2 }

/** The frontier settings of a config, with defaults for a config file written before they existed. */
export const frontierSettings = (c: { frontier?: Partial<FrontierConfig> }): FrontierConfig => ({ ...DEFAULT_FRONTIER, ...c.frontier })

export type RunConfig = {
  run: string
  goal: string
  /** Shell command, run once per (variant, case, rep) in the run worktree. */
  command: string
  batch: boolean
  timeoutMs: number
  concurrency: number
  cases: string[]
  /** Optional stratum label per case, used to stratify the held-out split. */
  strata: Record<string, string>
  finalCases: string[]
  metrics: MetricConfig[]
  changePaths: string[]
  frozenPaths: string[]
  policy: "ratchet" | "frontier"
  /** Set under `frontier`; absent under `ratchet`. */
  frontier?: FrontierConfig
  preset: PresetName
  overrides: RigorOverrides
  stop: StopConfig
  pr: PrSetting
  prices: Record<string, ModelPrice>
}

export type RawConfig = {
  run?: unknown
  goal?: unknown
  command?: unknown
  batch?: unknown
  timeout_s?: unknown
  concurrency?: unknown
  cases?: unknown
  strata?: unknown
  final_cases?: unknown
  metrics?: unknown
  change_paths?: unknown
  frozen_paths?: unknown
  policy?: unknown
  frontier?: unknown
  rigor?: unknown
  overrides?: unknown
  stop?: unknown
  pr?: unknown
  prices?: unknown
}

export type ConfigResult = { ok: true; config: RunConfig } | { ok: false; errors: string[] }

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)
const isStringList = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string" && x.trim() !== "")
const hasLineBreak = (id: string) => /[\r\n]/.test(id)
const ROLES: readonly MetricRole[] = ["target", "guard", "gate", "track"]
/** Longest timeout in seconds whose millisecond delay still fits a Node timer (2^31 - 1 ms); a longer delay fires after 1 ms. */
export const MAX_TIMEOUT_S = 2_147_483
const RUN_ID = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

/** Refusals are appended to `errors` in the order the sections run, so the user sees them top to bottom. */
function readIdentity(r: RawConfig, errors: string[]): { run: string; command: string; goal: string } {
  const run = typeof r.run === "string" ? r.run : ""
  if (!RUN_ID.test(run) || run.includes("..")) errors.push("run must be a safe id such as bundle-size-2026-12-04")
  const command = typeof r.command === "string" ? r.command.trim() : ""
  if (command === "") errors.push("command must be a non-empty shell command")
  const goal = typeof r.goal === "string" ? r.goal : ""
  // A NUL byte cannot be a process argument: the goal becomes the pull request title and the command runs through a shell.
  if (goal.includes("\0")) errors.push("goal must not contain a NUL byte")
  if (command.includes("\0")) errors.push("command must not contain a NUL byte")
  return { run, command, goal }
}

/** A batch harness reports one id per line, so a line break inside an id cannot be reported back. */
function refuseLineBreaks(cases: unknown, finalCases: unknown, errors: string[]): void {
  if (isStringList(cases) && cases.some(hasLineBreak)) errors.push("cases must not contain a line break in batch mode")
  if (isStringList(finalCases) && finalCases.some(hasLineBreak)) errors.push("final_cases must not contain a line break in batch mode")
}

function readCaseLists(r: RawConfig, errors: string[]) {
  const cases = r.cases === undefined ? ["default"] : r.cases
  if (!isStringList(cases) || cases.length === 0) errors.push("cases must be a non-empty list of ids")
  else if (new Set(cases).size !== cases.length) errors.push("cases must not repeat an id")

  const changePaths = r.change_paths
  if (!isStringList(changePaths) || changePaths.length === 0) errors.push("change_paths must be a non-empty list of globs")
  const frozenPaths = r.frozen_paths === undefined ? [] : r.frozen_paths
  if (!isStringList(frozenPaths)) errors.push("frozen_paths must be a list of globs")
  const finalCases = r.final_cases === undefined ? [] : r.final_cases
  if (!isStringList(finalCases)) errors.push("final_cases must be a list of ids")
  else if (new Set(finalCases).size !== finalCases.length) errors.push("final_cases must not repeat an id")
  else if (isStringList(cases) && finalCases.some((c) => cases.includes(c))) errors.push("final_cases must not overlap cases")
  if (r.batch === true) refuseLineBreaks(cases, finalCases, errors)
  return { cases, changePaths, frozenPaths, finalCases }
}

/** Reads `frontier` into `frontier`, refusing settings that the policy does not take. */
function readFrontier(r: RawConfig, policy: unknown, frontier: FrontierConfig, errors: string[]): void {
  if (r.frontier === undefined) return
  if (policy !== "frontier") {
    errors.push('frontier settings need policy "frontier"')
    return
  }
  if (!isRecord(r.frontier)) {
    errors.push("frontier must be an object")
    return
  }
  const f = r.frontier
  const count = (key: string, min: number): number | undefined => {
    if (f[key] === undefined) return undefined
    if (Number.isInteger(f[key]) && (f[key] as number) >= min) return f[key] as number
    errors.push(`frontier.${key} must be an integer of at least ${min}`)
    return undefined
  }
  frontier.cap = count("cap", 2) ?? frontier.cap
  frontier.remeasureEvery = count("remeasure_every", 1) ?? frontier.remeasureEvery
  frontier.banditMinChildren = count("bandit_min_children", 1) ?? frontier.banditMinChildren
  if (f.parent !== undefined) {
    if (f.parent === "least-explored" || f.parent === "bandit") frontier.parent = f.parent
    else errors.push('frontier.parent must be "least-explored" or "bandit"')
  }
}

/** The guard's budget, read into `metric`; a guard without a usable budget is refused. */
function readGuardBudget(m: Record<string, unknown>, name: string, metric: MetricConfig, errors: string[]): void {
  if (m.budget === undefined) {
    errors.push(`metric ${name}: a guard needs a budget such as 5% or 0.2`)
    return
  }
  if (typeof m.budget !== "string" && typeof m.budget !== "number") {
    errors.push(`metric ${name}: budget must be a string such as 5% or a number such as 0.2`)
    return
  }
  const parsed = parseBudget(m.budget)
  if (parsed.ok) {
    metric.budget = parsed.budget
    metric.budgetText = String(m.budget)
  } else errors.push(`metric ${name}: ${parsed.reason}`)
}

/** One metric entry, or undefined once it has been refused. */
function readMetric(m: unknown, errors: string[]): MetricConfig | undefined {
  if (!isRecord(m) || typeof m.name !== "string" || m.name === "") {
    errors.push("every metric needs a name")
    return undefined
  }
  const role = m.role as MetricRole
  if (!ROLES.includes(role)) {
    errors.push(`metric ${m.name}: role must be one of ${ROLES.join(", ")}`)
    return undefined
  }
  const direction = m.direction === "higher" || m.direction === "lower" ? m.direction : defaultDirection(m.name)
  if (m.direction !== undefined && m.direction !== "higher" && m.direction !== "lower")
    errors.push(`metric ${m.name}: direction must be higher or lower`)
  const metric: MetricConfig = { name: m.name, role, direction }
  if (role === "guard") readGuardBudget(m, m.name, metric, errors)
  return metric
}

function readMetrics(r: RawConfig, errors: string[]): MetricConfig[] {
  const metrics: MetricConfig[] = []
  if (!Array.isArray(r.metrics) || r.metrics.length === 0) errors.push("metrics must be a non-empty list")
  else
    for (const m of r.metrics) {
      const metric = readMetric(m, errors)
      if (metric !== undefined) metrics.push(metric)
    }
  const names = metrics.map((m) => m.name)
  if (new Set(names).size !== names.length) errors.push("metric names must be unique")
  if (metrics.length > 0 && !metrics.some((m) => m.role === "target")) errors.push("at least one metric must be a target")
  return metrics
}

/** An integer of at least 1 read from `stop`, or undefined (after a refusal when it was set but wrong). */
function stopCount(value: unknown, field: string, errors: string[]): number | undefined {
  if (value === undefined) return undefined
  if (Number.isInteger(value) && (value as number) >= 1) return value as number
  errors.push(`${field} must be an integer of at least 1`)
  return undefined
}

function readStop(r: RawConfig, errors: string[]): StopConfig {
  const stopRaw = isRecord(r.stop) ? r.stop : {}
  const stop: StopConfig = { ...DEFAULT_STOP }
  stop.plateau = stopCount(stopRaw.plateau, "stop.plateau", errors) ?? stop.plateau
  stop.maxRounds = stopCount(stopRaw.max_rounds, "stop.max_rounds", errors) ?? stop.maxRounds
  if (stopRaw.max_wall !== undefined) {
    const ms = typeof stopRaw.max_wall === "string" ? parseDuration(stopRaw.max_wall) : undefined
    if (ms === undefined || ms <= 0) errors.push('stop.max_wall must look like "8h", "90m" or "1h30m"')
    else stop.maxWallMs = ms
  }
  if (stopRaw.max_usd !== undefined && stopRaw.max_usd !== null) {
    if (typeof stopRaw.max_usd === "number" && stopRaw.max_usd > 0) stop.maxUsd = stopRaw.max_usd
    else errors.push("stop.max_usd must be a positive number")
  }
  return stop
}

function readPrices(r: RawConfig, errors: string[]): Record<string, ModelPrice> {
  const prices: Record<string, ModelPrice> = {}
  if (r.prices === undefined) return prices
  if (!isRecord(r.prices)) errors.push("prices must map a model to {input, output}")
  else
    for (const [model, p] of Object.entries(r.prices))
      if (isRecord(p) && typeof p.input === "number" && typeof p.output === "number") prices[model] = { input: p.input, output: p.output }
      else errors.push(`prices.${model} needs numeric input and output (USD per million tokens)`)
  return prices
}

function readStrata(r: RawConfig, errors: string[]): Record<string, string> {
  const strata: Record<string, string> = {}
  if (r.strata === undefined) return strata
  if (!isRecord(r.strata)) errors.push("strata must map a case id to a label")
  else for (const [k, v] of Object.entries(r.strata)) if (typeof v === "string") strata[k] = v
  return strata
}

function readPreset(r: RawConfig, errors: string[]): PresetName {
  const rigor = isRecord(r.rigor) ? r.rigor : {}
  const preset = (typeof r.rigor === "string" ? r.rigor : (rigor.preset ?? "full")) as PresetName
  if (!PRESET_NAMES.includes(preset)) errors.push(`rigor must be one of ${PRESET_NAMES.join(", ")}`)
  return preset
}

function readLimits(r: RawConfig, errors: string[]): { timeoutS: unknown; concurrency: unknown } {
  const timeoutS = r.timeout_s === undefined ? 600 : r.timeout_s
  if (typeof timeoutS !== "number" || !(timeoutS > 0) || timeoutS > MAX_TIMEOUT_S) errors.push(`timeout_s must be a positive number of at most ${MAX_TIMEOUT_S} seconds`)
  const concurrency = r.concurrency === undefined ? 1 : r.concurrency
  if (!Number.isInteger(concurrency) || (concurrency as number) < 1) errors.push("concurrency must be an integer of at least 1")
  return { timeoutS, concurrency }
}

export function validateConfig(raw: unknown): ConfigResult {
  const errors: string[] = []
  if (!isRecord(raw)) return { ok: false, errors: ["the config must be an object"] }
  const r = raw as RawConfig

  const { run, command, goal } = readIdentity(r, errors)
  const { cases, changePaths, frozenPaths, finalCases } = readCaseLists(r, errors)

  const policy = r.policy === undefined ? "ratchet" : r.policy
  if (policy !== "ratchet" && policy !== "frontier") errors.push('policy must be "ratchet" or "frontier"')
  const frontier: FrontierConfig = { ...DEFAULT_FRONTIER }
  readFrontier(r, policy, frontier, errors)

  const metrics = readMetrics(r, errors)

  const preset = readPreset(r, errors)
  const overrides: RigorOverrides = isRecord(r.overrides) ? (r.overrides as RigorOverrides) : {}

  const stop = readStop(r, errors)

  const pr = r.pr === undefined ? "ready" : r.pr
  if (pr !== "ready" && pr !== "draft" && pr !== "off") errors.push('pr must be "ready", "draft" or "off"')

  const prices = readPrices(r, errors)

  const { timeoutS, concurrency } = readLimits(r, errors)

  const strata = readStrata(r, errors)

  if (policy === "frontier" && frontier.parent === "bandit") {
    const refusal = banditRefusal(stop.maxRounds, frontier.cap, frontier.banditMinChildren)
    if (refusal) errors.push(refusal)
  }

  if (errors.length > 0) return { ok: false, errors }
  return {
    ok: true,
    config: {
      run,
      goal,
      command,
      batch: r.batch === true,
      timeoutMs: (timeoutS as number) * 1000,
      concurrency: concurrency as number,
      cases: cases as string[],
      strata,
      finalCases: finalCases as string[],
      metrics,
      changePaths: changePaths as string[],
      frozenPaths: frozenPaths as string[],
      policy: policy as "ratchet" | "frontier",
      ...(policy === "frontier" ? { frontier } : {}),
      preset,
      overrides,
      stop,
      pr: pr as PrSetting,
      prices,
    },
  }
}
