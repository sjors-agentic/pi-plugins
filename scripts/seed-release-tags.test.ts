import { expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { baselineTags } from "./seed-release-tags.ts"

test("a baseline tag is <name>--v<version> for each plugin directory that has a package.json", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "seed-tags-"))
  try {
    mkdirSync(path.join(dir, "beads"))
    writeFileSync(path.join(dir, "beads", "package.json"), JSON.stringify({ name: "beads", version: "1.2.3" }))
    mkdirSync(path.join(dir, "empty"))
    writeFileSync(path.join(dir, "notes.md"), "not a plugin")
    expect(baselineTags(dir)).toEqual(["beads--v1.2.3"])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
