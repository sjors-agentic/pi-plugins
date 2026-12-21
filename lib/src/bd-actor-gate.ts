import { interpreterCommandString, parse, readsScriptFromStdin, scanShell, stdinSource } from "./beads-shell.ts"

const ACTOR_VARS = ["BEADS_ACTOR", "BD_ACTOR"] as const
type ActorVar = (typeof ACTOR_VARS)[number]

/**
 * Global flags of `bd` itself that consume the next word, read from `bd --help`
 * on 1.3.0 (the same list on 1.4.0). A missing entry is not cosmetic: the parser would take the flag's
 * VALUE for the verb, so `bd --database x close y` would look like verb `x`.
 */
const VALUE_FLAGS = new Set([
  "--actor",
  "--database",
  "--db",
  "-C",
  "--directory",
  "--dolt-auto-commit",
  "--mem-profile",
])

/**
 * Prefixes that keep the following command in command position. They are
 * intentionally limited to shell control words whose condition/body starts
 * with the command immediately after the word; other shell syntax remains
 * fail-closed because it is not a simple invocation.
 */
const CONTROL_PREFIXES: Record<string, true> = {
  "!": true,
  if: true,
  elif: true,
  else: true,
  while: true,
  until: true,
  do: true,
}

const TRANSPARENT_WRAPPERS: Record<string, true> = {
  command: true,
  env: true,
  exec: true,
  nohup: true,
  sudo: true,
  time: true,
}

const WRAPPER_VALUE_FLAGS: Record<string, true> = {
  "-C": true,
  "--chdir": true,
  "--chroot": true,
  "--command-timeout": true,
  "-g": true,
  "--group": true,
  "-h": true,
  "--host": true,
  "-p": true,
  "--prompt": true,
  "-R": true,
  "-T": true,
  "-u": true,
  "--unset": true,
  "--user": true,
}

export interface BdInvocation {
  verb: string
  args: string[]
  /** Global flags and their values, sitting between the `bd` word and the verb. */
  globals: string[]
  /** `NAME=value` assignments prefixed to this very `bd` word. */
  prefix: string[]
  /** Actor values the shell exported before this command, read in order; `null` marks one it cleared or unexported. */
  exported: ActorState
  /** Actor variables removed by an `env -u`/`env -i` wrapper. */
  unset: Partial<Record<ActorVar, true>>
  /**
   * Actor variables whose value here the gate cannot know. Either the command line changes them where the
   * gate cannot place the change, or this `bd` runs nested (a substitution, a pipeline stage, a script fed
   * to a shell) in a command line that changes an actor variable anywhere.
   */
  unverified: Partial<Record<ActorVar, true>>
}

/** A string is an exported value, `null` a variable a shell `unset` cleared or unexported, absent one never touched here. */
type ActorState = Partial<Record<ActorVar, string | null>>

/**
 * One actor variable as the shell holds it. `value` is `undefined` while the ambient environment's value
 * stands and `null` once unset; `exported` is `undefined` while the ambient environment decides. An
 * assignment changes only `value`, an export only `exported`, so the two stay in step.
 */
interface ShellVar {
  value: string | null | undefined
  exported: boolean | undefined
}

/** `"unverified"` marks a variable changed where the gate cannot tell whether, or how, the change ran. */
type ShellVars = Partial<Record<ActorVar, ShellVar | "unverified">>

const OPENERS = new Set(["if", "while", "until", "for", "select", "case"])
const HEADER_ONLY = new Set(["for", "select", "case"])
const CLOSERS = new Set(["fi", "done", "esac"])
const BRANCHES = new Set(["else", "elif"])
const ASSIGNMENT = /^[A-Za-z_]\w*=/
const BOTH: Partial<Record<ActorVar, true>> = { BEADS_ACTOR: true, BD_ACTOR: true }

/** Builtins without modelled options that can set or clear a shell variable named in their arguments. */
const VARIABLE_BUILTINS: Record<string, true> = {
  eval: true,
  getopts: true,
  let: true,
  mapfile: true,
  printf: true,
  read: true,
  readarray: true,
}

const basename = (word: string): string => word.split("/").pop() ?? word

const actorVarOf = (arg: string): ActorVar | undefined =>
  ACTOR_VARS.find((candidate) => arg === candidate || arg.startsWith(`${candidate}=`))

/** What a child process inherits, and which actor variables the gate cannot know there. */
function childView(vars: ShellVars): { exported: ActorState; unverified: Partial<Record<ActorVar, true>> } {
  const exported: ActorState = {}
  const unverified: Partial<Record<ActorVar, true>> = {}
  for (const variable of ACTOR_VARS) {
    const entry = vars[variable]
    if (entry === "unverified") unverified[variable] = true
    else if (entry === undefined || entry.exported === undefined) continue
    else if (entry.exported && typeof entry.value === "string") exported[variable] = entry.value
    else if (!entry.exported || entry.value === null) exported[variable] = null
  }
  return { exported, unverified }
}

/** Apply an `export`, `export -n` or `unset` whose options were already read to the shell's actor variables. */
function applyActorBuiltin(vars: ShellVars, name: "export" | "unset", unexport: boolean, names: string[]): void {
  for (const arg of names) {
    const variable = actorVarOf(arg)
    if (variable === undefined) continue
    const current = vars[variable]
    if (name === "unset") vars[variable] = { value: null, exported: false }
    else if (arg.includes("=")) vars[variable] = { value: arg.slice(variable.length + 1), exported: !unexport }
    else if (unexport) vars[variable] = { value: current === "unverified" ? undefined : current?.value, exported: false }
    // A name-only export publishes the current value; an unset variable has none to publish.
    else if (current === "unverified") continue
    else if (current !== undefined && current.value !== null) vars[variable] = { value: current.value, exported: true }
  }
}

/** Option letters each builtin accepts, from bash 5 `help`; an option outside them leaves its effect unknown. */
const BUILTIN_OPTIONS: Record<string, string> = {
  export: "fnp",
  unset: "fnv",
  declare: "aAfFgilnprtuxI",
  typeset: "aAfFgilnprtuxI",
  local: "aAfFgilnprtuxI",
  readonly: "aAfp",
}

/** A builtin's option letters and the names after them, or `undefined` when an option is one the gate does not know. */
function builtinArgs(name: string, args: string[]): { letters: string; names: string[] } | undefined {
  const known = BUILTIN_OPTIONS[name] ?? ""
  let letters = ""
  let i = 0
  for (; i < args.length; i++) {
    const arg = args[i] as string
    if (arg === "--") {
      i++
      break
    }
    if (arg.length < 2 || (arg[0] !== "-" && arg[0] !== "+")) break
    for (const letter of arg.slice(1)) if (!known.includes(letter)) return undefined
    letters += arg.slice(1)
  }
  return { letters, names: args.slice(i) }
}

/** The actor variables `args` mention anywhere. */
const mentioned = (args: string[]): ActorVar[] =>
  ACTOR_VARS.filter((variable) => args.some((arg) => arg.includes(variable)))

/** What `export`, `unset` or a `declare`-family builtin does to the actor variables, read from its options. */
function applyVariableBuiltin(vars: ShellVars, name: string, args: string[]): void {
  const parsed = builtinArgs(name, args)
  if (parsed === undefined) {
    markUnverified(vars, mentioned(args))
    return
  }
  const { letters, names } = parsed
  const has = (letter: string): boolean => letters.includes(letter)
  if (name === "export") {
    // `-f` names functions. `-p` alone prints; with names bash exports them and zsh only prints them.
    if (has("f")) return
    if (has("p")) {
      markUnverified(vars, mentioned(names))
      return
    }
    applyActorBuiltin(vars, "export", has("n"), names)
    return
  }
  if (name === "unset") {
    if (has("f") && !has("v")) return
    // `-n` unsets a nameref itself, and the gate does not know which names are namerefs.
    if (has("n") || has("f")) {
      markUnverified(vars, mentioned(names))
      return
    }
    applyActorBuiltin(vars, "unset", false, names)
    return
  }
  // The declare family: `-p` only prints and `-f`/`-F` name functions; anything else may set or export.
  if (has("p") || has("f") || has("F")) return
  markUnverified(vars, mentioned(names))
}

/** A bare `NAME=value` sets the value and leaves the export flag alone. */
function applyActorAssignments(vars: ShellVars, assignments: string[]): void {
  for (const assignment of assignments) {
    const variable = actorVarOf(assignment)
    const current = variable === undefined ? undefined : vars[variable]
    if (variable !== undefined && current !== "unverified")
      vars[variable] = { value: assignment.slice(variable.length + 1), exported: current?.exported }
  }
}

/** What one top-level command does to the actor variables, on a copy of `vars`. */
function afterCommand(vars: ShellVars, values: string[], assigned: string[]): ShellVars {
  const after = { ...vars }
  const name = values[0]
  if (values.length === 0) applyActorAssignments(after, assigned)
  // A `command` or `builtin` wrapper around a variable builtin has options of its own; the gate does not
  // emulate them. Only the word in command position after the wrapper and its options counts.
  else if (name === "command" || name === "builtin") {
    let i = 1
    while (name === "command" && values[i]?.startsWith("-") === true && values[i] !== "--") i++
    if (values[i] === "--") i++
    const wrapped = values[i]
    // A wrapper around another wrapper is not followed further: what it mentions is unverified.
    const chained = wrapped === "command" || wrapped === "builtin"
    if (
      wrapped !== undefined &&
      (chained || BUILTIN_OPTIONS[wrapped] !== undefined || VARIABLE_BUILTINS[wrapped] === true)
    )
      markUnverified(after, mentioned(values.slice(i + 1)))
  } else if (name !== undefined && BUILTIN_OPTIONS[name] !== undefined) applyVariableBuiltin(after, name, values.slice(1))
  else if (name !== undefined && VARIABLE_BUILTINS[name] === true) markUnverified(after, mentioned(values.slice(1)))
  return after
}

const changedVars = (before: ShellVars, after: ShellVars): ActorVar[] =>
  ACTOR_VARS.filter((variable) => before[variable] !== after[variable])

function markUnverified(vars: ShellVars, variables: ActorVar[]): void {
  for (const variable of variables) vars[variable] = "unverified"
}

/**
 * Whether any command in the parsed tree, other than a `bd` invocation itself, names an actor variable
 * or clears the environment. A `bd` the gate reads nested is judged on the ambient actor only when
 * nothing does; otherwise its actor cannot be verified.
 */
function actorTouched(parsed: { command: string; nested: unknown[] }): boolean {
  for (const item of scanShell(parsed.command, { executableSubstitutionsOnly: true }).items) {
    if (item.kind !== "command") continue
    const values = item.words.map((word) => word.value)
    let first = 0
    while (first < values.length && ASSIGNMENT.test(values[first] ?? "")) first++
    if (resolveBd(values.slice(first), values.slice(0, first)) !== undefined) continue
    if (values.some((value) => ACTOR_VARS.some((variable) => value.includes(variable)))) return true
    if (values.includes("env") && values.some((value) => value === "-" || value === "-i" || value === "--ignore-environment"))
      return true
  }
  return parsed.nested.some((child) => isParsed(child) && actorTouched(child))
}

function isParsed(value: unknown): value is { command: string; nested: unknown[] } {
  if (value === null || typeof value !== "object") return false
  const candidate = value as { command?: unknown; nested?: unknown }
  return typeof candidate.command === "string" && Array.isArray(candidate.nested)
}

/**
 * Every `bd` invocation in the command line, with the environment it runs under.
 *
 * Read from the shared structural scanner, never from the command text: a quoted
 * word is data, so `echo ";" export BEADS_ACTOR=x` exports nothing and `bd comments
 * add x "bd create y"` creates nothing. Executable substitutions and shell-fed
 * here-documents are read too. An `export BEADS_ACTOR=x` counts for the commands after it;
 * a bare `BEADS_ACTOR=x; bd close y` never does, since without `export` it does not reach `bd`.
 */
export function bdInvocations(command: string): BdInvocation[] {
  return readShell(command, { nested: false, touched: actorTouched(parse(command)) })
}

/** An `&&` / `||` chain after its first command: the variables then, and whether a `||` has come. */
interface Chain {
  base: ShellVars
  or: boolean
}

/**
 * Read `command`. At the top level the actor variables are followed through `;`, newline, `&&`, `||`,
 * `&`, subshells and brace groups. Full shell emulation is out of scope: a change the gate cannot place
 * (a chain member that may not run, a compound body, the final pipeline stage, `eval`) leaves the
 * variable unverified, and a nested `bd` (a substitution, a pipeline stage, a script fed to a shell)
 * gets no state at all, only `touched`.
 */
function readShell(command: string, context: { nested: boolean; touched: boolean }): BdInvocation[] {
  const out: BdInvocation[] = []
  const scan = scanShell(command, { executableSubstitutionsOnly: true })
  const child = { nested: true, touched: context.touched }
  let vars: ShellVars = {}
  // The variables as the current list began; what a background list changes is unverified after it.
  let list: ShellVars = {}
  // Set after the first command of an `&&` / `||` chain: the variables then, and whether a `||` has come.
  let chain: Chain | null = null
  // A subshell `( … )` runs on a copy; whatever it does ends with it.
  const scopes: Array<{ vars: ShellVars; list: ShellVars; chain: Chain | null }> = []
  // An open brace group: the enclosing list's start and chain, restored at its `}`.
  const groups: Array<{ list: ShellVars; chain: Chain | null }> = []
  // Compound-command depth: a body may not run, so what it changes is unverified.
  let compounds = 0
  const isPipe = (other: (typeof scan.items)[number] | undefined): boolean =>
    other?.kind === "operator" && (other.operator === "|" || other.operator === "|&")
  // A chain member after the first may not have run, so what it changed is unverified once the chain ends.
  const endChain = (): void => {
    if (chain !== null) markUnverified(vars, changedVars(chain.base, vars))
    chain = null
  }

  for (const [index, item] of scan.items.entries()) {
    if (item.kind === "operator") {
      const operator = item.operator
      if (operator === "(") {
        scopes.push({ vars, list, chain })
        vars = { ...vars }
        list = { ...vars }
        chain = null
      } else if (operator === ")" && scopes.length > 0) ({ vars, list, chain } = scopes.pop() as (typeof scopes)[number])
      else if (operator === "{") {
        // A brace group runs in this shell, so its changes stand; only its separators are its own. Its
        // lists start from the variables at its entry, and the enclosing list's start comes back at `}`.
        groups.push({ list, chain })
        list = { ...vars }
        chain = null
      } else if (operator === "}" && groups.length > 0) {
        endChain()
        ;({ list, chain } = groups.pop() as (typeof groups)[number])
      } else if (operator === "&&" || operator === "||") {
        chain ??= { base: { ...vars }, or: false }
        // What runs after `||` may follow a failure of the commands before it.
        if (operator === "||") {
          markUnverified(vars, changedVars(chain.base, vars))
          chain.or = true
        }
      } else if (operator === ";" || operator === "\n") {
        endChain()
        list = { ...vars }
      } else if (operator === "&") {
        // A background list runs asynchronously, so what it changed is unverified for what follows.
        endChain()
        const changed = changedVars(list, vars)
        vars = { ...list }
        markUnverified(vars, changed)
        list = { ...vars }
      }
      continue
    }

    const words = item.words
    let k = 0
    let skip = false
    while (k < words.length && words[k]?.quoted === false) {
      const value = words[k]?.value as string
      if (OPENERS.has(value)) {
        compounds++
        skip = HEADER_ONLY.has(value)
      } else if (CLOSERS.has(value)) {
        compounds = Math.max(0, compounds - 1)
        skip = true
      } else if (!BRANCHES.has(value) && value !== "!" && value !== "then" && value !== "do") break
      k++
      if (skip) break
    }
    if (skip) continue

    let a = k
    while (a < words.length && ASSIGNMENT.test(command.slice(words[a]?.start, words[a]?.end))) a++
    const assigned = words.slice(k, a).map((word) => word.value)
    const values = words.slice(a).map((word) => word.value)
    const inPipeline = isPipe(scan.items[index - 1]) || isPipe(scan.items[index + 1])
    const found = resolveBd(values, assigned)

    if (!context.nested && found === undefined) {
      const after = afterCommand(vars, values, assigned)
      const changed = changedVars(vars, after)
      // Every pipeline stage but the last runs in a subshell in every shell; the last one does in bash
      // but not in zsh or under `lastpipe`.
      const finalStage = isPipe(scan.items[index - 1]) && !isPipe(scan.items[index + 1])
      if (changed.length > 0 && !(inPipeline && !finalStage)) {
        if (finalStage || compounds > 0 || chain?.or === true) markUnverified(vars, changed)
        else vars = after
      }
    }

    if (found !== undefined) {
      const scanned = scanGlobals(values, found.next)
      const verb = values[scanned.next]
      if (verb !== undefined) {
        const placed = !context.nested && !inPipeline
        const view = placed ? childView(vars) : { exported: {}, unverified: context.touched ? BOTH : {} }
        out.push({
          verb: verb.toLowerCase(),
          args: values.slice(scanned.next + 1),
          globals: scanned.globals,
          prefix: found.prefix,
          exported: view.exported,
          unset: found.unset,
          unverified: { ...view.unverified },
        })
      }
    }
    const inline = interpreterCommandString(values)
    if (inline !== undefined) out.push(...readShell(inline, child))
    if (readsScriptFromStdin(values)) {
      const script = stdinSource(item)
      if (script !== undefined) out.push(...readShell(script, child))
    }
  }
  for (const source of scan.substitutions) out.push(...readShell(source, child))
  return out
}

/** The `bd` word after shell assignments and transparent wrappers, with what those wrappers set. */
function resolveBd(
  values: string[],
  assigned: string[],
): { next: number; prefix: string[]; unset: Partial<Record<ActorVar, true>> } | undefined {
  let i = 0
  const prefix = [...assigned]
  const unset: Partial<Record<ActorVar, true>> = {}
  while (true) {
    const word = basename(values[i] ?? "")
    if (CONTROL_PREFIXES[word] === true) {
      i++
      continue
    }
    if (TRANSPARENT_WRAPPERS[word] !== true) break
    i++
    if (word === "command") {
      // `command -v bd` only describes `bd`; `command -- bd` and `command -p bd` run it.
      let describes = false
      while (values[i]?.startsWith("-") === true) {
        const flag = values[i] as string
        i++
        if (flag === "--") break
        if (/^-[A-Za-z]*[vV]/.test(flag)) describes = true
      }
      if (describes) return undefined
      continue
    }
    while (true) {
      while (ASSIGNMENT.test(values[i] ?? "")) {
        const assignment = values[i] as string
        prefix.push(assignment)
        const variable = assignment.slice(0, assignment.indexOf("="))
        if (variable === "BEADS_ACTOR" || variable === "BD_ACTOR") delete unset[variable]
        i++
      }
      const flag = values[i]
      if (flag === undefined || !flag.startsWith("-")) break
      if (word === "env") {
        if (flag === "--") {
          i++
          break
        }
        if (flag === "-i" || flag === "--ignore-environment") {
          unset.BEADS_ACTOR = true
          unset.BD_ACTOR = true
          i++
          continue
        }
        const unsetName =
          flag === "-u" || flag === "--unset"
            ? values[i + 1]
            : flag.startsWith("--unset=")
              ? flag.slice("--unset=".length)
              : flag.startsWith("-u") && flag.length > 2
                ? flag.slice(2)
                : undefined
        if (unsetName === "BEADS_ACTOR" || unsetName === "BD_ACTOR") unset[unsetName] = true
        if (flag === "-u" || flag === "--unset") i += 2
        else i++
        continue
      }
      i++
      if (WRAPPER_VALUE_FLAGS[flag] === true) i++
    }
  }
  const word = values[i]
  if (word === undefined || basename(word) !== "bd") return undefined
  return { next: i + 1, prefix, unset }
}

/**
 * The global flags between `bd` and its verb, and where the verb starts.
 *
 * `--flag=value` is one word and consumes nothing after it. Reading it as a bare
 * flag would take the NEXT word for the value and leave the verb one place off,
 * which is how `--directory=/path` came to resolve the wrong store.
 */
function scanGlobals(tokens: string[], from: number): { globals: string[]; next: number } {
  const globals: string[] = []
  let i = from
  while (true) {
    const flag = tokens[i]
    if (flag === undefined || !flag.startsWith("-")) break
    globals.push(flag)
    i++
    if (flag.includes("=")) continue
    if (!VALUE_FLAGS.has(flag)) continue
    const value = tokens[i]
    if (value !== undefined) globals.push(value)
    i++
  }
  return { globals, next: i }
}

/** The value a global flag carries, in either the `--flag value` or `--flag=value` spelling. */
export function globalValue(globals: string[], names: string[]): string | undefined {
  for (const [index, token] of globals.entries()) {
    for (const name of names) {
      if (token === name) return globals[index + 1]
      if (token.startsWith(`${name}=`)) return token.slice(name.length + 1)
    }
  }
  return undefined
}

/**
 * Whether a boolean flag is switched ON, in any spelling the CLI accepts.
 *
 * `--flag` and `--flag=true` are on; `--flag=false` is OFF and treating it as
 * present inverted the meaning of `--readonly=false` and `--help=false`. A value
 * bd itself would reject counts as off, because such a command fails and writes
 * nothing.
 */
export function flagEnabled(tokens: string[], names: string[]): boolean {
  for (const token of tokens) {
    for (const name of names) {
      if (token === name) return true
      if (token.startsWith(`${name}=`)) return TRUTHY[token.slice(name.length + 1)] === true
      // `bd orphans -fj` is `-f -j`, so a fused run of short booleans has to be
      // read letter by letter; matching the whole token missed `-f` entirely.
      if (name.length === 2 && name.startsWith("-") && /^-[A-Za-z]{2,}$/.test(token) && token.includes(name.slice(1))) {
        return true
      }
    }
  }
  return false
}

/** The values Go's flag parsing reads as true. */
const TRUTHY: Record<string, true> = { "": true, "1": true, t: true, T: true, TRUE: true, true: true, True: true }

/**
 * One `bd` invocation read from an argv the plugin itself builds, so an internal
 * spawn is classified by the same rules as a command line an agent typed.
 * `undefined` when the argv carries no verb.
 */
export function invocationFromArgv(args: string[]): BdInvocation | undefined {
  const scanned = scanGlobals(args, 0)
  const verb = args[scanned.next]
  if (verb === undefined) return undefined
  return {
    verb: verb.toLowerCase(),
    args: args.slice(scanned.next + 1),
    globals: scanned.globals,
    prefix: [],
    exported: {},
    unset: {},
    unverified: {},
  }
}
