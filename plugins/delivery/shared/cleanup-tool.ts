/**
 * The `delivery_cleanup` tool contract: its input and output schemas and the result a call
 * returns. The pi extension (`pi-src/delivery-cleanup.ts`) builds its tool from here, over
 * `cleanupDelivery`.
 */
import type { CleanupResult } from "./cleanup.ts"

export const CLEANUP_ACTION = "delivery_cleanup"

export const CLEANUP_INPUT = {
  type: "object",
  properties: {
    receipt: {
      type: "string",
      minLength: 1,
      description: "Landing receipt path; default the newest",
    },
    pr: { type: "integer", minimum: 1, description: "PR number; must match the receipt" },
    branch: { type: "string", minLength: 1, description: "Branch; must match the receipt" },
    worktree: { type: "string", minLength: 1, description: "Worktree; must match the receipt" },
    remote: { type: "string", minLength: 1, description: "Remote; must match the receipt" },
    repo: { type: "string", minLength: 1, description: "<owner>/<name>; must match the receipt" },
    repoPath: { type: "string", minLength: 1, description: "Local checkout of repo; cleanup runs there" },
  },
  additionalProperties: false,
} as const

export const CLEANUP_OUTPUT = {
  type: "object",
  properties: {
    ok: { type: "boolean" },
    receiptPath: { type: "string" },
    branch: { type: "string" },
    worktree: { type: "string" },
    remoteBranchAbsence: { type: "string", enum: ["absent", "present", "unknown"] },
    alreadyCleaned: { type: "boolean" },
    partlyRemoved: { type: "boolean" },
    removed: { type: "array", items: { type: "string" } },
    skipped: { type: "array", items: { type: "string" } },
    reason: { type: "string" },
    receipt: { type: "object" },
  },
  required: ["ok"],
} as const

/** What a call returns, in the host-neutral form: the structured output, the text and the persisted metadata. */
export type CleanupToolResult = { output: Record<string, unknown>; content: string; metadata: Record<string, unknown> }

/** The persisted metadata: the output without the full receipt, which lives on disk. */
export function metadataOf(output: Record<string, unknown>): Record<string, unknown> {
  const { receipt: _receipt, ...rest } = output
  return rest
}

function cleanupOutput(result: CleanupResult): Record<string, unknown> {
  if (!result.ok) return { ok: false, reason: result.reason }
  return {
    ok: true,
    receiptPath: result.path,
    branch: result.receipt.branch.name,
    worktree: result.receipt.worktree.path ?? "",
    remoteBranchAbsence: result.remoteBranchAbsence,
    alreadyCleaned: result.alreadyCleaned,
    partlyRemoved: result.partlyRemoved,
    removed: result.report.removed,
    skipped: result.report.skipped,
    receipt: result.receipt as Record<string, unknown>,
  }
}

/** The text `delivery_cleanup` returns: a refusal, nothing to remove, a removal that stopped part-way, or what it removed. Pure. */
export function cleanupText(result: CleanupResult): string {
  if (!result.ok) return `delivery_cleanup refused: ${result.reason}`
  const skipped = result.report.skipped.length > 0 ? `; skipped: ${result.report.skipped.join("; ")}` : ""
  const receipt = `\nreceipt: ${result.path}`
  if (result.alreadyCleaned) return `delivery_cleanup: nothing to remove. ${result.report.skipped.join("; ")}.${receipt}`
  if (result.partlyRemoved) {
    return `delivery_cleanup: removal attempted, partly removed, unverified: ${result.receipt.worktree.path ?? ""}${skipped}.${receipt}`
  }
  return `delivery_cleanup removed ${result.report.removed.join(", ")}${skipped}; remote branch ${result.remoteBranchAbsence}.${receipt}`
}

/** The result of a call `cleanupDelivery` answered. Pure. */
export function cleanupToolResult(result: CleanupResult): CleanupToolResult {
  const output = cleanupOutput(result)
  return { output, content: cleanupText(result), metadata: metadataOf(output) }
}
