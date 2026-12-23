// Names of the files in `plugins/<name>/common/`, mostly agent files in `common/agents/`.

const PI_SUFFIX = ".pi.md"

/** Whether a `common/agents/` file name holds an agent's Pi form; harness-kit copies it without translation. */
export const isPiAgentFile = (name: string) => name.endsWith(PI_SUFFIX)

export { openCodeForms } from "../lib/src/authoring-lint/markdown.ts"
