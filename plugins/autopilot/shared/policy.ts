/** No-questions policy and write lanes while a run is armed. Pure. */

/** Tools that ask the user something and wait. */
export const ASK_TOOLS: ReadonlySet<string> = new Set(["question", "parley_ask", "parley_wait", "parley_end", "ask_user", "ask_followup_question", "ask_question"])

/** Whether `tool` (direct, an MCP tool such as `mcp__<server>__ask_question`, or a Code Mode path such as `parley.ask`) asks the user. */
export function isAskTool(tool: string): boolean {
  const name = tool.replace(/^tools\./, "").replace(/[.-]/g, "_").toLowerCase().replace(/^mcp__.*__/, "")
  return ASK_TOOLS.has(name)
}

export const DENY_QUESTION =
  "autopilot is armed: never ask the user. Decide reversible items, log them with autopilot_log (type decision), park irreversible ones as a blocker, and continue."

const ASKING = [/\?\s*$/, /\b(should I|shall I|do you want|would you like|let me know|which (one|option) do you)\b/i]

/** Whether the final text of a turn hands a question to the user. */
export function endsWithQuestion(text: string): boolean {
  const paragraphs = text.trim().split(/\n\s*\n/)
  const last = paragraphs.at(-1)?.trim() ?? ""
  if (last === "") return false
  return ASKING.some((pattern) => pattern.test(last))
}

export const REPROMPT =
  "autopilot is armed and the user is away: do not ask. Pick the most likely answer for anything reversible and log it with autopilot_log (type decision); log irreversible or outward-facing items as a blocker with parked: true. Then continue with the next item."

/** Agents that never write to a checkout, so they run without a write lane. */
export const READ_ONLY_AGENTS: ReadonlySet<string> = new Set([
  "explore",
  "researcher",
  "scout",
  "code-reviewer",
  "pr-reviewer",
  "security-auditor",
  "adversarial-challenger",
  "seance",
  "debug",
  "operator",
  "plan",
])

/** Whether a subagent of `agent` takes one of the run's write lanes. An unknown agent does. */
export function holdsLane(agent: string | undefined): boolean {
  return agent === undefined || !READ_ONLY_AGENTS.has(agent)
}

// --- permission auto-allow ---------------------------------------------------------------------

/** The kinds of effect the permission hook sees. */
export type Effect = "allow" | "deny" | "ask"

/** Resolves a path to its real path, or `undefined` when it does not exist. */
export type Canon = (path: string) => string | undefined

export const EXTERNAL_DIRECTORY = "external_directory"

/**
 * Whether an `external_directory` ask is for exactly `<root>/*` of one of the run's confirmed
 * worktree `roots`. Both sides are compared by real path, so an alias of a root matches and a
 * sibling that shares the prefix, a path under the root, or a symlink leading outside does not.
 * Only an `ask` is ever turned into an allow.
 */
export function ownWorktreeAsk(input: { action: string; effect: Effect; resources: ReadonlyArray<string>; roots: readonly string[]; canon: Canon }): boolean {
  if (input.effect !== "ask" || input.action !== EXTERNAL_DIRECTORY) return false
  if (input.resources.length === 0 || input.roots.length === 0) return false
  const real = new Set(input.roots.flatMap((root) => input.canon(root) ?? []))
  return input.resources.every((resource) => {
    if (!resource.endsWith("/*")) return false
    const root = resource.slice(0, -2)
    if (!root.startsWith("/") || /[*?]/.test(root)) return false
    const resolved = input.canon(root)
    return resolved !== undefined && real.has(resolved)
  })
}

/**
 * Whether an `external_directory` ask is for `<dir>/*` where `dir` is `root`, the real path of the
 * one export directory the run made last (already checked to be a plain directory), or a directory
 * under it. A host may ask for the directory that holds a file, so a reader of an exported file may
 * ask for a subdirectory; the host's types give the resource only as an opaque string, so both
 * forms are accepted and both stay inside that one directory. Real paths are compared, so a symlink
 * inside the export that leads outside, a `..` climb and a sibling sharing the prefix all fail. Only
 * an `ask` is ever turned into an allow.
 *
 * This is a directory grant, not a read grant: the ask carries no read/write distinction (see
 * `PermissionEvaluation`: action, resources, metadata, the originating tool call id), and when the
 * user's rules allow `edit` for paths, `external_directory` is the only prompt between a model and a
 * write there. The directory is therefore model-writable, and the integrity of what a reviewer reads
 * comes from the export's manifest (`verifyExport`), never from this permission.
 */
export function reviewExportAsk(input: { action: string; effect: Effect; resources: ReadonlyArray<string>; root: string | undefined; canon: Canon }): boolean {
  const { root } = input
  if (input.effect !== "ask" || input.action !== EXTERNAL_DIRECTORY || root === undefined || input.resources.length === 0) return false
  return input.resources.every((resource) => {
    if (!resource.endsWith("/*")) return false
    const dir = resource.slice(0, -2)
    if (!dir.startsWith("/") || /[*?]/.test(dir)) return false
    const resolved = input.canon(dir)
    return resolved !== undefined && (resolved === root || resolved.startsWith(`${root}/`))
  })
}

// --- recorded worktree roots -------------------------------------------------------------------

/** A recorded worktree root: where it was, what it resolved to, and which inode it was. */
export type RootIdentity = { path: string; real: string; dev: string; ino: string }

/** What `lstat` says about a path (the last component is not followed). */
export type Probe = { isDirectory: boolean; isSymbolicLink: boolean; dev: string; ino: string }
export type Lstat = (path: string) => Probe | undefined

/** The identity of `path` when it is a plain directory (not a symlink), else `undefined`. */
export function identifyRoot(path: string, lstat: Lstat, canon: Canon): RootIdentity | undefined {
  const stat = lstat(path)
  const resolved = canon(path)
  if (stat === undefined || resolved === undefined || !stat.isDirectory || stat.isSymbolicLink) return undefined
  return { path, real: resolved, dev: stat.dev, ino: stat.ino }
}

/** Whether `root` is still the directory that was recorded: same inode, same device, same real path, still not a symlink. */
export function rootIntact(root: RootIdentity, lstat: Lstat, canon: Canon): boolean {
  const now = identifyRoot(root.path, lstat, canon)
  return now !== undefined && now.real === root.real && now.dev === root.dev && now.ino === root.ino
}

/**
 * Whether a child session's directory is a worktree the run may record: the child can write
 * (not a read-only agent), the project lists the directory, it is not the primary checkout, and it
 * carries the linked-worktree marker.
 */
export function recordableLane(input: { agent: string | undefined; directory: string; listed: ReadonlySet<string>; primary: ReadonlySet<string>; canon: Canon; linked: (directory: string) => boolean }): boolean {
  if (!holdsLane(input.agent)) return false
  const resolved = input.canon(input.directory)
  return resolved !== undefined && input.listed.has(resolved) && !input.primary.has(resolved) && input.linked(input.directory)
}
