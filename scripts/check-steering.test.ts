import { describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { checkAgentRoles, checkLocalLinks, checkOutputFileRule, checkSkillFrontmatter, checkText, OUTPUT_FILE_RULE, scan, shippedFormulas, shippedMarkdown } from "./check-steering.ts"
import type { PiAgent } from "./pi-agents.ts"

const matches = (text: string) => checkText("x.md", text).map((finding) => finding.match)

describe("checkText", () => {
  test("flags omp URI schemes", () => {
    expect(matches("Load skill://debate and rule://design-no-slop.")).toEqual(["skill://", "rule://"])
    expect(matches("agent://a proc:// xd://generate_image history://x")).toEqual([
      "agent://",
      "proc://",
      "xd://",
      "history://",
    ])
    expect(matches("See https://example.com and git://host/repo.")).toEqual([])
  })

  test("flags backticked omp tool names but not code fences or prose words", () => {
    expect(matches("Run it with `bash`, spawn via `task`, inspect with `eval`.")).toEqual(["`bash`", "`task`", "`eval`"])
    expect(matches("```bash\nls\n```")).toEqual([])
    expect(matches("Find the task and run bash.")).toEqual([])
  })

  test("flags omp tool identifiers, TTSR and omp CLI paths", () => {
    expect(matches("use ast_grep or web_search")).toEqual(["ast_grep", "web_search"])
    expect(matches("a TTSR rule")).toEqual(["TTSR"])
    expect(matches("omp plugin install x; edit ~/.omp/agent")).toEqual(["omp plugin", "~/.omp"])
  })

  test("reports line numbers", () => {
    expect(checkText("x.md", "ok\nskill://a")).toEqual([
      { file: "x.md", line: 2, match: "skill://", reason: expect.stringContaining("skill://") },
    ])
  })
})

describe("checkSkillFrontmatter", () => {
  const reasons = (text: string) => checkSkillFrontmatter("SKILL.md", text).map((finding) => finding.reason)

  test("accepts strict YAML with a name and description", () => {
    expect(reasons('---\nname: a\ndescription: "Use when x: y."\n---\nbody')).toEqual([])
  })

  test("rejects an unquoted colon-space, a missing field and missing frontmatter", () => {
    expect(reasons("---\nname: a\ndescription: Use when x: y.\n---\nbody")[0]).toContain("not valid YAML")
    expect(reasons("---\nname: a\n---\nbody")).toEqual(["frontmatter has no description"])
    expect(reasons("body")).toEqual(["SKILL.md has no frontmatter"])
  })
})

describe("checkLocalLinks", () => {
  const present = new Set(["s/references/a.md"])
  const missing = (text: string) =>
    checkLocalLinks("s/SKILL.md", text, (target) => present.has(target)).map((finding) => [finding.line, finding.match])

  test("flags a relative link whose file is missing, with its line", () => {
    expect(missing("ok\nRead [b](references/b.md).")).toEqual([[2, "references/b.md"]])
  })

  test("accepts an existing file, with or without an anchor, and skips URLs and absolute paths", () => {
    expect(
      missing("[a](references/a.md) [a](references/a.md#x) [w](https://example.com/x.md) [r](/abs.md) [m](mailto:x)"),
    ).toEqual([])
  })

  test("reads an angle-bracketed destination without its brackets", () => {
    expect(missing("[a](<references/a.md>) [b](<references/b.md>)")).toEqual([[1, "references/b.md"]])
  })

  test("checks a link with a title and a reference-style definition", () => {
    expect(
      missing('[a](references/a.md "A") [b](references/b.md "B")\n[c]: references/c.md\n[d]: <references/a.md> "D"'),
    ).toEqual([
      [1, "references/b.md"],
      [2, "references/c.md"],
    ])
  })

  test("ignores external definitions, fenced definitions and an indented code block", () => {
    expect(
      missing("[a]: https://example.com/gone.md\n```md\n[b]: gone.md\n```\n    [c]: gone.md\n[d]: gone.md"),
    ).toEqual([[6, "gone.md"]])
  })

  test("ignores link-shaped text in code spans and fenced blocks", () => {
    expect(missing("`[x](gone.md)` ``[y](gone.md)``\n```md\n[z](gone.md)\n```\n[b](references/b.md)")).toEqual([
      [5, "references/b.md"],
    ])
  })
})

describe("shippedMarkdown", () => {
  test("collects markdown under common/skills/ and common/agents/ only", () => {
    const dir = mkdtempSync(join(tmpdir(), "steering-"))
    try {
      mkdirSync(join(dir, "a", "common", "skills", "s", "references"), { recursive: true })
      mkdirSync(join(dir, "a", "common", "agents"))
      writeFileSync(join(dir, "a", "README.md"), "skill://ignored")
      writeFileSync(join(dir, "a", "common", "skills", "s", "SKILL.md"), "")
      writeFileSync(join(dir, "a", "common", "skills", "s", "references", "r.md"), "")
      writeFileSync(join(dir, "a", "common", "skills", "s", "LICENSE"), "")
      writeFileSync(join(dir, "a", "common", "agents", "x.md"), "")
      expect(shippedMarkdown(dir).map((file) => file.slice(dir.length + 1))).toEqual([
        "a/common/skills/s/SKILL.md",
        "a/common/skills/s/references/r.md",
        "a/common/agents/x.md",
      ])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe("shippedFormulas", () => {
  test("collects the formula files under common/formulas/ only", () => {
    const dir = mkdtempSync(join(tmpdir(), "steering-formulas-"))
    try {
      mkdirSync(join(dir, "a", "common", "formulas"), { recursive: true })
      mkdirSync(join(dir, "b", "common", "skills"), { recursive: true })
      writeFileSync(join(dir, "a", "common", "formulas", "z.formula.toml"), "")
      writeFileSync(join(dir, "a", "common", "formulas", "y.formula.toml"), "")
      writeFileSync(join(dir, "a", "common", "formulas", "notes.md"), "")
      writeFileSync(join(dir, "b", "common", "skills", "x.formula.toml"), "")
      expect(shippedFormulas(dir).map((file) => file.slice(dir.length + 1))).toEqual(["a/common/formulas/y.formula.toml", "a/common/formulas/z.formula.toml"])
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe("scan on a formula", () => {
  /** A plugins tree whose `a` plugin ships one formula with `body`. */
  const withFormula = (body: string, run: (root: string, formula: string) => void) => {
    const root = mkdtempSync(join(tmpdir(), "steering-scan-"))
    try {
      mkdirSync(join(root, "plugins", "a", "common", "formulas"), { recursive: true })
      const formula = join(root, "plugins", "a", "common", "formulas", "x.formula.toml")
      writeFileSync(formula, body)
      run(root, formula)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }
  const reasons = (findings: { file: string; match: string }[]) => findings.map((finding) => [finding.file, finding.match])

  test("the default scan checks the steering text of a shipped formula", () => {
    withFormula('description = "Load skill://debate"\n', (root) => {
      expect(reasons(scan(root, []).findings)).toEqual([["plugins/a/common/formulas/x.formula.toml", "skill://"]])
    })
    withFormula('description = "Plain"\n', (root) => {
      expect(scan(root, []).findings).toEqual([])
    })
  })

  test("a formula named on the command line gets the same text check and no Markdown link check", () => {
    withFormula('description = "Load skill://debate"\n', (root, formula) => {
      expect(reasons(scan(root, [formula]).findings)).toEqual([["plugins/a/common/formulas/x.formula.toml", "skill://"]])
    })
    withFormula('description = "Read [plan](plan.md)"\n', (root, formula) => {
      expect(scan(root, [formula]).findings).toEqual([])
      expect(scan(root, []).findings).toEqual([])
    })
  })
})

describe("scan on a Pi agent", () => {
  const withAgent = (text: string, run: (root: string) => void) => {
    const root = mkdtempSync(join(tmpdir(), "steering-agent-"))
    try {
      mkdirSync(join(root, "plugins", "a", "common", "agents"), { recursive: true })
      writeFileSync(join(root, "plugins", "a", "common", "agents", "r.pi.md"), text)
      run(root)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }

  test("the default scan applies the output-file rule to the agents it finds, and an explicit file list does not", () => {
    withAgent("---\nacceptanceRole: read-only\n---\nReview it.\n", (root) => {
      expect(scan(root, []).findings.map((finding) => finding.file)).toEqual(["plugins/a/common/agents/r.pi.md"])
      expect(scan(root, [join(root, "plugins", "a", "common", "agents", "r.pi.md")]).findings).toEqual([])
    })
    withAgent(`---\nacceptanceRole: read-only\n---\n${OUTPUT_FILE_RULE}\n`, (root) => {
      expect(scan(root, []).findings).toEqual([])
    })
  })
})

describe("checkOutputFileRule", () => {
  const agent = (id: string, acceptanceRole: string | undefined, body: string) => ({ plugin: "p", id, acceptanceRole, body }) as PiAgent

  test("accepts a read-only agent that carries the rule and a writer that does not", () => {
    expect(checkOutputFileRule([agent("r", "read-only", `x\n${OUTPUT_FILE_RULE}\n`), agent("w", undefined, "writes files")])).toEqual([])
  })

  test("flags a read-only agent without the rule, and a writer that carries it", () => {
    const findings = checkOutputFileRule([agent("r", "read-only", "You are read-only."), agent("w", "writer", OUTPUT_FILE_RULE)])
    expect(findings.map((finding) => [finding.file, finding.reason])).toEqual([
      ["plugins/p/common/agents/r.pi.md", expect.stringContaining("must carry")],
      ["plugins/p/common/agents/w.pi.md", expect.stringContaining("must not carry")],
    ])
  })
})

describe("checkAgentRoles", () => {
  const agent = (plugin: string, id: string, acceptanceRole: string | undefined) => ({ plugin, id, acceptanceRole, body: "" }) as PiAgent

  test("accepts a read-only code reviewer and a writing architect, and ignores other agents", () => {
    expect(checkAgentRoles([agent("agent-reviewer", "code-reviewer", "read-only"), agent("architecture", "architect", undefined), agent("p", "x", "read-only")])).toEqual([])
  })

  test("flags a writing code reviewer and a read-only architect", () => {
    const findings = checkAgentRoles([agent("agent-reviewer", "code-reviewer", undefined), agent("architecture", "architect", "read-only")])
    expect(findings.map((finding) => finding.reason)).toEqual(["agent-reviewer/code-reviewer must be read-only", "architecture/architect must be writer"])
  })
})
