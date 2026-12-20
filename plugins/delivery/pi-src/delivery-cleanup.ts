// The pi extension of delivery: one tool, `delivery_cleanup`, for an explicit call in the session's
// repository, or in another repository's clone named by `repo` with `repoPath` or `worktree`. It runs
// `cleanupDelivery` (`../shared/cleanup.ts`) with its proofs, removal and continuation receipt, under
// the on-disk worktree lock every delivery remover takes (`@srobroek/pi-lib/worktree-locks`): two
// pi sessions can clean the same worktree at once. The input contract and the result text come from
// `../shared/cleanup-tool.ts`.
//
// There is no retry, no background or post-land cleanup and no clone registry. A cleanup of another
// repository runs in that clone under the same lock, bound to its git common directory; a receipt or
// worktree of another repository named without `repo` is refused. Nothing here prompts, so a session
// without a UI (a subagent) runs it the same way; OMP's approval mode decides whether to ask before
// the call.
//
// The settings, the result form and the schema cast come from `./host.ts`, which `delivery_land`
// shares; only types and `getAgentDir` come from the host package.

import type { ExtensionAPI, ToolDefinition } from "@earendil-works/pi-coding-agent"
import { type LockOptions, lockedWorktreeRead } from "@srobroek/pi-lib/worktree-locks"
import { type CleanupDeps, cleanupDelivery, type DeliveryCleanupParams } from "../shared/cleanup.ts"
import { CLEANUP_ACTION, CLEANUP_INPUT, CLEANUP_OUTPUT, type CleanupToolResult, cleanupToolResult } from "../shared/cleanup-tool.ts"
import { type GitRunner, repositoryContext } from "../shared/landing-receipt.ts"
import { callGitlabHosts, schema, toToolResult } from "./host.ts"

/** The lease owner written into the lock record. Diagnostic only: the lock is the same one every remover takes. */
const LOCK_OWNER = "delivery (pi)"

/** Why a retargeted cleanup stops when the clone's git common directory is no longer the one verified. */
export function commonDriftReason(root: string, verified: string, observed: string | null): string {
  return `worktree.held: observed the git common directory of ${JSON.stringify(root)} as ${JSON.stringify(observed)}, expected ${JSON.stringify(verified)}, the one verified when the cleanup was retargeted there; nothing was removed`
}

export const UNRESOLVED_COMMON =
  "worktree.held: observed the git common directory could not be resolved, expected a coordination store; nothing was removed"

export const DESCRIPTION =
  "Remove a landed PR's worktree and local branch after proving its landing receipt.\n" +
  "Explicit calls only. Another repository needs repo with repoPath or worktree. Proves the merge and closed beads, refuses a dirty tree, unpushed commits or a worktree a process still uses, then removes the worktree (no force) and branch and writes a continuation receipt. It asks nothing."

/** Test seams; a host passes none. */
export type PiCleanupDeps = {
  /** Further deps for `cleanupDelivery` (a runner, a clock, bounds, the environment); never the coordination or the signal. */
  cleanup?: Omit<CleanupDeps, "signal" | "proofSection" | "removalSection" | "coordinate">
  /** Lock options over the defaults (for example a shorter wait). */
  lock?: Partial<LockOptions>
  /** The Git reader behind the session repository's common directory. */
  observe?: GitRunner
  now?: () => number
  /** The user settings file whose `delivery` key may name GitLab hosts; a host passes none, so the default path is read. */
  settingsPath?: string
}

type SessionCoordination = Required<Pick<CleanupDeps, "proofSection" | "removalSection" | "coordinate">>

/**
 * The coordination of a cleanup in the session's repository at `cwd`. The proofs and the removal each
 * run under the worktree's on-disk lock in the repository's git common directory, so a second remover
 * of the same worktree waits or is refused. Another repository's clone (`coordinate`) gets the same
 * lock, bound to that clone's root.
 */
export function sessionCoordination(
  cwd: string,
  deps: Pick<PiCleanupDeps, "lock" | "observe" | "now" | "cleanup"> = {},
  verified?: string,
): SessionCoordination {
  const now = deps.now ?? Date.now
  const lock: LockOptions = { sessionID: LOCK_OWNER, now, ...deps.lock }
  // Observed on every use: a checkout can move between calls.
  // A retargeted cleanup passes the common directory it verified; an observation that differs fails closed.
  const common = async (): Promise<{ dir: string } | { reason: string }> => {
    const observed = (await repositoryContext(cwd, deps.observe))?.commonDir ?? null
    if (verified !== undefined && observed !== verified) return { reason: commonDriftReason(cwd, verified, observed) }
    return observed === null ? { reason: UNRESOLVED_COMMON } : { dir: observed }
  }
  return {
    proofSection: async (worktree, read) => {
      const resolved = await common()
      if ("reason" in resolved) return { ok: false, reason: resolved.reason }
      const outcome = await lockedWorktreeRead(resolved.dir, worktree, lock, read)
      if (outcome.locked) return outcome.value
      return { ok: false, reason: `worktree.held: observed ${outcome.reason}, expected no competing remover; nothing was removed` }
    },
    removalSection: async (worktree, run) => {
      const resolved = await common()
      if ("reason" in resolved) return { ok: false, reason: resolved.reason }
      const outcome = await lockedWorktreeRead(resolved.dir, worktree, lock, run)
      if (outcome.locked) return outcome.value
      return { ok: false, reason: `worktree.held: observed ${outcome.reason}, expected no competing remover; nothing was removed` }
    },
    coordinate: async ({ common: verified, root }) => {
      const { coordinate: _nested, ...bound } = sessionCoordination(root, deps, verified)
      return bound
    },
  }
}

/** One explicit cleanup in the session's repository at `cwd`, in the host-neutral result form. */
export async function runCleanup(
  params: DeliveryCleanupParams,
  cwd: string,
  signal: AbortSignal | undefined,
  deps: PiCleanupDeps = {},
  gitlabHosts: readonly string[] = [],
): Promise<CleanupToolResult> {
  const result = await cleanupDelivery(params, cwd, { ...deps.cleanup, gitlabHosts, signal, ...sessionCoordination(cwd, deps) })
  return cleanupToolResult(result)
}

/** OMP's approval tier for a tool (omp://approval-mode.md); pi ignores the key. */
export type CleanupTool = ToolDefinition & { approval: "exec" }

export function cleanupTool(deps: PiCleanupDeps = {}): CleanupTool {
  return {
    name: CLEANUP_ACTION,
    label: "Delivery: clean up a landed PR",
    description: DESCRIPTION,
    parameters: schema(CLEANUP_INPUT),
    outputSchema: schema(CLEANUP_OUTPUT),
    // It runs git, gh, glab and bd and removes a worktree, so OMP's approval mode governs it as exec.
    approval: "exec",
    execute: async (_id, params, signal, _onUpdate, ctx) =>
      toToolResult(await runCleanup(params as DeliveryCleanupParams, ctx.cwd, signal, deps, callGitlabHosts(ctx, deps.settingsPath))),
  }
}

export default function delivery(pi: ExtensionAPI): void {
  pi.registerTool(cleanupTool())
}
