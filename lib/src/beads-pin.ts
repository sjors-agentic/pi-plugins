/** The store pin a shell child gets: the environment pi's `bash` calls and the Beads watchers run bd with. */

import { ambientStore, sessionPinFor } from "./beads-store.ts"

/** Variables the plugin wins on whenever it shapes an environment for bd. */
export const EMBEDDED_PIN_ENV: Readonly<Record<string, string>> = { BEADS_DOLT_SHARED_SERVER: "" }

/**
 * Names the `BEADS_DIR` this plugin pinned. A process started from a pinned shell, such
 * as a pi session an agent launched from it, inherits the pin; the marker tells it apart
 * from a `BEADS_DIR` the user set, so the inheritor resolves its own store per directory
 * instead of following the repository that shell ran in.
 */
export const PIN_MARKER_ENV = "HARNESS_BEADS_PIN"

/** The variables that pin a child to `store`. */
export function pinVariables(store: string): Record<string, string> {
  return { ...EMBEDDED_PIN_ENV, BEADS_DIR: store, [PIN_MARKER_ENV]: store }
}

/** Whether `env` carries a pin this plugin set, rather than a `BEADS_DIR` someone chose. */
function inheritsPin(env: Record<string, string | undefined>): boolean {
  const marker = env[PIN_MARKER_ENV]
  return marker !== undefined && marker !== "" && env.BEADS_DIR === marker
}

/**
 * `env` without a pin this plugin set: what a process that inherited one should start from.
 * A `BEADS_DIR` the user set, even over a pinned shell, stays.
 */
export function withoutInheritedPin<T extends Record<string, string | undefined>>(env: T): T {
  if (env[PIN_MARKER_ENV] === undefined) return env
  const { [PIN_MARKER_ENV]: _marker, ...rest } = env
  if (inheritsPin(env)) delete rest.BEADS_DIR
  return rest as T
}

/** The store a session in `cwd` opens, and who chose it: the user through `BEADS_DIR`, or the shell pin. */
export type SessionStore = { store: string; chosenBy: "user" | "pin" }

/**
 * The store a session in `cwd` opens, by bd's store-command order (1.3.1, rechecked on 1.4.0): a `BEADS_DIR` the user
 * set (an inherited pin does not count), else the checkout's own `.beads` (or the primary
 * checkout's from a linked worktree), else the store an inherited `BEADS_DB` names.
 */
export function sessionStore(
  cwd: string,
  env: Record<string, string | undefined>,
  pinFor: (cwd: string) => string | undefined = sessionPinFor,
): SessionStore | undefined {
  const own = withoutInheritedPin(env)
  if (own.BEADS_DIR !== undefined && own.BEADS_DIR !== "") return { store: own.BEADS_DIR, chosenBy: "user" }
  const pin = ambientStore(cwd, { ...own, BEADS_DIR: undefined }, pinFor)
  return pin === undefined ? undefined : { store: pin, chosenBy: "pin" }
}

/** The store a session starting in `cwd` uses, and the variables that give a shell it. */
export type StoreSelection = {
  /** `base` as the session's shells get it: an inherited pin dropped, the pin for `cwd` set. */
  env: NodeJS.ProcessEnv
  /** Variables to set. */
  set: Record<string, string>
}

/** One selection for a session start, so prime, advisories, gates and shell exports agree. */
export function selectStore(
  cwd: string,
  base: Record<string, string | undefined>,
  pinFor: (cwd: string) => string | undefined = sessionPinFor,
): StoreSelection {
  const own = withoutInheritedPin(base)
  // Pinning the store as `BEADS_DIR` means no later shell change to `BEADS_DB` can move a store command.
  const chosen = sessionStore(cwd, own, pinFor)
  const set = chosen?.chosenBy === "pin" ? pinVariables(chosen.store) : {}
  const env: NodeJS.ProcessEnv = { ...own, ...set }
  return { env, set }
}

/** The environment a gate should assume the child shell gets: `base` plus the pin. */
export function pinnedEnvironment(cwd: string, base: NodeJS.ProcessEnv, pinFor = sessionPinFor): NodeJS.ProcessEnv {
  return selectStore(cwd, base, pinFor).env
}
