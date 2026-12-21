import { describe, expect, test } from "bun:test"
import { bdInvocations } from "./bd-actor-gate.ts"

const verbs = (command: string) => bdInvocations(command).map((invocation) => invocation.verb)

describe("bdInvocations reads the command position", () => {
  test("mentions and heredoc bodies are not invocations", () => {
    expect(verbs("echo 'bd mol pour formula'")).toEqual([])
    expect(verbs("cat <<'EOF'\nbd close x\nEOF")).toEqual([])
  })

  test("transparent wrappers retain real bd invocations", () => {
    expect(verbs("command bd close x")).toEqual(["close"])
    expect(verbs("env FOO=1 bd close x")).toEqual(["close"])
    expect(verbs("sudo -u build bd close x")).toEqual(["close"])
    expect(verbs("exec bd close x")).toEqual(["close"])
    expect(verbs("exec 'bd' close x")).toEqual(["close"])
    expect(verbs("nohup bd close x")).toEqual(["close"])
    expect(verbs("echo command bd close x")).toEqual([])
  })

  test("keeps the command-local assignments that gate-admission reads for BEADS_DIR", () => {
    const [invocation] = bdInvocations("BEADS_DIR=/tmp/store FOO=1 bd close x")
    expect(invocation?.verb).toBe("close")
    expect(invocation?.prefix).toEqual(["BEADS_DIR=/tmp/store", "FOO=1"])
    expect(bdInvocations("env BEADS_DIR=/tmp/store bd close x")[0]?.prefix).toEqual(["BEADS_DIR=/tmp/store"])
    expect(bdInvocations("BEADS_DIR=/tmp/store; bd close x")[0]?.prefix).toEqual([])
  })

  test("recognizes shell control prefixes around bd", () => {
    for (const command of [
      "! bd update bead-1 --claim",
      "time bd update bead-1 --claim",
      "if bd update bead-1 --claim; then :; fi",
      "while bd update bead-1 --claim; do :; done",
      "until bd update bead-1 --claim; do :; done",
    ]) {
      expect(verbs(command)).toEqual(["update"])
    }
  })
})

describe("bdInvocations reads substitutions and stdin scripts", () => {
  test("a bd write inside an executable substitution is an invocation", () => {
    expect(bdInvocations("id=$(bd create y --json)").map((invocation) => invocation.verb)).toEqual(["create"])
  })

  test("stdin is a script only when the interpreter reads it", () => {
    expect(verbs("bash <<'EOF'\nbd create y\nEOF")).toEqual(["create"])
    expect(verbs("bash -s -- a <<'EOF'\nbd create y\nEOF")).toEqual(["create"])
    expect(verbs("bash -c 'true' <<'EOF'\nbd create y\nEOF")).toEqual([])
    expect(verbs("bash -lc 'true' <<'EOF'\nbd create y\nEOF")).toEqual([])
    expect(verbs("bash script.sh <<'EOF'\nbd create y\nEOF")).toEqual([])
    expect(verbs("bash -o pipefail <<'EOF'\nbd create y\nEOF")).toEqual(["create"])
  })
})
