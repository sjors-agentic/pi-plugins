import { expect, test } from "bun:test"

import { challengePrompt } from "./command.ts"

test("the prompt tells pi to read the skill and carries the mode, depth and target", () => {
  const prompt = challengePrompt("auto deep src/http.ts")
  expect(prompt).toStartWith("Read the `code-challenge` skill and follow it.")
  expect(prompt).toContain("Mode: autonomous")
  expect(prompt).toContain("Depth: deep.")
  expect(prompt).toContain("Target: src/http.ts")
  expect(prompt).not.toMatch(/skill tool|OpenCode|OMP/)
})
