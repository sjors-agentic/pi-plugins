import { describe, expect, test } from "bun:test"
import { createHash } from "node:crypto"
import {
  ackToken,
  type BotBound,
  bodyDigest,
  githubBotItems,
  githubBotThreads,
  gitlabAuthorIdsToLookUp,
  gitlabBotComments,
  isBotAccount,
  judgeBotComments,
  readBotComments,
} from "./bot-comments.ts"
import type { CliResult, CliRunner } from "./forge-adapter.ts"

const completed = (stdout: string, exitCode = 0, stderr = ""): CliResult => ({ ok: true, exitCode, stdout, stderr })

describe("isBotAccount", () => {
  const table: Array<[string, Parameters<typeof isBotAccount>[0], boolean]> = [
    ["REST CodSpeed", { login: "codspeed-hq[bot]", type: "Bot" }, true],
    ["REST Codecov", { login: "codecov[bot]", type: "Bot" }, true],
    ["REST CodeRabbit", { login: "coderabbitai[bot]", type: "Bot" }, true],
    ["REST Copilot review", { login: "copilot-pull-request-reviewer[bot]", type: "Bot" }, true],
    ["REST Copilot login without a suffix", { login: "Copilot", type: "Bot" }, true],
    ["REST Greptile", { login: "greptile-apps[bot]", type: "Bot" }, true],
    ["REST Codex", { login: "chatgpt-codex-connector[bot]", type: "Bot" }, true],
    ["REST Sonar", { login: "sonarqubecloud[bot]", type: "Bot" }, true],
    ["REST github-actions", { login: "github-actions[bot]", type: "Bot" }, true],
    ["a [bot] login with no type", { login: "dependency-review[bot]" }, true],
    ["an upper-case [BOT] suffix", { login: "Some-App[BOT]" }, true],
    ["GraphQL Bot without the suffix", { login: "coderabbitai", typename: "Bot" }, true],
    ["GitLab bot flag", { login: "project_12_bot_ab12", bot: true }, true],
    ["GitLab project access token user", { login: "project_12_bot_9f8e7d6c5b4a" }, true],
    ["GitLab group access token user", { login: "group_34_bot_9f8e7d6c5b4a" }, true],
    ["a GitLab person named like a project", { login: "project_x_bot_y", bot: false }, false],
    ["REST person", { login: "octocat", type: "User" }, false],
    ["GraphQL person", { login: "octocat", typename: "User" }, false],
    ["GitLab person", { login: "dev", bot: false }, false],
    ["an organisation", { login: "acme", type: "Organization" }, false],
    ["a person whose name merely contains bot", { login: "abbot", type: "User" }, false],
    ["no author at all", {}, false],
  ]
  for (const [name, actor, expected] of table) {
    test(`${name}: ${expected}`, () => expect(isBotAccount(actor)).toBe(expected))
  }
})

describe("acknowledgment tokens", () => {
  test("the digest is the first 12 hex characters of the body's SHA-256, taken as returned", () => {
    const body = "Merging this PR will not alter performance\n"
    expect(bodyDigest(body)).toBe(createHash("sha256").update(body, "utf8").digest("hex").slice(0, 12))
    expect(bodyDigest(body)).toMatch(/^[0-9a-f]{12}$/)
    expect(bodyDigest(body.trimEnd())).not.toBe(bodyDigest(body))
  })

  test("a token is kind:id:digest, and an edit changes it", () => {
    const first = ackToken({ kind: "comment", id: "5", body: "no change" })
    expect(first).toBe(`comment:5:${bodyDigest("no change")}`)
    expect(ackToken({ kind: "comment", id: "5", body: "regression" })).not.toBe(first)
    expect(ackToken({ kind: "review", id: "5", body: "no change" })).not.toBe(first)
  })
})

describe("githubBotItems", () => {
  const entry = (id: number, login: string, type: string, body: string | null) => ({
    id,
    user: { login, type },
    body,
    html_url: `https://github.com/o/r/pull/1#c${id}`,
    updated_at: "2026-01-01T00:00:00Z",
    submitted_at: "2026-01-02T00:00:00Z",
  })

  test("keeps only bot-authored entries, across every page", () => {
    const items = githubBotItems(
      "comment",
      [[entry(1, "dev", "User", "hi")], [entry(2, "codecov[bot]", "Bot", "report")]],
      "gh api comments",
    )
    expect(items).toEqual([
      {
        kind: "comment",
        id: "2",
        author: "codecov[bot]",
        url: "https://github.com/o/r/pull/1#c2",
        updatedAt: "2026-01-01T00:00:00Z",
        body: "report",
      },
    ])
  })

  test("a review with an empty or null body is skipped; its time is the submission time", () => {
    const items = githubBotItems(
      "review",
      [[entry(1, "copilot-pull-request-reviewer[bot]", "Bot", ""), entry(2, "x[bot]", "Bot", null), entry(3, "x[bot]", "Bot", "found 2 issues")]],
      "gh api reviews",
    )
    expect(items).toMatchObject([{ kind: "review", id: "3", updatedAt: "2026-01-02T00:00:00Z" }])
  })

  test("a payload that is not pages of entries is an incomplete read", () => {
    expect(githubBotItems("comment", { message: "Not Found" }, "x")).toHaveProperty("reason")
    expect(githubBotItems("comment", [{ message: "Server Error" }], "x")).toHaveProperty("reason")
    expect(githubBotItems("comment", [["not an object"]], "x")).toHaveProperty("reason")
    expect(githubBotItems("comment", [[{ user: { login: "a[bot]", type: "Bot" }, body: "x" }]], "x")).toHaveProperty("reason")
  })
})

describe("githubBotThreads", () => {
  const page = (nodes: unknown[], hasNextPage = false) => ({
    data: { repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage }, nodes } } } },
  })
  const comment = (login: string, typename: string, url = `https://github.com/o/r/pull/1#discussion_${login}`) => ({
    url,
    author: { login, __typename: typename },
  })
  const node = (isResolved: boolean, ...nodes: unknown[]) => ({ isResolved, comments: { pageInfo: { hasNextPage: false }, nodes } })

  test("keeps threads with a bot comment, with their resolution, across pages; human-only threads are dropped", () => {
    expect(
      githubBotThreads([
        page([node(true, comment("coderabbitai", "Bot")), node(false, comment("dev", "User"))]),
        page([node(false, comment("copilot-pull-request-reviewer", "Bot"))]),
      ]),
    ).toEqual([
      {
        url: "https://github.com/o/r/pull/1#discussion_coderabbitai",
        resolved: true,
        botComments: [{ author: "coderabbitai", url: "https://github.com/o/r/pull/1#discussion_coderabbitai" }],
      },
      {
        url: "https://github.com/o/r/pull/1#discussion_copilot-pull-request-reviewer",
        resolved: false,
        botComments: [
          { author: "copilot-pull-request-reviewer", url: "https://github.com/o/r/pull/1#discussion_copilot-pull-request-reviewer" },
        ],
      },
    ])
  })

  test("a bot reply in a thread a person started, and a later bot reply, make the thread a bot thread", () => {
    expect(
      githubBotThreads([
        page([node(false, comment("dev", "User", "https://x/first"), comment("coderabbitai", "Bot", "https://x/reply"), comment("dev", "User", "https://x/third"), comment("codecov", "Bot", "https://x/later"))]),
      ]),
    ).toEqual([
      {
        url: "https://x/first",
        resolved: false,
        botComments: [
          { author: "coderabbitai", url: "https://x/reply" },
          { author: "codecov", url: "https://x/later" },
        ],
      },
    ])
  })

  test("a thread with no author (a deleted account) is not a bot's", () => {
    expect(githubBotThreads([page([node(false, { url: "u", author: null })])])).toEqual([])
  })

  test("an unresolved thread with more comments than were read is an incomplete read naming the thread; a resolved one is not", () => {
    const long = (isResolved: boolean) => ({
      isResolved,
      comments: { pageInfo: { hasNextPage: true }, nodes: [comment("dev", "User", "https://x/long")] },
    })
    const verdict = githubBotThreads([page([long(false)])])
    expect(verdict).toHaveProperty("reason")
    expect((verdict as { reason: string }).reason).toContain("https://x/long")
    expect((verdict as { reason: string }).reason).toContain("on GitHub")
    expect(githubBotThreads([page([long(true)])])).toEqual([])
  })

  test("an unresolved thread without page info is an incomplete read", () => {
    expect(githubBotThreads([page([{ isResolved: false, comments: { nodes: [comment("dev", "User")] } }])])).toHaveProperty("reason")
  })

  test("a final page that says more threads follow, or has no page info, or no pages at all, is an incomplete read", () => {
    expect(githubBotThreads([page([], true)])).toHaveProperty("reason")
    expect(githubBotThreads([page([]), page([], true)])).toHaveProperty("reason")
    expect(githubBotThreads([{ data: { repository: { pullRequest: { reviewThreads: { nodes: [] } } } } }])).toHaveProperty("reason")
    expect(githubBotThreads([])).toHaveProperty("reason")
    expect(githubBotThreads([page([], true), page([])])).toEqual([])
  })

  test("an unresolved thread without a comments.nodes array is an incomplete read; a resolved one is not", () => {
    expect(githubBotThreads([page([{ isResolved: false, comments: { pageInfo: { hasNextPage: false } } }])])).toHaveProperty("reason")
    expect(githubBotThreads([page([{ isResolved: false, comments: { pageInfo: { hasNextPage: false }, nodes: "x" } }])])).toHaveProperty("reason")
    expect(githubBotThreads([page([{ isResolved: false }])])).toHaveProperty("reason")
    expect(githubBotThreads([page([{ isResolved: true }])])).toEqual([])
  })

  test("GraphQL errors, a missing thread list and a thread without isResolved are incomplete reads", () => {
    expect(githubBotThreads([{ errors: [{ message: "boom" }] }])).toHaveProperty("reason")
    expect(githubBotThreads([{ data: { repository: { pullRequest: null } } }])).toHaveProperty("reason")
    expect(githubBotThreads([page([{ comments: { nodes: [] } }])])).toHaveProperty("reason")
    expect(githubBotThreads({ data: {} })).toHaveProperty("reason")
  })
})

describe("gitlabBotComments", () => {
  const nobody = new Map<string, boolean>()
  /** `note` authors: user 7 is a bot and user 8 a person. */
  const people = new Map([["7", true], ["8", false]])
  const url = "https://gitlab.com/g/p/-/merge_requests/3"
  const note = (id: number, bot: boolean, extra: Record<string, unknown> = {}) => ({
    id,
    body: `note ${id}`,
    author: { id: bot ? 7 : 8, username: bot ? "review-bot" : "dev", bot },
    system: false,
    updated_at: "2026-01-01T00:00:00Z",
    ...extra,
  })

  test("bot notes of plain discussions are items; system notes and people are not", () => {
    const read = gitlabBotComments([{ notes: [note(1, true)] }, { notes: [note(2, false)] }, { notes: [note(3, true, { system: true })] }], url, people)
    expect(read).toEqual({
      items: [{ kind: "note", id: "1", author: "review-bot", url: `${url}#note_1`, updatedAt: "2026-01-01T00:00:00Z", body: "note 1" }],
      threads: [],
    })
  })

  test("a resolvable discussion with a bot note, whoever started it, is a thread, resolved only when every resolvable note is", () => {
    const resolvable = (id: number, bot: boolean, resolved: boolean) => note(id, bot, { resolvable: true, resolved })
    const read = gitlabBotComments(
      [
        { notes: [resolvable(1, true, true), resolvable(2, false, true)] },
        { notes: [resolvable(3, true, true), resolvable(4, false, false)] },
        { notes: [resolvable(5, false, false), resolvable(6, true, false)] },
      ],
      url,
      people,
    )
    expect(read).toEqual({
      items: [],
      threads: [
        { url: `${url}#note_1`, resolved: true, botComments: [{ author: "review-bot", url: `${url}#note_1` }] },
        { url: `${url}#note_3`, resolved: false, botComments: [{ author: "review-bot", url: `${url}#note_3` }] },
        { url: `${url}#note_5`, resolved: false, botComments: [{ author: "review-bot", url: `${url}#note_6` }] },
      ],
    })
  })

  test("a note that claims resolvable without a boolean resolved is an incomplete read, not a plain comment", () => {
    expect(gitlabBotComments([{ notes: [note(1, true, { resolvable: true })] }], url, people)).toHaveProperty("reason")
    expect(gitlabBotComments([{ notes: [note(1, true, { resolvable: true, resolved: "false" })] }], url, people)).toHaveProperty("reason")
    expect(gitlabBotComments([{ notes: [note(1, false, { resolvable: true, resolved: true }), note(2, false, { resolvable: true })] }], url, people)).toHaveProperty("reason")
  })

  describe("authors the discussions do not identify (the Discussions API carries no bot flag)", () => {
    const basic = (id: number, authorId: number | null, username: string, extra: Record<string, unknown> = {}) => ({
      id,
      body: `note ${id}`,
      author: { id: authorId, username, name: username },
      system: false,
      updated_at: "2026-01-01T00:00:00Z",
      ...extra,
    })

    test("only the distinct authors of non-system notes are looked up, once each", () => {
      const ids = gitlabAuthorIdsToLookUp([
        { notes: [basic(1, 7, "a"), basic(2, 7, "a"), basic(3, 8, "b")] },
        { notes: [basic(4, 9, "sys", { system: true }), basic(5, 10, "project_12_bot_ab12"), note(6, false)] },
      ], nobody)
      expect(ids).toEqual(["7", "8"])
    })

    test("authors already classified are not looked up again", () => {
      expect(gitlabAuthorIdsToLookUp([{ notes: [basic(1, 7, "a"), basic(2, 8, "b")] }], new Map([["7", false]]))).toEqual(["8"])
    })

    test("an inline author.bot classifies nothing: it is looked up like any other author", () => {
      expect(gitlabAuthorIdsToLookUp([{ notes: [note(1, true), note(2, false)] }], nobody)).toEqual(["7", "8"])
      expect(gitlabBotComments([{ notes: [{ ...note(1, false), author: { id: 7, username: "x", bot: false } }] }], url, people)).toMatchObject({ items: [{ id: "1" }] })
    })

    test("an author with no id and no bot flag is an incomplete read", () => {
      expect(gitlabAuthorIdsToLookUp([{ notes: [basic(1, null, "a")] }], nobody)).toHaveProperty("reason")
    })

    test("a standalone note is a bot's when the Users API says so, a person's when it does not", () => {
      const read = gitlabBotComments([{ notes: [basic(1, 7, "review")] }, { notes: [basic(2, 8, "dev")] }], url, new Map([["7", true], ["8", false]]))
      expect(read).toMatchObject({ items: [{ kind: "note", id: "1", author: "review" }], threads: [] })
    })

    test("a bot reply in a discussion a person started makes it an unresolved bot thread", () => {
      const resolvable = (id: number, authorId: number, username: string) => basic(id, authorId, username, { resolvable: true, resolved: false })
      const read = gitlabBotComments(
        [{ notes: [resolvable(1, 8, "dev"), resolvable(2, 7, "review")] }],
        url,
        new Map([["7", true], ["8", false]]),
      )
      expect(read).toEqual({
        items: [],
        threads: [{ url: `${url}#note_1`, resolved: false, botComments: [{ author: "review", url: `${url}#note_2` }] }],
      })
    })

    test("a project or group bot username is a bot without a lookup", () => {
      const read = gitlabBotComments([{ notes: [basic(1, 7, "project_12_bot_ab12")] }, { notes: [basic(2, 8, "group_34_bot_cd34")] }], url, nobody)
      expect(read).toMatchObject({ items: [{ id: "1" }, { id: "2" }] })
    })

    test("an author whose lookup is missing is an incomplete read", () => {
      expect(gitlabBotComments([{ notes: [basic(1, 7, "review")] }], url, nobody)).toHaveProperty("reason")
    })
  })

  test("a discussion without notes is an incomplete read", () => {
    expect(gitlabBotComments([{}], url, nobody)).toHaveProperty("reason")
  })
})

describe("judgeBotComments", () => {
  const item = (id: string, body: string) => ({ kind: "comment" as const, id, author: "codecov[bot]", url: `https://x/${id}`, updatedAt: "t", body })

  test("nothing from bots passes; resolved threads pass", () => {
    expect(judgeBotComments({ items: [], threads: [{ url: "u", resolved: true, botComments: [{ author: "a", url: "u" }] }] }, [])).toMatchObject({ ok: true })
  })

  test("an item passes only with the token of its current body, and surrounding whitespace in the token is ignored", () => {
    const one = item("1", "report")
    expect(judgeBotComments({ items: [one], threads: [] }, [` ${ackToken(one)} `])).toMatchObject({ ok: true })
    expect(judgeBotComments({ items: [one], threads: [] }, [ackToken(item("1", "older"))])).toMatchObject({ ok: false })
    expect(judgeBotComments({ items: [one], threads: [] }, [ackToken({ ...one, id: "2" })])).toMatchObject({ ok: false })
  })

  test("the refusal names the safe next step and forbids working around it", () => {
    const one = item("1", "a ".repeat(300))
    const verdict = judgeBotComments({ items: [one], threads: [{ url: "https://x/t", resolved: false, botComments: [{ author: "b", url: "https://x/t#reply" }] }] }, [])
    if (verdict.ok) throw new Error("expected a refusal")
    expect(verdict.reason).toContain(ackToken(one))
    expect(verdict.reason).toContain("https://x/t")
    expect(verdict.reason).toContain("https://x/t#reply")
    expect(verdict.reason).toContain("botCommentsReviewed")
    expect(verdict.reason).toContain("gh pr merge")
    expect(verdict.reason).toContain("ask the user")
    expect(verdict.reason).toContain("resolveReviewThread")
    expect(verdict.reason).toContain("isResolved")
    expect(verdict.reason).toContain("discussions/<discussion id>?resolved=true")
    expect(verdict.reason).toContain("a a a")
    expect(verdict.reason).not.toContain("a ".repeat(150))
    expect(verdict.reason.length).toBeLessThan(1500)
  })
})

describe("readBotComments", () => {
  const bound: BotBound = {
    forge: "gitlab",
    cliRepo: "gitlab.com/g/p",
    nameWithOwner: "g/p",
    forgeHost: "gitlab.com",
    number: "3",
    env: {},
    timeoutMs: 1000,
    prUrl: "https://gitlab.com/g/p/-/merge_requests/3",
  }
  const plain = (id: number) => ({ notes: [{ id, body: "x", author: { id: 8, username: "dev", bot: false }, system: true }] })

  test("GitLab pages through 100-discussion pages until a short one", async () => {
    const asked: string[] = []
    const run: CliRunner = async (argv) => {
      asked.push(argv[2] ?? "")
      const page = Number(/&page=(\d+)/.exec(argv[2] ?? "")?.[1])
      const size = page < 3 ? 100 : 1
      return completed(JSON.stringify(Array.from({ length: size }, (_, index) => plain(page * 1000 + index))))
    }
    const read = await readBotComments(run, bound)
    expect(read).toMatchObject({ ok: true, items: [], threads: [] })
    expect(asked).toEqual([1, 2, 3].map((page) => `projects/g%2Fp/merge_requests/3/discussions?per_page=100&page=${page}`))
  })

  test("GitLab refuses an endless listing as incomplete", async () => {
    const run: CliRunner = async () => completed(JSON.stringify(Array.from({ length: 100 }, (_, index) => plain(index))))
    const read = await readBotComments(run, bound)
    expect(read).toMatchObject({ ok: false })
  })

  describe("GitLab users lookup", () => {
    const basic = (id: number, authorId: number, username: string) => ({
      notes: [{ id, body: `note ${id}`, author: { id: authorId, username }, system: false, updated_at: "t" }],
    })
    const runner = (discussions: unknown[], users: Record<string, CliResult>) => {
      const asked: string[] = []
      const run: CliRunner = async (argv) => {
        asked.push(argv.slice(0, 3).join(" "))
        if (argv[2]?.startsWith("users/")) return users[argv[2].slice(6)] ?? completed("", 1, "HTTP 404")
        return completed(JSON.stringify(discussions))
      }
      return { run, asked }
    }

    test("each distinct author is looked up once through glab, and the bot field classifies the note", async () => {
      const { run, asked } = runner([basic(1, 7, "review"), basic(2, 7, "review"), basic(3, 8, "dev")], {
        "7": completed(JSON.stringify({ id: 7, bot: true })),
        "8": completed(JSON.stringify({ id: 8, bot: false })),
      })
      const read = await readBotComments(run, bound)
      expect(read).toMatchObject({ ok: true, items: [{ id: "1" }, { id: "2" }], threads: [] })
      expect(asked.filter((line) => line.includes("users/"))).toEqual(["glab api users/7", "glab api users/8"])
    })

    test("no more than four lookups run at once", async () => {
      let running = 0
      let peak = 0
      const run: CliRunner = async (argv) => {
        if (!argv[2]?.startsWith("users/")) return completed(JSON.stringify(Array.from({ length: 10 }, (_, index) => basic(index + 1, index + 100, `user${index}`))))
        running++
        peak = Math.max(peak, running)
        await new Promise((resolve) => setTimeout(resolve, 5))
        running--
        return completed(JSON.stringify({ bot: false }))
      }
      expect(await readBotComments(run, bound)).toMatchObject({ ok: true })
      expect(peak).toBe(4)
    })

    test("the judged discussions are read after the lookups, so a note edited meanwhile shows at its new body", async () => {
      const reads = [[basic(1, 7, "review")], [{ notes: [{ ...basic(1, 7, "review").notes[0], body: "edited" }] }]]
      let read = 0
      const run: CliRunner = async (argv) => {
        if (argv[2]?.startsWith("users/")) return completed(JSON.stringify({ bot: true }))
        return completed(JSON.stringify(reads[Math.min(read++, reads.length - 1)]))
      }
      expect(await readBotComments(run, bound)).toMatchObject({ ok: true, items: [{ id: "1", body: "edited" }] })
    })

    test("an author the fresh snapshot adds is looked up and the discussions read again, the initial read plus three lookup-and-reread rounds", async () => {
      let reads = 0
      const run: CliRunner = async (argv) => {
        if (argv[2]?.startsWith("users/")) return completed(JSON.stringify({ bot: false }))
        reads++
        return completed(JSON.stringify(Array.from({ length: reads }, (_, index) => basic(index + 1, index + 100, `user${index}`))))
      }
      const read = await readBotComments(run, bound)
      expect(read).toMatchObject({ ok: false })
      expect(reads).toBe(4)
      let settled = 0
      const settles: CliRunner = async (argv) => {
        if (argv[2]?.startsWith("users/")) return completed(JSON.stringify({ bot: false }))
        settled++
        return completed(JSON.stringify(Array.from({ length: Math.min(settled, 3) }, (_, index) => basic(index + 1, index + 100, `user${index}`))))
      }
      // A, then A+B, then A+B+C: C is looked up in the third round and the fourth read settles.
      expect(await readBotComments(settles, bound)).toMatchObject({ ok: true })
      expect(settled).toBe(4)
    })

    test("a GitHub-style [bot] suffix does not skip the Users API on GitLab", async () => {
      const { run, asked } = runner([basic(1, 7, "review[bot]")], { "7": completed(JSON.stringify({ id: 7, bot: false })) })
      expect(await readBotComments(run, bound)).toMatchObject({ ok: true, items: [] })
      expect(asked.filter((line) => line.includes("users/7"))).toHaveLength(1)
    })

    test("a classification cache passed in is reused and filled", async () => {
      const { run, asked } = runner([basic(1, 7, "review")], { "7": completed(JSON.stringify({ id: 7, bot: true })) })
      const classified = new Map<string, boolean>()
      await readBotComments(run, bound, classified)
      expect(classified).toEqual(new Map([["7", true]]))
      asked.length = 0
      expect(await readBotComments(run, bound, classified)).toMatchObject({ ok: true, items: [{ id: "1" }] })
      expect(asked.filter((line) => line.includes("users/"))).toEqual([])
    })

    test("a failed lookup, or one without a boolean bot, refuses as incomplete", async () => {
      for (const answer of [completed("", 1, "HTTP 403"), completed(JSON.stringify({ id: 7 })), completed(JSON.stringify({ id: 7, bot: "true" })), completed("not json")]) {
        const { run } = runner([basic(1, 7, "review")], { "7": answer })
        expect(await readBotComments(run, bound)).toMatchObject({ ok: false })
      }
    })
  })

  test("GitHub issues three read-only requests bound to the host and the pull request", async () => {
    const seen: string[][] = []
    const run: CliRunner = async (argv) => {
      seen.push([...argv])
      return completed(argv[2] === "graphql" ? JSON.stringify([{ data: { repository: { pullRequest: { reviewThreads: { pageInfo: { hasNextPage: false }, nodes: [] } } } } }]) : "[[]]")
    }
    const read = await readBotComments(run, { ...bound, forge: "github", cliRepo: "github.com/o/r", nameWithOwner: "o/r", forgeHost: "github.com", number: "9" })
    expect(read).toMatchObject({ ok: true, items: [], threads: [] })
    expect(seen.map((argv) => argv[2])).toEqual(["repos/o/r/issues/9/comments?per_page=100", "repos/o/r/pulls/9/reviews?per_page=100", "graphql"])
    for (const argv of seen) {
      expect(argv).toContain("--paginate")
      expect(argv).toContain("--slurp")
      expect(argv).toContain("--hostname")
      expect(argv).not.toContain("-X")
    }
    expect(seen[2]).toContain("number=9")
    expect(seen[2]?.some((part) => part.startsWith("query=mutation"))).toBe(false)
  })
})
