import { DEPTHS, type Depth } from "./lenses.ts"

export const COMMAND = "code-challenge"
export const SKILL = "code-challenge"

export const COMMAND_DESCRIPTION = "challenge code for simplification, performance and structure: [auto] [quick|standard|deep] [target]"

const LOAD_SKILL = `Read the \`${SKILL}\` skill and follow it.`

export type Invocation = { autonomous: boolean; depth: Depth | undefined; target: string }

/**
 * Read `[auto] [quick|standard|deep] [target ...]`. The two keywords are recognised only at the
 * front, in either order; everything after them is the target, which may be empty.
 */
export function parseInvocation(args: string): Invocation {
  const words = args.trim().split(/\s+/).filter(Boolean)
  let autonomous = false
  let depth: Depth | undefined
  for (;;) {
    const word = words[0]?.toLowerCase()
    if (word === "auto" && !autonomous) autonomous = true
    else if (depth === undefined && DEPTHS.includes(word as Depth)) depth = word as Depth
    else break
    words.shift()
  }
  return { autonomous, depth, target: words.join(" ") }
}

/** The prompt `/code-challenge` submits: load the skill and pass the mode, depth and target on. */
export function challengePrompt(args: string): string {
  const { autonomous, depth, target } = parseInvocation(args)
  return [
    LOAD_SKILL,
    `Mode: ${autonomous ? "autonomous (ask only what INTAKE cannot infer; never post)" : "interactive"}.`,
    depth ? `Depth: ${depth}.` : "Depth: not given; INTAKE decides (default standard).",
    target ? `Target: ${target}` : "Target: not given; INTAKE asks or infers it from the branch diff.",
  ].join("\n\n")
}
