/**
 * Append text to a pi `tool_result`'s content.
 *
 * pi's `tool_result` event carries `content`, an array of `{ type: "text", text }` and
 * other parts. A string `content` is accepted too.
 */

type Result = {
  content?: string | { type: string; text?: string }[]
  [key: string]: unknown
}

/**
 * A copy of `result` with `text` appended to what the model sees. String content gains
 * the text after a newline; array content gains a text part.
 */
export function appendResultText(result: Result, text: string): Result {
  const content = result.content
  if (Array.isArray(content)) return { ...result, content: [...content, { type: "text", text }] }
  const base = typeof content === "string" ? content : ""
  return { ...result, content: base === "" ? text : `${base}${base.endsWith("\n") ? "" : "\n"}${text}` }
}
