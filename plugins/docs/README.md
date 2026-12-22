# docs

Documentation MCP server for pi. The source is [`common/.mcp.json`](https://github.com/sjors-agentic/pi-plugins/blob/main/plugins/docs/common/.mcp.json);
harness-kit generates the pi MCP declaration (`pi/mcp-servers.ts`) from it.

| Server | What it serves |
| --- | --- |
| `context7` | Current library and framework docs and code examples from [Context7](https://context7.com) (`https://mcp.context7.com/mcp`) |

Context7 works without a key. When `CONTEXT7_API_KEY` is set, pi sends it as a
`CONTEXT7_API_KEY` header.

`common/.mcp.json` also declares `openaiDeveloperDocs` (`https://developers.openai.com/mcp`)
with `"enabled": false`. The generated pi package does not register it.

pi refuses a server name that another extension registered first, and the plugin then
keeps that extension's server.

## Install

```sh
pi install npm:@srobroek/pi-docs
```
