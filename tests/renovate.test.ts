import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import path from "node:path"

const root = path.join(import.meta.dir, "..")
const config = JSON.parse(readFileSync(path.join(root, "renovate.json"), "utf8"))

interface Manager {
  description: string
  managerFilePatterns: string[]
  matchStrings: string[]
}
const managers = config.customManagers as Manager[]

/** Renovate's "/regex/" pattern form; Renovate compiles named groups and lookaheads as JS does. */
const filePattern = (pattern: string) => new RegExp(pattern.slice(1, -1))

const files = [...new Bun.Glob("{docs,lib,plugins,scripts}/**").scanSync({ cwd: root, dot: true })].filter(
  (file) => !file.includes("node_modules/"),
)

/** Files that a disabling packageRule removes from every custom manager. */
const disabled = ((config.packageRules ?? []) as { enabled: boolean; matchFileNames?: string[] }[])
  .filter((rule) => rule.enabled === false)
  .flatMap((rule) => (rule.matchFileNames ?? []).map((glob) => new Bun.Glob(glob)))

function selected(manager: Manager): string[] {
  const patterns = manager.managerFilePatterns.map(filePattern)
  return files
    .filter((file) => patterns.some((pattern) => pattern.test(file)))
    .filter((file) => !disabled.some((glob) => glob.match(file)))
}

test("custom managers select sources only, never generated copies", () => {
  for (const manager of managers) {
    for (const file of selected(manager)) {
      expect(file).not.toMatch(/^plugins\/[^/]+\/claude\//)
      expect(file).not.toMatch(/^plugins\/[^/]+\/opencode\/(skills|agents|formulas|dist)\//)
      expect(file).not.toMatch(/INVENTORY\.md$/)
      expect(file).not.toMatch(/^plugins\/[^/]+\/opencode\/\.mcp\.json$/)
    }
  }
})

test.each(managers.map((manager) => [manager.description, manager] as const))(
  "custom manager matches a real pin: %s",
  (_description, manager) => {
    const regexes = manager.matchStrings.map((source) => new RegExp(source, "g"))
    const hits = selected(manager).filter((file) => {
      const text = readFileSync(path.join(root, file), "utf8")
      return regexes.some((regex) => text.match(regex) !== null)
    })
    expect(hits.length).toBeGreaterThan(0)
  },
)

/** The pins one manager captures from a text, as `name@version`. */
function pins(description: string, text: string): string[] {
  const manager = managers.find((candidate) => candidate.description === description)
  if (!manager) throw new Error(`no custom manager "${description}"`)
  return manager.matchStrings.flatMap((source) =>
    [...text.matchAll(new RegExp(source, "g"))].map((hit) => `${hit.groups?.depName}@${hit.groups?.currentValue}`),
  )
}

// A formatter may split `args` across lines, and an argument may itself contain `]`
// (botocore[crt]); every pin must still be captured, not just one per file.
test("the .mcp.json managers capture every uvx and npx pin, on one line or across lines", () => {
  const uvx = "Exact PyPI pins in .mcp.json sources: uvx servers"
  const npx = "Exact npm pins in .mcp.json sources: npx servers"
  const servers = {
    mcpServers: {
      proxy: { command: "uvx", args: ["mcp-proxy-for-aws-cli@2.0.0", "https://example.com/mcp", "--read-only"] },
      pricing: { command: "uvx", args: ["--with", "botocore[crt]", "awslabs.aws-pricing-mcp-server@1.1.2"] },
      scanner: { command: "npx", args: ["-y", "accessibility-scanner-mcp@0.3.1"] },
      scoped: { command: "npx", args: ["-y", "@wire-dsl/mcp-server@0.1.3"] },
    },
  }
  for (const text of [JSON.stringify(servers), JSON.stringify(servers, null, 2)]) {
    expect(pins(uvx, text)).toEqual(["mcp-proxy-for-aws-cli@2.0.0", "awslabs.aws-pricing-mcp-server@1.1.2"])
    expect(pins(npx, text)).toEqual(["accessibility-scanner-mcp@0.3.1", "@wire-dsl/mcp-server@0.1.3"])
  }
})
