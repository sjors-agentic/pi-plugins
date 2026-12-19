/**
 * The beads plugin's one `shell` decision: every bash call starts with the session's actor.
 * It refuses no command and adds no advisory. The embedded-write lock, the store pin, the
 * actor and create-slice advisories and the binary-hooks guard are gone; the per-session actor
 * stays because `bd update --claim` is idempotent for one actor, so two sessions that share
 * an actor can both claim a bead.
 */

/**
 * The fixed prefix every shell call starts with. `bd` resolves its actor as `--actor`, then
 * BEADS_ACTOR, then BD_ACTOR, so the prefix clears an inherited BEADS_ACTOR and exports
 * BD_ACTOR, the lowest choice. Whatever the agent sets later in its own command wins by normal
 * shell order and bd precedence; no parse decides whether to inject.
 */
export function withActorPrefix(command: string, actor: string): string {
  return `unset BEADS_ACTOR; export BD_ACTOR='${actor.replaceAll("'", "'\\''")}'; ${command}`
}

/** The environment a command starts from once the actor prefix has run. */
export function actorEnvironment(env: NodeJS.ProcessEnv, actor: string | undefined): NodeJS.ProcessEnv {
  if (actor === undefined) return env
  const { BEADS_ACTOR: _cleared, ...rest } = env
  return { ...rest, BD_ACTOR: actor }
}
