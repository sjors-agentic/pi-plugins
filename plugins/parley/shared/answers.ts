import { isRecord } from "./guards.ts"
import { DEFAULT_EMOJIS, optionLabel, type Question, recommendedValue, sliderBounds, sliderText } from "./questions.ts"
import { structuredSummary, validateStructuredValue } from "./structured.ts"
import { canonical } from "./value-json.ts"

export { canonical } from "./value-json.ts"

export const ANSWER_STATUSES = ["answered", "accepted", "noted", "deferred"] as const
export type AnswerStatus = (typeof ANSWER_STATUSES)[number]

export const MAX_FILE_BYTES = 10 * 1024 * 1024

export interface FileValue {
  readonly name: string
  readonly mime: string
  readonly size: number
  readonly path?: string
  /** The server's private copy (see `uploads.ts`), written when the answer arrives. Storage keeps this, not the bytes. */
  readonly stored?: string
  /** Base64 contents. Kept server-side and sent to the model as file content, never echoed in `output`. */
  readonly data?: string
}

/** What a client submits for one question. */
export interface SubmittedAnswer {
  readonly id: string
  readonly status: AnswerStatus
  readonly value?: unknown
  readonly note?: string
}

export interface Answer {
  readonly id: string
  readonly status: AnswerStatus
  readonly value?: unknown
  readonly note?: string
  readonly accepted_recommendation?: boolean
}

const text = (value: unknown) => (typeof value === "string" && value.trim() !== "" ? value : undefined)

const sameSet = (a: readonly string[], b: readonly string[]) => canonical([...a].sort()) === canonical([...b].sort())

function equalsRecommendation(question: Question, value: unknown): boolean {
  const rec = recommendedValue(question)
  if (rec === undefined || value === undefined) return false
  if (question.kind === "pick_many" && isRecord(value) && isRecord(rec)) {
    return (
      value.other === undefined &&
      Array.isArray(value.selected) &&
      sameSet(value.selected as string[], rec.selected as string[])
    )
  }
  if ((question.kind === "review" || question.kind === "show_diff") && isRecord(value)) {
    return value.decision === (rec as { decision: unknown }).decision && text(value.feedback) === undefined
  }
  return canonical(value) === canonical(rec)
}

type Validated = { value: unknown } | { error: string }

/** The inputs every per-kind check reads: the question, the submitted record and the option ids. */
interface ValueCheck {
  readonly question: Question
  readonly value: Record<string, unknown>
  readonly ids: readonly string[]
}

const refuse = (question: Question, error: string): Validated => ({ error: `${question.id}: ${error}` })

function validatePickOne({ question, value, ids }: ValueCheck): Validated {
  const other = text(value.other)
  if (other !== undefined) {
    if (question.kind === "show_options" || question.allow_other === false) return refuse(question, "free-text answer not allowed")
    return { value: { other } }
  }
  if (typeof value.selected !== "string" || !ids.includes(value.selected)) return refuse(question, "selected must be an option id")
  return { value: { selected: value.selected } }
}

function validatePickMany({ question, value, ids }: ValueCheck): Validated {
  const selected = value.selected ?? []
  if (!Array.isArray(selected) || selected.some((id) => typeof id !== "string" || !ids.includes(id)))
    return refuse(question, "selected must be option ids")
  const unique = [...new Set(selected as string[])]
  const other = text(value.other)
  if (other !== undefined && question.allow_other === false) return refuse(question, "free-text answer not allowed")
  const count = unique.length + (other === undefined ? 0 : 1)
  if (question.min !== undefined && count < question.min) return refuse(question, `pick at least ${question.min}`)
  // `max` caps the listed options; a free-text answer may come on top.
  if (question.max !== undefined && unique.length > question.max) return refuse(question, `pick at most ${question.max}`)
  return { value: other === undefined ? { selected: unique } : { selected: unique, other } }
}

function validateChoice({ question, value }: ValueCheck): Validated {
  const allowed = question.kind === "confirm" ? ["yes", "no"] : ["up", "down"]
  if (typeof value.choice !== "string" || !allowed.includes(value.choice)) return refuse(question, `choice must be ${allowed.join(" or ")}`)
  return { value: { choice: value.choice } }
}

function validateRank({ question, value, ids }: ValueCheck): Validated {
  const order = value.order
  if (!Array.isArray(order) || order.length !== ids.length || !sameSet(order as string[], ids))
    return refuse(question, "order must list every option id exactly once")
  return { value: { order: [...order] } }
}

function validateSlider({ question, value }: ValueCheck): Validated {
  const { min, max, step } = sliderBounds(question)
  const other = text(value.other)
  if (other !== undefined) {
    if (question.allow_other !== true) return refuse(question, "free-text answer not allowed")
    return { value: { other } }
  }
  if (typeof value.value !== "number" || !Number.isFinite(value.value)) return refuse(question, "value must be a number")
  if (value.value < min || value.value > max) return refuse(question, `value must be within ${min}..${max}`)
  const snapped = Number((Math.round((value.value - min) / step) * step + min).toFixed(10))
  return { value: { value: Math.min(max, snapped) } }
}

function validateRate({ question, value, ids }: ValueCheck): Validated {
  const { min, max } = sliderBounds(question)
  if (!isRecord(value.ratings)) return refuse(question, "ratings must map option ids to numbers")
  const ratings: Record<string, number> = {}
  for (const [id, rating] of Object.entries(value.ratings)) {
    if (!ids.includes(id)) return refuse(question, `unknown option ${id}`)
    if (typeof rating !== "number" || rating < min || rating > max) return refuse(question, `rating for ${id} must be within ${min}..${max}`)
    ratings[id] = rating
  }
  return { value: { ratings } }
}

function validateText({ question, value }: ValueCheck): Validated {
  if (typeof value.text !== "string") return refuse(question, "text must be a string")
  return { value: { text: value.text } }
}

function validateDecision({ question, value }: ValueCheck): Validated {
  if (value.decision !== "approve" && value.decision !== "revise") return refuse(question, "decision must be approve or revise")
  const feedback = text(value.feedback)
  return { value: feedback === undefined ? { decision: value.decision } : { decision: value.decision, feedback } }
}

function validateEmoji({ question, value }: ValueCheck): Validated {
  const allowed = question.emojis ?? DEFAULT_EMOJIS
  if (typeof value.emoji !== "string" || !allowed.includes(value.emoji)) return refuse(question, "emoji must be one of the offered")
  return { value: { emoji: value.emoji } }
}

/** One submitted file: its stored form, or the refusal. */
function cleanFile(question: Question, file: unknown): { file: FileValue } | { error: string } {
  if (!isRecord(file) || typeof file.name !== "string" || typeof file.data !== "string") return { error: "each file needs name and base64 data" }
  const size = Buffer.byteLength(file.data, "base64")
  if (size > MAX_FILE_BYTES) return { error: `${file.name} is larger than ${MAX_FILE_BYTES} bytes` }
  const mime = typeof file.mime === "string" ? file.mime : "application/octet-stream"
  if (question.kind === "ask_image" && !mime.startsWith("image/")) return { error: `${file.name} is not an image` }
  return {
    file: {
      name: file.name,
      mime,
      size,
      data: file.data,
      ...(typeof file.path === "string" ? { path: file.path } : {}),
    },
  }
}

function validateFiles({ question, value }: ValueCheck): Validated {
  const files = value.files
  if (!Array.isArray(files) || files.length === 0) return refuse(question, "files must be a non-empty array")
  if (question.multiple !== true && files.length > 1) return refuse(question, "only one file allowed")
  const cleaned: FileValue[] = []
  for (const file of files) {
    const checked = cleanFile(question, file)
    if ("error" in checked) return refuse(question, checked.error)
    cleaned.push(checked.file)
  }
  return { value: { files: cleaned } }
}

function validateStructured({ question, value }: ValueCheck): Validated {
  const checked = validateStructuredValue(question, value)
  return "error" in checked ? refuse(question, checked.error) : checked
}

/** Checks a value against its question; returns the cleaned value or an error. */
export function validateValue(question: Question, value: unknown): { value: unknown } | { error: string } {
  if (!isRecord(value)) return refuse(question, "value must be an object")
  const check: ValueCheck = { question, value, ids: (question.options ?? []).map((option) => option.id) }
  switch (question.kind) {
    case "pick_one":
    case "show_options":
      return validatePickOne(check)
    case "pick_many":
      return validatePickMany(check)
    case "confirm":
    case "thumbs":
      return validateChoice(check)
    case "rank":
      return validateRank(check)
    case "slider":
      return validateSlider(check)
    case "rate":
      return validateRate(check)
    case "ask_text":
    case "ask_code":
      return validateText(check)
    case "review":
    case "show_diff":
      return validateDecision(check)
    case "emoji_react":
      return validateEmoji(check)
    case "ask_image":
    case "ask_file":
      return validateFiles(check)
    case "form":
    case "buckets":
    case "match":
    case "allocate":
    case "matrix":
    case "range":
    case "path":
    case "date":
    case "time":
    case "datetime":
    case "tags":
    case "colour":
      return validateStructured(check)
  }
}

/** Turns a client submission into a stored answer, filling and checking values. */
export function normaliseAnswer(question: Question, submitted: SubmittedAnswer): { answer: Answer } | { error: string } {
  const note = text(submitted.note)
  const withNote = (answer: Answer): { answer: Answer } => ({
    answer: note === undefined ? answer : { ...answer, note },
  })
  switch (submitted.status) {
    case "deferred":
      if (question.allow_defer === false) return { error: `${question.id}: cannot be deferred` }
      return withNote({ id: question.id, status: "deferred" })
    case "noted":
      if (note === undefined) return { error: `${question.id}: a note is required` }
      return withNote({ id: question.id, status: "noted" })
    case "accepted": {
      const rec = recommendedValue(question)
      if (rec === undefined) return { error: `${question.id}: has no recommendation to accept` }
      return withNote({ id: question.id, status: "accepted", value: rec, accepted_recommendation: true })
    }
    case "answered": {
      if (submitted.value === undefined) return { error: `${question.id}: answered without a value` }
      const checked = validateValue(question, submitted.value)
      if ("error" in checked) return checked
      const accepted = equalsRecommendation(question, checked.value)
      return withNote({
        id: question.id,
        status: accepted ? "accepted" : "answered",
        value: checked.value,
        accepted_recommendation: accepted,
      })
    }
    default:
      return { error: `${question.id}: unknown status ${JSON.stringify(submitted.status)}` }
  }
}

/** The answer as returned in tool `output`: file contents are stripped (they travel as file content). */
export function publicAnswer(answer: Answer): Answer {
  if (!isRecord(answer.value) || !Array.isArray(answer.value.files)) return answer
  const files = (answer.value.files as FileValue[]).map(({ data: _data, ...file }) => file)
  return { ...answer, value: { files } }
}

/** One-line human summary of a value, used in the transcript text. */
export function describeValue(question: Question, value: unknown): string {
  if (!isRecord(value)) return ""
  const label = (id: string) => optionLabel(question, id)
  switch (question.kind) {
    case "pick_one":
    case "show_options":
      return value.other !== undefined ? `other: ${String(value.other)}` : label(String(value.selected))
    case "pick_many": {
      const parts = ((value.selected as string[]) ?? []).map(label)
      if (value.other !== undefined) parts.push(`other: ${String(value.other)}`)
      return parts.length === 0 ? "(none)" : parts.join(", ")
    }
    case "confirm":
      return value.choice === "yes" ? (question.yes_label ?? "yes") : (question.no_label ?? "no")
    case "thumbs":
      return value.choice === "up" ? "👍" : "👎"
    case "rank":
      return ((value.order as string[]) ?? []).map(label).join(" > ")
    case "slider":
      if (value.other !== undefined) return `other: ${String(value.other)}`
      return typeof value.value === "number" ? sliderText(question, value.value) : String(value.value)
    case "rate":
      return Object.entries((value.ratings as Record<string, number>) ?? {})
        .map(([id, rating]) => `${label(id)}=${rating}`)
        .join(", ")
    case "ask_text":
    case "ask_code":
      return JSON.stringify(value.text)
    case "review":
    case "show_diff":
      return value.feedback === undefined
        ? String(value.decision)
        : `${String(value.decision)}: ${String(value.feedback)}`
    case "emoji_react":
      return String(value.emoji)
    case "ask_image":
    case "ask_file":
      return ((value.files as FileValue[]) ?? []).map((file) => `${file.name} (${file.mime}, ${file.size} B)`).join(", ")
    case "form":
    case "buckets":
    case "match":
    case "allocate":
    case "matrix":
    case "range":
    case "path":
    case "date":
    case "time":
    case "datetime":
    case "tags":
    case "colour":
      return structuredSummary(question, value)
  }
}

export function describeAnswer(question: Question | undefined, answer: Answer, index: number): string {
  const head = `Q${index + 1} ${answer.id} [${answer.status}]`
  const value = question && answer.value !== undefined ? ` → ${describeValue(question, answer.value)}` : ""
  const note = answer.note === undefined ? "" : ` (note: ${answer.note})`
  return `${head}${value}${note}`
}
