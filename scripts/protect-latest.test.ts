import { expect, setDefaultTimeout, test } from "bun:test"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { writeExecutable } from "../lib/src/executable-fixture.ts"

// One bash and a few stub-npm processes per test.
setDefaultTimeout(30_000)

const SCRIPT = path.join(import.meta.dir, "protect-latest.sh")

type Stub = {
  /** what npm has for `npm view <name>@<version> version`: the string it prints, or "404" or "fail" */
  version?: string
  /** same for `npm view <name> dist-tags.latest` */
  latest?: string
}

function reply(value: string | undefined): string {
  if (value === undefined || value === "404") return `echo "npm error code E404" >&2; exit 1`
  if (value === "fail") return `echo "npm error code ECONNRESET" >&2; exit 1`
  return `echo ${value}`
}

/** Run the script against a package @x/a at `version` with a stub npm that also records its arguments in `calls`. */
function run(version: string, stub: Stub) {
  const dir = mkdtempSync(path.join(tmpdir(), "protect-latest-"))
  try {
    mkdirSync(path.join(dir, "pkg"))
    writeFileSync(path.join(dir, "pkg", "package.json"), JSON.stringify({ name: "@x/a", version }))
    const bin = path.join(dir, "bin")
    mkdirSync(bin)
    writeExecutable(
      path.join(bin, "npm"),
      `echo "$*" >> "${dir}/calls"
case "$2 $3" in
  "@x/a@"*" version") ${reply(stub.version)} ;;
  "@x/a dist-tags.latest") ${reply(stub.latest)} ;;
  *) exit 9 ;;
esac
`,
    )
    const proc = Bun.spawnSync(["bash", SCRIPT, path.join(dir, "pkg"), "https://registry.example"], {
      env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
    })
    let calls = ""
    try {
      calls = readFileSync(path.join(dir, "calls"), "utf8")
    } catch {}
    return { code: proc.exitCode, out: proc.stdout.toString(), err: proc.stderr.toString(), calls }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test("refuses a version below the registry's latest", () => {
  const r = run("1.2.0", { version: "404", latest: "1.3.0" })
  expect(r.code).toBe(1)
  expect(r.out).toContain("would move latest backward")
})

test("refuses a lower major, minor and patch alike, comparing numerically", () => {
  expect(run("1.9.0", { version: "404", latest: "1.10.0" }).code).toBe(1)
  expect(run("1.2.3", { version: "404", latest: "1.2.10" }).code).toBe(1)
  expect(run("9.0.0", { version: "404", latest: "10.0.0" }).code).toBe(1)
})

test("allows a higher version", () => {
  expect(run("1.3.0", { version: "404", latest: "1.2.9" }).code).toBe(0)
})

test("allows a stable version over a prerelease of the same core and refuses a prerelease of a higher core", () => {
  expect(run("1.3.0", { version: "404", latest: "1.3.0-rc.1" }).code).toBe(0)
  expect(run("1.3.0", { version: "404", latest: "1.4.0-rc.1" }).code).toBe(1)
})

test("passes a first publish, where npm has no package", () => {
  expect(run("1.0.0", { version: "404", latest: "404" }).code).toBe(0)
})

test("passes a version npm already has, even below latest: the action skips it", () => {
  const r = run("1.2.0", { version: "1.2.0", latest: "1.3.0" })
  expect(r.code).toBe(0)
  expect(r.out).toContain("already on npm")
})

test("fails closed when the registry cannot be read", () => {
  expect(run("1.3.0", { version: "fail", latest: "1.2.0" }).code).toBe(1)
  expect(run("1.3.0", { version: "404", latest: "fail" }).code).toBe(1)
})

test("reads through the given registry and an empty cache and user config of its own", () => {
  const { calls } = run("1.3.0", { version: "404", latest: "1.2.0" })
  expect(calls).toContain("--registry https://registry.example")
  expect(calls).toMatch(/--cache \S+\/npm /)
  expect(calls).toMatch(/--userconfig \S+\/npmrc/)
})
