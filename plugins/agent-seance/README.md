# @srobroek/pi-agent-seance

The `seance` subagent answers a question from a past pi session. It reads the session's JSONL transcript with the read-only `seance_read` tool and answers with cited turns, so the caller never loads the transcript.

- `seance_read({})` lists sessions, newest first. `query` filters by project path or first request.
- `seance_read({ session })` renders the transcript: user requests, assistant prose, one-line tool calls and results, compaction summaries. `from` pages, `match` filters turns, `max_chars` caps the output.
- Common token shapes (GitHub, AWS, `sk-`, Bearer) are redacted in the output.

Sessions are read from `<agentDir>/sessions/`. Needs `pi-subagents`.
