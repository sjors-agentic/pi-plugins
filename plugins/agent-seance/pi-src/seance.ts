import { join } from "node:path"
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent"
import { getAgentDir } from "@earendil-works/pi-coding-agent"
import { Type } from "typebox"
import { DESCRIPTION, type ReadInput, seanceRead, TOOL_NAME } from "../shared/read.ts"

const parameters = Type.Object(
  {
    session: Type.Optional(Type.String({ description: "session id or id prefix; omit to list sessions" })),
    query: Type.Optional(Type.String({ description: "list: filter by project path or first request" })),
    limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 50, description: "list: default 15" })),
    from: Type.Optional(Type.Integer({ minimum: 0, description: "read: first turn index, default 0" })),
    match: Type.Optional(Type.String({ description: "read: only turns containing this text" })),
    max_chars: Type.Optional(Type.Integer({ minimum: 1000, description: "read: default 24000" })),
  },
  { additionalProperties: false },
)

export default function (pi: ExtensionAPI): void {
  pi.registerTool({
    name: TOOL_NAME,
    label: "Seance read",
    description: DESCRIPTION,
    parameters,
    async execute(_toolCallId, params) {
      const text = seanceRead(join(getAgentDir(), "sessions"), params as ReadInput)
      return { content: [{ type: "text", text }], details: {} }
    },
  })
}
