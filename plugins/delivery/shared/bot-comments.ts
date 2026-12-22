/**
 * The bot-comment gate of `delivery_land`: before a pull request is merged or enqueued, every
 * comment a bot posted on it has been read, and every review thread a bot commented in is resolved.
 *
 * Bots (CodSpeed, Codecov, CodeRabbit, Copilot review, Greptile, Codex, Sonar, dependency-review,
 * any GitHub App or bot account) report regressions and findings in places a green check does not
 * show. The gate guards against an honest mistake, an agent that lands without looking; it does not
 * stop a caller who passes tokens unread.
 *
 * - A review thread with a comment by a bot, whoever started it, is resolvable, so it must be resolved.
 *   A resolved one passes; a thread of people only is not this gate's business.
 * - A conversation comment or a review body cannot be resolved, so the caller acknowledges it with a
 *   token `<kind>:<id>:<digest>` that the refusal prints. The digest is the first 12 hex characters
 *   of the SHA-256 of the body as the forge returned it: a bot such as CodSpeed edits one sticky
 *   comment in place, so an id alone would keep acknowledging text nobody read. An edited comment
 *   has a new digest and is refused again. A token for an item that no longer exists is ignored.
 * - A read that fails or is incomplete refuses, as an unreadable approval does.
 *
 * Reads: GitHub REST `issues/<n>/comments` and `pulls/<n>/reviews` (with `--paginate --slurp`) and
 * GraphQL `reviewThreads` (paginated the same way); GitLab `merge_requests/<n>/discussions`, paged
 * by hand, plus `users/<id>` once per distinct note author (the only source of `bot`; a `bot` inside
 * the discussions is ignored), then the discussions again so the judged snapshot postdates the
 * lookups. The judgments are pure functions of the payloads.
 */

import { createHash } from "node:crypto"
import { own, str } from "@srobroek/pi-lib/pr-approval"
import { type Bound, parse } from "./approval.ts"
import type { CliRunner } from "./forge-adapter.ts"

/** What an item is, the first part of its token: a conversation comment, a review body or a GitLab note. */
export type BotItemKind = "comment" | "review" | "note"

/** A bot's comment or review body that cannot be resolved and so is acknowledged by token. */
export type BotItem = {
  kind: BotItemKind
  id: string
  author: string
  url: string
  updatedAt: string
  /** The body as the forge returned it; the token's digest covers exactly this text. */
  body: string
}

/** One comment a bot posted in a review thread or discussion. */
type BotThreadComment = { author: string; url: string }

/** A review thread or discussion with at least one comment by a bot, whoever started it. `url` is the thread's first comment. */
export type BotThread = { url: string; resolved: boolean; botComments: BotThreadComment[] }

export type BotComments = { items: BotItem[]; threads: BotThread[] }

/** How a forge identifies the author of one comment; each field is what that dialect names it. */
export type BotActor = {
  /** GitHub `user.login` or `author.login`, GitLab `author.username`. */
  login?: string | null
  /** GitHub REST `user.type`: `"Bot"` for a GitHub App, `"User"` for a person. */
  type?: string | null
  /** GitHub GraphQL `author.__typename`: `"Bot"` for a GitHub App, `"User"` for a person. */
  typename?: string | null
  /** GitLab `users/<id>` `bot`. */
  bot?: boolean | null
}

/** GitLab names the user of a project or group access token `project_<id>_bot_<hash>` or `group_<id>_bot_<hash>`. */
const GITLAB_TOKEN_BOT_LOGIN = /^(project|group)_\d+_bot_/

/**
 * Whether the author is a bot or app account rather than a person.
 *
 * GitHub REST names an App `<slug>[bot]` with `type: "Bot"` (`coderabbitai[bot]`, `codecov[bot]`,
 * `codspeed-hq[bot]`, `copilot-pull-request-reviewer[bot]`, `greptile-apps[bot]`,
 * `chatgpt-codex-connector[bot]`, `sonarqubecloud[bot]`, `github-actions[bot]`); Copilot's review
 * shows as login `Copilot` with `type: "Bot"`. GraphQL drops the `[bot]` suffix
 * (`login: "coderabbitai"`), so only `__typename: "Bot"` tells it apart there. GitLab's user object
 * says `bot: true`; the discussions' author object does not, but a project or group access token's
 * user is named `project_<id>_bot_<hash>` or `group_<id>_bot_<hash>`.
 */
export function isBotAccount(actor: BotActor): boolean {
  return (
    actor.type === "Bot" ||
    actor.typename === "Bot" ||
    actor.bot === true ||
    (typeof actor.login === "string" && (/\[bot\]$/i.test(actor.login) || GITLAB_TOKEN_BOT_LOGIN.test(actor.login)))
  )
}

/** The first 12 hex characters of the SHA-256 of `body`, as given. */
export function bodyDigest(body: string): string {
  return createHash("sha256").update(body, "utf8").digest("hex").slice(0, 12)
}

/** The acknowledgment token of one item at the version read: `<kind>:<id>:<digest>`. */
export function ackToken(item: Pick<BotItem, "kind" | "id" | "body">): string {
  return `${item.kind}:${item.id}:${bodyDigest(item.body)}`
}

type Reason = { reason: string }

/** One page array per `--slurp` page, flattened; anything else is an incomplete read. */
function slurped(value: unknown, label: string): unknown[] | Reason {
  if (!Array.isArray(value)) return { reason: `${label}: observed ${typeof value}, expected an array of pages` }
  const all: unknown[] = []
  for (const page of value) {
    if (!Array.isArray(page)) return { reason: `${label}: observed a page that is not an array, expected a JSON array per page` }
    all.push(...page)
  }
  return all
}

function itemId(value: unknown): string | null {
  if (typeof value === "number" && Number.isSafeInteger(value)) return String(value)
  if (typeof value === "string" && value !== "") return value
  return null
}

/**
 * The bot-authored items of a `--slurp`ed GitHub REST list: issue comments (`kind: "comment"`) or
 * review bodies (`kind: "review"`, an empty body skipped).
 */
export function githubBotItems(kind: "comment" | "review", pages: unknown, label: string): BotItem[] | Reason {
  const entries = slurped(pages, label)
  if (!Array.isArray(entries)) return entries
  const items: BotItem[] = []
  for (const entry of entries) {
    if (typeof entry !== "object" || entry === null) return { reason: `${label}: observed an entry that is not an object, expected a ${kind}` }
    const user = own(entry, "user")
    const login = str(user, "login")
    if (!isBotAccount({ login, type: str(user, "type") })) continue
    const body = str(entry, "body") ?? ""
    if (kind === "review" && body.trim() === "") continue
    const id = itemId(own(entry, "id"))
    if (id === null) return { reason: `${label}: observed a bot ${kind} by ${login ?? "unknown"} with no id, expected an id` }
    items.push({
      kind,
      id,
      author: login ?? "unknown",
      url: str(entry, "html_url") ?? "",
      updatedAt: str(entry, kind === "comment" ? "updated_at" : "submitted_at") ?? "unknown",
      body,
    })
  }
  return items
}

const THREADS_QUERY =
  "query($owner:String!,$name:String!,$number:Int!,$endCursor:String){repository(owner:$owner,name:$name){pullRequest(number:$number){reviewThreads(first:100,after:$endCursor){pageInfo{hasNextPage endCursor}nodes{isResolved comments(first:100){pageInfo{hasNextPage}nodes{url author{login __typename}}}}}}}}"

/**
 * The review threads with a comment by a bot (any of its comments, not only the first) in a
 * `--slurp`ed GraphQL `reviewThreads` read, resolved or not. A page with GraphQL errors or without
 * the thread list is an incomplete read, and so is an unresolved thread whose comments run past the
 * first 100 (`hasNextPage` is not `false`): a bot comment may sit beyond what was read.
 */
export function githubBotThreads(pages: unknown): BotThread[] | Reason {
  const label = "gh api graphql (review threads)"
  if (!Array.isArray(pages) || pages.length === 0) return { reason: `${label}: observed ${Array.isArray(pages) ? "no pages" : typeof pages}, expected an array of pages` }
  const threads: BotThread[] = []
  for (const page of pages) {
    const errors = own(page, "errors")
    if (Array.isArray(errors) && errors.length > 0) {
      const first = str(errors[0], "message")
      return { reason: `${label}: observed GraphQL errors${first === null ? "" : ` (${first.slice(0, 200)})`}, expected none` }
    }
    const nodes = own(own(own(own(own(page, "data"), "repository"), "pullRequest"), "reviewThreads"), "nodes")
    if (!Array.isArray(nodes)) return { reason: `${label}: observed no pullRequest.reviewThreads.nodes, expected the thread list` }
    for (const node of nodes) {
      const resolved = own(node, "isResolved")
      if (typeof resolved !== "boolean") return { reason: `${label}: observed a thread without isResolved, expected a boolean` }
      const commentList = own(node, "comments")
      const comments = own(commentList, "nodes")
      const firstUrl = Array.isArray(comments) ? str(comments[0], "url") : null
      if (!resolved && !Array.isArray(comments)) {
        return { reason: `${label}: observed unresolved review thread ${firstUrl ?? "(no URL)"} without a comments.nodes array, expected every comment read; read and resolve that thread on GitHub` }
      }
      const list = Array.isArray(comments) ? comments : []
      const botComments: BotThreadComment[] = []
      for (const comment of list) {
        const author = own(comment, "author")
        const login = str(author, "login")
        if (isBotAccount({ login, typename: str(author, "__typename") })) botComments.push({ author: login ?? "unknown", url: str(comment, "url") ?? "" })
      }
      const threadUrl = str(list[0], "url") ?? botComments[0]?.url ?? ""
      if (!resolved && own(own(commentList, "pageInfo"), "hasNextPage") !== false) {
        return {
          reason: `${label}: observed unresolved review thread ${threadUrl === "" ? "(no URL)" : threadUrl} with more than 100 comments or no page info, expected every comment read; read and resolve that thread on GitHub`,
        }
      }
      if (botComments.length === 0) continue
      threads.push({ url: threadUrl, resolved, botComments })
    }
  }
  const finalInfo = own(own(own(own(own(pages.at(-1), "data"), "repository"), "pullRequest"), "reviewThreads"), "pageInfo")
  if (own(finalInfo, "hasNextPage") !== false) {
    return { reason: `${label}: observed a final page of review threads whose pageInfo.hasNextPage is not false, expected every thread read` }
  }
  return threads
}

const GITLAB_LABEL = "glab api (merge request discussions)"

/** Whether a note is a resolvable one: `resolvable` and a boolean `resolved`. */
function gitlabResolvable(note: unknown): boolean {
  return own(note, "resolvable") === true && typeof own(note, "resolved") === "boolean"
}

/** A note that claims `resolvable` but has no boolean `resolved` leaves its thread's state unknown. */
function gitlabUnreadableState(notes: readonly unknown[]): Reason | null {
  const broken = notes.find((note) => own(note, "resolvable") === true && typeof own(note, "resolved") !== "boolean")
  if (broken === undefined) return null
  return { reason: `${GITLAB_LABEL}: observed note ${itemId(own(broken, "id")) ?? "(no id)"} with resolvable true and no boolean resolved, expected a boolean` }
}

/**
 * Whether the note's author is named like a project or group access token's bot user. Nothing else
 * in the discussions classifies an author: a `bot` field there is not trusted, so every other
 * author is classified by the Users API alone.
 */
function gitlabTokenBotAuthor(note: unknown): boolean {
  const username = str(own(note, "author"), "username")
  return typeof username === "string" && GITLAB_TOKEN_BOT_LOGIN.test(username)
}

/** The notes of every discussion, or a reason when one has no notes array. */
function gitlabNotes(discussions: readonly unknown[]): unknown[] | Reason {
  const all: unknown[] = []
  for (const discussion of discussions) {
    const notes = own(discussion, "notes")
    if (!Array.isArray(notes)) return { reason: `${GITLAB_LABEL}: observed a discussion without a notes array, expected one` }
    all.push(...notes)
  }
  return all
}

/**
 * The distinct ids of the note authors (system notes and project or group bot usernames excluded)
 * that `classified` does not hold yet, for the Users API to classify. An author without an id
 * cannot be looked up, so the read is incomplete.
 */
export function gitlabAuthorIdsToLookUp(discussions: readonly unknown[], classified: ReadonlyMap<string, boolean>): string[] | Reason {
  const notes = gitlabNotes(discussions)
  if (!Array.isArray(notes)) return notes
  const ids = new Set<string>()
  for (const note of notes) {
    if (own(note, "system") === true || gitlabTokenBotAuthor(note)) continue
    const id = itemId(own(own(note, "author"), "id"))
    if (id === null) return { reason: `${GITLAB_LABEL}: observed note ${itemId(own(note, "id")) ?? "(no id)"} whose author has no id and no project or group bot username, expected an id to look up` }
    if (!classified.has(id)) ids.add(id)
  }
  return [...ids]
}

/**
 * The bot items and threads of a list of GitLab discussions. `authors` maps a note author's id to the
 * `bot` field the Users API returned for it (see `gitlabAuthorIdsToLookUp`).
 *
 * A discussion whose first note is resolvable (`resolvable` and `resolved` both present) is a thread:
 * a bot's when any of its notes (not a system note) is a bot's, resolved when every resolvable note is.
 * A note with `resolvable: true` and no boolean `resolved` is an incomplete read. Any other
 * discussion's notes are plain comments, and each bot note is an item (`kind: "note"`). System notes
 * (merge, label and assignment events) are never a bot's. `mrUrl` builds the note links.
 */
export function gitlabBotComments(discussions: readonly unknown[], mrUrl: string, authors: ReadonlyMap<string, boolean>): BotComments | Reason {
  const items: BotItem[] = []
  const threads: BotThread[] = []
  const notesRead = gitlabNotes(discussions)
  if (!Array.isArray(notesRead)) return notesRead
  const unreadable = gitlabUnreadableState(notesRead)
  if (unreadable !== null) return unreadable
  const botNote = (note: unknown): { login: string } | null | Reason => {
    if (own(note, "system") === true) return null
    const login = str(own(note, "author"), "username")
    const bot = gitlabTokenBotAuthor(note) || authors.get(itemId(own(own(note, "author"), "id")) ?? "")
    if (bot === undefined) return { reason: `${GITLAB_LABEL}: observed note ${itemId(own(note, "id")) ?? "(no id)"} by ${login ?? "an unknown author"} whose bot status was not looked up, expected it` }
    return bot ? { login: login ?? "unknown" } : null
  }
  for (const discussion of discussions) {
    const notes = own(discussion, "notes") as unknown[]
    const first = notes[0]
    if (gitlabResolvable(first)) {
      const botComments: BotThreadComment[] = []
      for (const note of notes) {
        const bot = botNote(note)
        if (bot !== null && "reason" in bot) return bot
        if (bot !== null) botComments.push({ author: bot.login, url: `${mrUrl}#note_${itemId(own(note, "id")) ?? ""}` })
      }
      if (botComments.length === 0) continue
      const link = `${mrUrl}#note_${itemId(own(first, "id")) ?? ""}`
      const resolved = notes.filter(gitlabResolvable).every((note) => own(note, "resolved") === true)
      threads.push({ url: link, resolved, botComments })
      continue
    }
    for (const note of notes) {
      const bot = botNote(note)
      if (bot === null) continue
      if ("reason" in bot) return bot
      const id = itemId(own(note, "id"))
      if (id === null) return { reason: `${GITLAB_LABEL}: observed a bot note by ${bot.login} with no id, expected an id` }
      items.push({
        kind: "note",
        id,
        author: bot.login,
        url: `${mrUrl}#note_${id}`,
        updatedAt: str(note, "updated_at") ?? "unknown",
        body: str(note, "body") ?? "",
      })
    }
  }
  return { items, threads }
}

const SNIPPET_CHARS = 200

function snippet(body: string): string {
  const flat = body.replace(/\s+/g, " ").trim()
  return JSON.stringify(flat.length > SNIPPET_CHARS ? `${flat.slice(0, SNIPPET_CHARS)}...` : flat)
}

/**
 * Judge what was read against the tokens the caller passed. Unresolved bot threads refuse; so does
 * every item without a token for the version read. The refusal lists what to read and the safe next
 * step; it carries no "no merge was issued" suffix, which the caller adds.
 */
export function judgeBotComments(
  read: BotComments,
  acknowledged: readonly string[],
): { ok: true; evidence: { items: number; threads: number } } | { ok: false; reason: string } {
  const known = new Set(acknowledged.map((token) => token.trim()))
  const open = read.threads.filter((thread) => !thread.resolved)
  const unread = read.items.filter((item) => !known.has(ackToken(item)))
  if (open.length === 0 && unread.length === 0) {
    return { ok: true, evidence: { items: read.items.length, threads: read.threads.length } }
  }
  const parts: string[] = []
  if (open.length > 0) {
    parts.push(
      `${open.length} unresolved review thread(s) with a bot comment, expected every one resolved: ${open.map((thread) => `${thread.url} (bot comment(s): ${thread.botComments.map((comment) => `${comment.url} by ${comment.author}`).join(", ")})`).join("; ")}. Address each finding, then resolve the thread. On GitHub: reply in the thread if needed, resolve it (the resolveReviewThread mutation), and read it back until isResolved is true. On GitLab: resolve the discussion (PUT projects/<project>/merge_requests/<n>/discussions/<discussion id>?resolved=true, or the merge request page) and read it back until resolved is true`,
    )
  }
  if (unread.length > 0) {
    const lines = unread.map(
      (item) => `- ${ackToken(item)} | ${item.author} | ${item.url} | updated ${item.updatedAt} | ${snippet(item.body)}`,
    )
    parts.push(
      `${unread.length} bot comment(s) with no token for the version read in botCommentsReviewed, expected one per item:\n${lines.join("\n")}\nRead each comment in full at its URL. Fix or reply to anything actionable: a CodSpeed or Codecov regression or an AI reviewer's finding is a review finding. Then run delivery_land again with botCommentsReviewed containing those tokens. An edited comment gets a new token. Do not pass a token for a comment you have not read`,
    )
  }
  return {
    ok: false,
    reason: `bot comments: observed ${parts.join("; and ")}. Do not work around this with gh pr merge or another tool; if a finding cannot be resolved, ask the user`,
  }
}

/** What a read of the bot comments needs from the landing. */
export type BotBound = Pick<Bound, "forge" | "cliRepo" | "nameWithOwner" | "forgeHost" | "number" | "env" | "timeoutMs"> & {
  /** The pull request's web URL, which GitLab note links are built on. */
  prUrl: string
}

const GITLAB_PAGE_SIZE = 100
/** More pages than this is not a pull request anyone reviewed; the read refuses as incomplete. */
const GITLAB_MAX_PAGES = 50

/** How many `users/<id>` reads run at once: few enough to spare the forge, many enough to keep the discussions snapshot fresh. */
const GITLAB_LOOKUP_CONCURRENCY = 4
/** How many times the discussions are read again after lookups; more than this and the read refuses as incomplete. */
const GITLAB_MAX_ROUNDS = 3

/** Look up the `bot` field of each id through `users/<id>` and record it in `classified`; a failed or flagless read is incomplete. */
async function lookUpGitlabAuthors(
  run: CliRunner,
  bound: BotBound,
  ids: readonly string[],
  classified: Map<string, boolean>,
  options: { timeoutMs: number; env: BotBound["env"] },
): Promise<{ ok: true } | { ok: false; reason: string }> {
  let failure: { ok: false; reason: string } | null = null
  let next = 0
  const worker = async (): Promise<void> => {
    while (failure === null && next < ids.length) {
      const id = ids[next++] as string
      const argv = ["glab", "api", `users/${encodeURIComponent(id)}`, "--hostname", bound.forgeHost]
      const read = parse(argv, await run(argv, options))
      if (!read.ok) {
        failure ??= read
        return
      }
      const bot = own(read.value, "bot")
      if (typeof bot !== "boolean") {
        failure ??= { ok: false, reason: `${argv.join(" ")}: observed ${bot === undefined ? "no bot field" : "a bot field that is not a boolean"}, expected a boolean` }
        return
      }
      classified.set(id, bot)
    }
  }
  await Promise.all(Array.from({ length: Math.min(GITLAB_LOOKUP_CONCURRENCY, ids.length) }, worker))
  return failure ?? { ok: true }
}

/** Every discussion of the merge request, paged by hand; more pages than `GITLAB_MAX_PAGES` is an incomplete read. */
async function readGitlabDiscussions(
  run: CliRunner,
  bound: BotBound,
  options: { timeoutMs: number; env: BotBound["env"] },
): Promise<{ ok: true; discussions: unknown[] } | { ok: false; reason: string }> {
  const project = encodeURIComponent(bound.nameWithOwner)
  const discussions: unknown[] = []
  for (let page = 1; page <= GITLAB_MAX_PAGES; page++) {
    const argv = [
      "glab",
      "api",
      `projects/${project}/merge_requests/${bound.number}/discussions?per_page=${GITLAB_PAGE_SIZE}&page=${page}`,
      "--hostname",
      bound.forgeHost,
    ]
    const read = parse(argv, await run(argv, options))
    if (!read.ok) return read
    if (!Array.isArray(read.value)) return { ok: false, reason: `${argv.join(" ")}: observed ${typeof read.value}, expected an array of discussions` }
    discussions.push(...read.value)
    if (read.value.length < GITLAB_PAGE_SIZE) return { ok: true, discussions }
  }
  return { ok: false, reason: `glab api (merge request discussions): observed more than ${GITLAB_MAX_PAGES * GITLAB_PAGE_SIZE} discussions, expected a complete read` }
}

/**
 * The bot comments of a GitLab merge request. Author lookups take time, so the discussions that
 * are judged are always a snapshot read after the last lookup: when it names an author not yet in
 * `classified`, that author is looked up and the discussions are read again, up to
 * `GITLAB_MAX_ROUNDS` times.
 */
async function readGitlabBotComments(
  run: CliRunner,
  bound: BotBound,
  classified: Map<string, boolean>,
  options: { timeoutMs: number; env: BotBound["env"] },
): Promise<({ ok: true } & BotComments) | { ok: false; reason: string }> {
  // The initial read plus GITLAB_MAX_ROUNDS lookup-and-reread rounds: the last lookup is always
  // followed by a fresh read, and only that fresh read is judged.
  for (let read_n = 0; read_n <= GITLAB_MAX_ROUNDS; read_n++) {
    const read = await readGitlabDiscussions(run, bound, options)
    if (!read.ok) return read
    const ids = gitlabAuthorIdsToLookUp(read.discussions, classified)
    if (!Array.isArray(ids)) return { ok: false, reason: ids.reason }
    if (ids.length === 0) {
      const parsed = gitlabBotComments(read.discussions, bound.prUrl, classified)
      return "reason" in parsed ? { ok: false, reason: parsed.reason } : { ok: true, ...parsed }
    }
    if (read_n === GITLAB_MAX_ROUNDS) break
    const looked = await lookUpGitlabAuthors(run, bound, ids, classified, options)
    if (!looked.ok) return looked
  }
  return { ok: false, reason: `glab api (merge request discussions): observed new note authors after ${GITLAB_MAX_ROUNDS} lookup rounds, expected a read whose authors were all classified` }
}

/**
 * Read every bot comment, review body and thread with a bot comment of the pull request, with full
 * pagination. `classified` holds GitLab note authors' `bot` by user id and is filled by the lookups;
 * a caller that reads again within one landing passes the same map, because a user id's
 * classification does not change meanwhile.
 */
export async function readBotComments(
  run: CliRunner,
  bound: BotBound,
  classified: Map<string, boolean> = new Map(),
): Promise<({ ok: true } & BotComments) | { ok: false; reason: string }> {
  const options = { timeoutMs: bound.timeoutMs, env: bound.env }
  if (bound.forge === "github") {
    const [owner = "", name = ""] = bound.nameWithOwner.split("/")
    const rest = (path: string) => [
      "gh",
      "api",
      `repos/${bound.nameWithOwner}/${path}?per_page=100`,
      "--hostname",
      bound.forgeHost,
      "--paginate",
      "--slurp",
    ]
    const graphql = [
      "gh",
      "api",
      "graphql",
      "--hostname",
      bound.forgeHost,
      "--paginate",
      "--slurp",
      "-f",
      `query=${THREADS_QUERY}`,
      "-f",
      `owner=${owner}`,
      "-f",
      `name=${name}`,
      "-F",
      `number=${bound.number}`,
    ]
    const argvs = [rest(`issues/${bound.number}/comments`), rest(`pulls/${bound.number}/reviews`), graphql]
    const [comments, reviews, threads] = await Promise.all(argvs.map(async (argv) => parse(argv, await run(argv, options))))
    if (!comments?.ok) return comments ?? { ok: false, reason: "bot comments: observed no read" }
    if (!reviews?.ok) return reviews ?? { ok: false, reason: "bot comments: observed no read" }
    if (!threads?.ok) return threads ?? { ok: false, reason: "bot comments: observed no read" }
    const commentItems = githubBotItems("comment", comments.value, argvs[0]?.join(" ") ?? "issue comments")
    if ("reason" in commentItems) return { ok: false, reason: commentItems.reason }
    const reviewItems = githubBotItems("review", reviews.value, argvs[1]?.join(" ") ?? "reviews")
    if ("reason" in reviewItems) return { ok: false, reason: reviewItems.reason }
    const botThreads = githubBotThreads(threads.value)
    if ("reason" in botThreads) return { ok: false, reason: botThreads.reason }
    return { ok: true, items: [...commentItems, ...reviewItems], threads: botThreads }
  }
  return readGitlabBotComments(run, bound, classified, options)
}

/** Read the bot comments and judge them against the caller's tokens; a failed read refuses. */
export async function checkBotComments(
  run: CliRunner,
  bound: BotBound,
  acknowledged: readonly string[],
  classified: Map<string, boolean> = new Map(),
): Promise<{ ok: true; evidence: { items: number; threads: number } } | { ok: false; reason: string }> {
  const read = await readBotComments(run, bound, classified)
  return read.ok ? judgeBotComments(read, acknowledged) : {
        ok: false,
        reason: `bot comments: could not be read completely, so none can be trusted: ${read.reason}. Restore the forge read (check authentication and network access), then run delivery_land again. Do not merge around this refusal with gh pr merge, glab, the forge API or another tool; if the read keeps failing, ask the user`,
      }
}
