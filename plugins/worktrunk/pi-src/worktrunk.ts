import { type ExtensionAPI, isToolCallEventType } from "@earendil-works/pi-coding-agent"
import { namesSwitchCommand, SWITCH_TIMEOUT_MS } from "../shared/switch-timeout.js"

/** pi's bash `timeout` is in seconds. */
export const SWITCH_TIMEOUT_SECONDS = SWITCH_TIMEOUT_MS / 1000

/**
 * The longer timeout for a bash call that runs `wt switch` with a shorter one, so its
 * foreground hooks are not killed half-way; `undefined` when it needs no change. pi's
 * bash tool has no default timeout, so a call without one is left alone.
 */
export function switchTimeout(input: { command: string; timeout?: number }): number | undefined {
  if (input.timeout === undefined || input.timeout >= SWITCH_TIMEOUT_SECONDS) return undefined
  return namesSwitchCommand(input.command) ? SWITCH_TIMEOUT_SECONDS : undefined
}

export function createExtension(): (pi: ExtensionAPI) => void {
  return (pi) => {
    pi.on("tool_call", async (event) => {
      if (!isToolCallEventType("bash", event)) return undefined
      const longer = switchTimeout(event.input)
      if (longer !== undefined) event.input.timeout = longer
      return undefined
    })
  }
}

export default createExtension()
