import { describe, expect, test } from "bun:test"

import { appendResultText } from "./shell-result.ts"

describe("appendResultText", () => {
  test("appends to string content on a new line", () => {
    expect(appendResultText({ content: "a" }, "b").content).toBe("a\nb")
    expect(appendResultText({ content: "a\n" }, "b").content).toBe("a\nb")
    expect(appendResultText({ content: "" }, "b").content).toBe("b")
  })

  test("adds a text part to array content", () => {
    expect(appendResultText({ content: [{ type: "text", text: "a" }] }, "b").content).toEqual([
      { type: "text", text: "a" },
      { type: "text", text: "b" },
    ])
  })

  test("starts from the text alone when there is no content", () => {
    expect(appendResultText({}, "hint").content).toBe("hint")
  })

  test("leaves the original result and its other fields alone", () => {
    const result = { content: "a", details: { exit: 0 } }
    const next = appendResultText(result, "b")
    expect(result.content).toBe("a")
    expect(next.details).toBe(result.details)
  })
})
