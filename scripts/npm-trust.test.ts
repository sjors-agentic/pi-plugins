import { expect, setDefaultTimeout, test } from "bun:test"
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { writeExecutable } from "../lib/src/executable-fixture.ts"

// A few bash and stub-npm processes per test; well under a second each, 30 s covers a slow endpoint scan.
setDefaultTimeout(30_000)

const SCRIPT = path.join(import.meta.dir, "npm-trust.sh")

/**
 * Run the script in a throwaway repo with two packages (@x/a, @x/b) and a stub npm.
 * `list` is the shell body of the stub's `trust list` branch; `change` is the body for `trust revoke` and `trust github`
 * (the stub logs each such call to `calls`, one per line, and runs `change` after it).
 */
function run(list: string, args: string[], change = "exit 0") {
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
  view) echo 1.0.0 ;;
  trust) if [ "$2" = list ]; then
${list}
  else echo "$*" >> "${dir}/calls"; ${change}; fi ;;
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
    return {
      code: proc.exitCode,
      out: proc.stdout.toString(),
      err: proc.stderr.toString(),
      calls,
    }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

const say = (json: string) => `cat <<'JSON'\n${json}\nJSON`
const OURS = { id: "1", type: "github", file: "release.yml", repository: "sjors-agentic/pi-plugins", permissions: "publish, stage publish" }
const OTHER = { id: "8333c249-849c-4b24-8069-017c6621c1b0", type: "github", file: "release.yml", repository: "sjors-agentic/harness-plugins", permissions: "publish, stage publish" }

// npm 12.2.3's real answer without a one-time password: JSON on stdout, the same text as "npm error" lines on stderr.
const EOTP = `cat <<'JSON'
{
  "error": {
    "code": "EOTP",
    "summary": "This operation requires a one-time password.",
    "detail": "Open this URL in your browser to authenticate:\\n  https://www.npmjs.com/auth/cli/e74e1ac6\\n\\nAfter authenticating",
    "authUrl": "https://www.npmjs.com/auth/cli/e74e1ac6"
  }
}
JSON
echo 'npm error code EOTP' >&2
echo 'npm error   https://www.npmjs.com/auth/cli/e74e1ac6' >&2
exit 1`

test("EOTP on --dry-run stops once with the steps and the bare URL, not one FAIL per package", () => {
  const r = run(EOTP, ["--dry-run"])
  expect(r.code).toBe(3)
  expect(r.err).toContain("Open https://www.npmjs.com/auth/cli/e74e1ac6 in a browser")
  expect(r.err).toContain("skip 2FA for the next 5 minutes")
  expect(r.err.match(/EOTP/g)?.length).toBe(1)
  expect(r.out).not.toContain("FAIL")
})

test("another listing failure is a FAIL per package, with npm's exit status, stderr and stdout shown", () => {
  const r = run(`echo 'boom' >&2; echo partial; exit 1`, ["--dry-run"])
  expect(r.code).toBe(1)
  expect(r.out.match(/FAIL /g)?.length).toBe(2)
  expect(r.err).toContain("npm exited 1")
  expect(r.err).toContain("npm stderr: boom")
  expect(r.err).toContain("npm stdout: partial")
})

// Every shape `npm trust list --json` may take. "ours" must read as OK and "other" as a foreign publisher; none may FAIL.
const shapes: [string, string, "ours" | "other" | "none"][] = [
  ["array with one entry", JSON.stringify([OURS]), "ours"],
  ["bare object (one entry)", JSON.stringify(OURS), "ours"],
  ["object with trustedPublishers", JSON.stringify({ trustedPublishers: [OURS] }), "ours"],
  ["object with data", JSON.stringify({ data: [OURS] }), "ours"],
  ["entry with several permissions as an array", JSON.stringify([{ ...OURS, permissions: ["publish", "stage publish"] }]), "ours"],
  ["entry without repository and file fields", JSON.stringify([{ id: "1", config: { repo: "sjors-agentic/pi-plugins", workflow: "release.yml" } }]), "ours"],
  ["foreign repository (the owner's real entry)", JSON.stringify([OTHER]), "other"],
  ["same repository, other workflow file", JSON.stringify([{ ...OURS, file: "ci.yml" }]), "other"],
  ["similar repository name", JSON.stringify([{ ...OURS, repository: "sjors-agentic/pi-plugins-fork" }]), "other"],
  ["two entries, one ours", JSON.stringify([OTHER, OURS]), "ours"],
  ["empty array", "[]", "none"],
  ["empty object", "{}", "none"],
  ["object with an empty list", JSON.stringify({ trustedPublishers: [] }), "none"],
  ["null entry in the list", JSON.stringify([null]), "none"],
  ["notice text before the JSON", `npm notice something\n${JSON.stringify([OURS])}`, "ours"],
]
for (const [name, json, want] of shapes) {
  test(`list shape: ${name}`, () => {
    const r = run(say(json), ["--dry-run"])
    expect(r.err).not.toContain("parse error")
    expect(r.out).not.toContain("FAIL")
    if (want === "ours") expect(r.out.match(/^OK /gm)?.length).toBe(2)
    else if (want === "other") expect(r.out.match(/^SKIP .*another publisher/gm)?.length).toBe(2)
    else expect(r.out.match(/^DRY .*npm trust github/gm)?.length).toBe(2)
  })
}

test.each([
  ["truncated JSON", `printf '[{"id":'`],
  ["text without JSON", `echo 'hello'`],
  ["an error object with exit 0", say('{"error":{"code":"E500","summary":"bad"}}')],
])("unreadable listing (%s) prints the parse error and the raw output", (_name, list) => {
  const r = run(list, ["--dry-run"])
  expect(r.code).toBe(1)
  expect(r.out.match(/FAIL /g)?.length).toBe(2)
  expect(r.err).toContain("parse error")
  expect(r.err).toContain("npm stdout:")
})

test("--replace revokes the foreign entry, prints what it was, then creates ours", () => {
  const r = run(say(JSON.stringify([OTHER])), ["--replace", "--only", "@x/a"])
  expect(r.code).toBe(0)
  expect(r.out).toContain("REVOKE  @x/a id=8333c249-849c-4b24-8069-017c6621c1b0 was: ")
  expect(r.out).toContain("harness-plugins")
  expect(r.out).toContain("CREATED @x/a")
  expect(r.calls.split("\n")[0]).toBe("trust revoke @x/a --id=8333c249-849c-4b24-8069-017c6621c1b0")
})

test("--replace --dry-run revokes nothing", () => {
  const r = run(say(JSON.stringify([OTHER])), ["--replace", "--dry-run", "--only", "@x/a"])
  expect(r.out).toContain("DRY     npm trust revoke @x/a")
  expect(r.calls).not.toContain("revoke")
})

test("a failed create after the revoke names the half-switched package", () => {
  const r = run(say(JSON.stringify([OTHER])), ["--replace", "--only", "@x/a"], `[ "$2" = revoke ] || exit 1`)
  expect(r.code).toBe(1)
  expect(r.out).toContain("HALF-SWITCHED @x/a")
})

test("a failed revoke does not try to create", () => {
  const r = run(say(JSON.stringify([OTHER])), ["--replace", "--only", "@x/a"], `exit 1`)
  expect(r.out).toContain("FAIL    @x/a: npm trust revoke failed")
  expect(r.calls).not.toContain("github")
})
