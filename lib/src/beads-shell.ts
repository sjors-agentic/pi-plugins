/** The shell parser the Beads gates read `bd` commands with, under one import path. */

export {
  type CommandPosition,
  commandFromInput,
  interpreterCommandString,
  type LeadingCd,
  leadingCd,
  type ParsedCommand,
  type ParsedInvocation,
  type ParseFailure,
  parse,
  readsScriptFromStdin,
  type ShellScan,
  type ShellWord,
  type SimpleCommand,
  scanShell,
  stdinSource,
  type Token,
  tokenize,
} from "./shell-command.ts"
export { type ShellToken, shellQuoteBalanced, tokenizeShell } from "./shell-tokenizer.ts"
