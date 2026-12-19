import { describe, expect, test } from "bun:test"
import type { ExtensionAPI, ExtensionContext, ToolCallEvent } from "@earendil-works/pi-coding-agent"
import { createExtension, SWITCH_TIMEOUT_SECONDS, switchTimeout } from "./worktrunk.ts"

type Handler = (event: unknown, ctx: ExtensionContext) => unknown

/** Load the extension into a fake pi; returns its `tool_call` handler. */
function load() {
  const handlers = new Map<string, Handler>()
  const pi = {
    on: (name: string, handler: Handler) => handlers.set(name, handler),
  } as unknown as ExtensionAPI
  createExtension()(pi)
  expect([...handlers.keys()]).toEqual(["tool_call"])
  const ctx = { cwd: "/repo" } as ExtensionContext
  return { call: (event: ToolCallEvent) => handlers.get("tool_call")?.(event, ctx) }
}

const bash = (command: string, timeout?: number): ToolCallEvent & { input: { command: string; timeout?: number } } => ({
  type: "tool_call",
  toolCallId: "c1",
  toolName: "bash",
  input: timeout === undefined ? { command } : { command, timeout },
})

describe("worktrunk pi switch timeout", () => {
  test("raises a shorter timeout on wt switch and leaves everything else alone", () => {
    const create = "wt switch -y --create --no-cd --base abc --format json feat"
    expect(switchTimeout({ command: create, timeout: 30 })).toBe(SWITCH_TIMEOUT_SECONDS)
    expect(switchTimeout({ command: create })).toBeUndefined()
    expect(switchTimeout({ command: create, timeout: 900 })).toBeUndefined()
    expect(switchTimeout({ command: "wt list", timeout: 30 })).toBeUndefined()
    expect(switchTimeout({ command: "wt switch --help", timeout: 30 })).toBeUndefined()
  })

  test("the tool_call handler mutates the bash input in place", async () => {
    const { call } = load()
    const event = bash("wt switch -y --create --no-cd --base abc --format json feat", 10)
    expect(await call(event)).toBeUndefined()
    expect(event.input.timeout).toBe(SWITCH_TIMEOUT_SECONDS)
  })
})

describe("worktrunk pi tool_call", () => {
  test("refuses nothing: a worker-to-epic merge, with or without history flags, passes", async () => {
    const { call } = load()
    expect(await call(bash("wt merge epic"))).toBeUndefined()
    expect(await call(bash("wt merge epic --no-squash --no-ff"))).toBeUndefined()
    expect(await call(bash("wt merge main"))).toBeUndefined()
  })

  test("leaves non-bash tools and pi-subagents' own wt switch form alone", async () => {
    const { call } = load()
    expect(await call({ type: "tool_call", toolCallId: "c2", toolName: "write", input: { path: "x", content: "wt merge epic" } })).toBeUndefined()
    expect(
      await call(bash("wt -C /repo switch --create child --base abc --no-cd --no-hooks --format json")),
    ).toBeUndefined()
  })
})
