import { expect, setDefaultTimeout, test } from "bun:test"
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { writeExecutable } from "../lib/src/executable-fixture.ts"

// A few bash and stub-npm processes per test (the script sleeps 2 s after each created package); 30 s is ample.
setDefaultTimeout(30_000)

const SCRIPT = path.join(import.meta.dir, "npm-trust.sh")

type Stub = {
  /** shell body of `npm trust github` (default: succeed) */
  github?: string
  /** shell body of `npm trust list` (default: any call is a test failure) */
  list?: string
  /** shell body of `npm trust revoke` (default: succeed) */
  revoke?: string
  /** shell body of `npm view` (default: the package exists) */
  view?: string
}

/**
 * Run the script in a throwaway repo with two packages (@x/a, @x/b) and a stub npm. The stub logs every `trust` call to
 * `calls`, one line each, then runs the body for that subcommand. `$PPID` in a body is the script, so a body can interrupt it.
 */
function run(stub: Stub, args: string[]) {
  const dir = mkdtempSync(path.join(tmpdir(), "npm-trust-"))
  try {
    for (const name of ["a", "b"]) {
      mkdirSync(path.join(dir, "plugins", name, "pi"), { recursive: true })
      writeFileSync(path.join(dir, "plugins", name, "pi", "package.json"), JSON.stringify({ name: `@x/${name}` }))
    }
    mkdirSync(path.join(dir, "scripts"))
    copyFileSync(SCRIPT, path.join(dir, "scripts", "npm-trust.sh"))
    const bin = path.join(dir, "bin")
    mkdirSync(bin)
    writeExecutable(
      path.join(bin, "npm"),
      `case "$1" in
  --version) echo 11.15.0 ;;
  whoami) echo tester ;;
  view) ${stub.view ?? "echo 1.0.0"} ;;
  trust) echo "$*" >> "${dir}/calls"
    case "$2" in
      github) ${stub.github ?? "exit 0"} ;;
      list) ${stub.list ?? "echo UNEXPECTED list >&2; exit 99"} ;;
      revoke) ${stub.revoke ?? "exit 0"} ;;
    esac ;;
  *) exit 9 ;;
esac
`,
    )
    const proc = Bun.spawnSync(["bash", path.join(dir, "scripts", "npm-trust.sh"), ...args], {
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

// The stub runs each body inside a one-line case arm, so the text is printed with printf, single-quoted for the shell.
const say = (text: string) => `printf '%s\\n' '${text.replaceAll("'", `'\\''`)}'`
const OURS = { id: "1", type: "github", file: "release.yml", repository: "sjors-agentic/pi-plugins", permissions: "publish, stage publish" }
const OTHER = { id: "8333c249-849c-4b24-8069-017c6621c1b0", type: "github", file: "release.yml", repository: "sjors-agentic/harness-plugins", permissions: "publish, stage publish" }
const CONFLICT = `echo "npm error code E409" >&2; echo "npm error a trusted publisher already exists for another repository" >&2; exit 1`
const GITHUB_CALL = "trust github @x/a --file release.yml --repo sjors-agentic/pi-plugins --allow-publish --yes"

test("plain success: github runs per package, no list is called, no final listing", () => {
  const r = run({}, [])
  expect(r.code).toBe(0)
  expect(r.out).toContain("CREATED @x/a")
  expect(r.out).toContain("CREATED @x/b")
  expect(r.calls.trim().split("\n")).toEqual([GITHUB_CALL, GITHUB_CALL.replace("@x/a", "@x/b")])
  expect(r.out).not.toContain("npm trust list")
})

test("--verify lists every package at the end", () => {
  const r = run({ list: "echo listed" }, ["--verify"])
  expect(r.code).toBe(0)
  expect(r.out).toContain("== npm trust list ==")
  expect(r.calls).toContain("trust list @x/a")
  expect(r.calls).toContain("trust list @x/b")
})

test("already trusted: npm's 'same config' answer is OK, not a failure", () => {
  const r = run({ github: `echo "npm error a trusted publisher with the same config already exists" >&2; exit 1` }, [])
  expect(r.code).toBe(0)
  expect(r.out.match(/^OK /gm)?.length).toBe(2)
  expect(r.out).not.toContain("FAIL")
  expect(r.calls).not.toContain("list")
})

test("another publisher without --replace: SKIP, nothing listed or revoked", () => {
  const r = run({ github: CONFLICT }, [])
  expect(r.code).toBe(0)
  expect(r.out.match(/^SKIP .*another publisher exists/gm)?.length).toBe(2)
  expect(r.calls).not.toContain("list")
  expect(r.calls).not.toContain("revoke")
})

test("another failure is a FAIL per package", () => {
  const r = run({ github: `echo "npm error code E500" >&2; exit 1` }, [])
  expect(r.code).toBe(1)
  expect(r.out.match(/^FAIL /gm)?.length).toBe(2)
  expect(r.err).toContain("E500")
})

test("conflict with --replace: lists that package, revokes the other entry and prints it, then creates ours", () => {
  const r = run({ github: `[ -e "$0.done" ] && exit 0; touch "$0.done"; ${CONFLICT}`, list: say(JSON.stringify([OTHER])) }, ["--replace", "--only", "@x/a"])
  expect(r.code).toBe(0)
  expect(r.out).toContain("REVOKE  @x/a id=8333c249-849c-4b24-8069-017c6621c1b0 was: ")
  expect(r.out).toContain("harness-plugins")
  expect(r.out).toContain("CREATED @x/a (replaced)")
  expect(r.calls.trim().split("\n")).toEqual([GITHUB_CALL, "trust list @x/a --json", "trust revoke @x/a --id=8333c249-849c-4b24-8069-017c6621c1b0", GITHUB_CALL])
})

test("conflict with --replace but ours is already in the listing: OK, nothing revoked", () => {
  const r = run({ github: CONFLICT, list: say(JSON.stringify([OTHER, OURS])) }, ["--replace", "--only", "@x/a"])
  expect(r.out).toContain("OK      @x/a")
  expect(r.calls).not.toContain("revoke")
})

test("a failed create after the revoke names the half-switched package", () => {
  const r = run({ github: CONFLICT, list: say(JSON.stringify([OTHER])) }, ["--replace", "--only", "@x/a"])
  expect(r.code).toBe(1)
  expect(r.out).toContain("HALF-SWITCHED @x/a")
})

test("a failed first revoke does not create and is not half-switched", () => {
  const r = run({ github: CONFLICT, list: say(JSON.stringify([OTHER])), revoke: "exit 1" }, ["--replace", "--only", "@x/a"])
  expect(r.out).toContain("FAIL    @x/a: npm trust revoke failed")
  expect(r.out).not.toContain("HALF-SWITCHED")
  expect(r.calls.match(/trust github/g)?.length).toBe(1)
})

test("a revoke that fails after an earlier one succeeded names the half-switched package", () => {
  const second = { ...OTHER, id: "second" }
  const r = run(
    { github: CONFLICT, list: say(JSON.stringify([OTHER, second])), revoke: `case "$*" in *second*) exit 1 ;; esac` },
    ["--replace", "--only", "@x/a"],
  )
  expect(r.out).toContain("HALF-SWITCHED @x/a")
})

test("a package that is not on npm is skipped without any trust call", () => {
  const r = run({ view: `case "$2" in @x/a) exit 1 ;; *) echo 1.0.0 ;; esac` }, [])
  expect(r.out).toContain("SKIP    @x/a: not on npm yet")
  expect(r.out).toContain("CREATED @x/b")
  expect(r.calls).not.toContain("@x/a")
})

test("--dry-run prints the planned commands and makes no trust call", () => {
  const r = run({}, ["--dry-run", "--replace"])
  expect(r.code).toBe(0)
  expect(r.out).toContain(`DRY     npm ${GITHUB_CALL}`)
  expect(r.calls).toBe("")
})

test("an interrupt during create says no package is half-switched", () => {
  const r = run({ github: `kill -INT $PPID; sleep 1` }, [])
  expect(r.code).toBe(130)
  expect(r.err).toContain("no package was half-switched")
})

test("an interrupt during a replace names the half-switched package", () => {
  const r = run({ github: CONFLICT, list: say(JSON.stringify([OTHER])), revoke: `kill -INT $PPID; sleep 1` }, ["--replace", "--only", "@x/a"])
  expect(r.code).toBe(130)
  expect(r.err).toContain("HALF-SWITCHED @x/a")
})

test("list shapes: a listing that cannot be parsed is a FAIL with the parse error", () => {
  const r = run({ github: CONFLICT, list: `echo hello` }, ["--replace", "--only", "@x/a"])
  expect(r.code).toBe(1)
  expect(r.err).toContain("parse error")
  expect(r.calls).not.toContain("revoke")
})

// Listing shapes the replace path must read: "ours" ends as OK, "other" gets revoked.
const shapes: [string, string, "ours" | "other"][] = [
  ["array", JSON.stringify([OURS]), "ours"],
  ["bare object", JSON.stringify(OURS), "ours"],
  ["trustedPublishers object", JSON.stringify({ trustedPublishers: [OURS] }), "ours"],
  ["permissions as an array", JSON.stringify([{ ...OURS, permissions: ["publish", "stage publish"] }]), "ours"],
  ["notice text before the JSON", `npm notice x\n${JSON.stringify([OURS])}`, "ours"],
  ["same repository, other workflow", JSON.stringify([{ ...OURS, file: "ci.yml" }]), "other"],
  ["similar repository name", JSON.stringify([{ ...OURS, repository: "sjors-agentic/pi-plugins-fork" }]), "other"],
]
for (const [name, json, want] of shapes) {
  test(`replace reads listing shape: ${name}`, () => {
    const r = run({ github: CONFLICT, list: say(json) }, ["--replace", "--only", "@x/a"])
    expect(r.err).not.toContain("parse error")
    expect(r.calls.includes("trust revoke")).toBe(want === "other")
  })
}
