import { expect, test } from "bun:test"

import { catalogEntries, DEFAULT_CATALOG_URL, installHint, REPOSITORY, scanSources } from "./scan.ts"

const INVENTORY = {
  plugins: [
    { name: "beads", description: "ledger tools", harnesses: { pi: {} }, piName: "pi-beads-enforcer" },
    { name: "legacy", description: "ledger legacy", harnesses: { opencode: {} } },
  ],
}

test("the default catalog is this repository's inventory, the file that exists on main", () => {
  expect(REPOSITORY).toBe("sjors-agentic/pi-plugins")
  expect(DEFAULT_CATALOG_URL).toBe("https://raw.githubusercontent.com/sjors-agentic/pi-plugins/main/inventory.json")
})

test("a scan without a harness reads the pi inventory and hints an npm install", async () => {
  const urls: string[] = []
  const fetchFn = (async (input: string | URL | Request) => {
    urls.push(String(input))
    return new Response(JSON.stringify(INVENTORY))
  }) as typeof fetch
  const report = await scanSources({ query: "ledger", sources: ["catalog"] }, { fetchFn })
  expect(urls).toEqual([DEFAULT_CATALOG_URL])
  const hits = report.results.find((result) => result.source === "catalog")?.hits ?? []
  expect(hits.map((hit) => hit.name)).toEqual(["beads"])
  expect(hits[0]?.install).toBe("pi install npm:@srobroek/pi-beads-enforcer")
})

test("catalogEntries keeps only plugins that ship a pi tree unless told otherwise", () => {
  expect(catalogEntries(INVENTORY)?.entries.map((entry) => entry.name)).toEqual(["beads"])
  expect(installHint("pi", "find-tools")).toBe("pi install npm:@srobroek/pi-find-tools")
})

test("OMP reads the same pi inventory and gets the npm package of the pi bundle as its install hint", async () => {
  const urls: string[] = []
  const fetchFn = (async (input: string | URL | Request) => {
    urls.push(String(input))
    return new Response(JSON.stringify(INVENTORY))
  }) as typeof fetch
  const report = await scanSources({ query: "ledger", sources: ["catalog"] }, { fetchFn, harness: "omp" })
  expect(urls).toEqual([DEFAULT_CATALOG_URL])
  const hits = report.results.find((result) => result.source === "catalog")?.hits ?? []
  expect(hits.map((hit) => hit.name)).toEqual(["beads"])
  expect(hits[0]?.install).toContain("@srobroek/pi-beads-enforcer")
  expect(hits[0]?.url).toBe("https://github.com/sjors-agentic/pi-plugins/tree/main/plugins/beads/pi")
  expect(catalogEntries(INVENTORY, "omp")?.entries.map((entry) => entry.name)).toEqual(["beads"])
  expect(installHint("omp", "find-tools")).toContain("@srobroek/pi-find-tools")
})
