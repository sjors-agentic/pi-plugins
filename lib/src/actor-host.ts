import { hostname as osHostname } from "node:os"

/** A host label as it may appear in an actor: letters, digits, `.`, `_` and `-`, at most 64 characters. */
const HOST_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/

/**
 * The machine an actor names: `BEADS_NODE_ID` from `env` when it is a usable label, else the process's own
 * `BEADS_NODE_ID` (an injected environment that names no label is still this process's machine), else the
 * short hostname (up to its first dot), else `unknown`. The same label identifies the machine for `bd reclaim`.
 */
export function actorHost(env: NodeJS.ProcessEnv = process.env, hostname: () => string = osHostname): string {
  const clean = (value: string | undefined): string | undefined => {
    const label = value?.trim().replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 64)
    return label !== undefined && HOST_SEGMENT.test(label) ? label : undefined
  }
  let short: string | undefined
  try {
    short = clean(hostname().split(".")[0])
  } catch {
    short = undefined
  }
  return clean(env.BEADS_NODE_ID) ?? clean(process.env.BEADS_NODE_ID) ?? short ?? "unknown"
}
