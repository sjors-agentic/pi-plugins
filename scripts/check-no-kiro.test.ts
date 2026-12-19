import { expect, test } from "bun:test"
import { matches, scanText } from "./check-no-kiro"

test("flags Kiro, KAS and Crew in any spelling of the product names", () => {
  for (const line of ["Kiro Crew", "mcp__kirocrew_core__x", "kiro_crew", "on KAS", "a Crew session"]) expect(matches(line)).toBe(true)
})

test("leaves ordinary words alone", () => {
  for (const line of ["the crew rowed", "kas is not a word here", "pi only"]) expect(matches(line)).toBe(false)
})

test("CHANGELOG files may mention them", () => {
  expect(scanText("plugins/a/CHANGELOG.md", "Kiro")).toEqual([])
  expect(scanText("plugins/a/README.md", "x\nKiro")).toEqual([{ file: "plugins/a/README.md", line: 2, text: "Kiro" }])
})
