# design

UI and UX design for pi: the vendored impeccable skill, workflow skills, five design rules as
skills, four design subagents, nine beads formulas with a `design_setup` tool that installs
them, a `design_impeccable_scan` tool that runs impeccable's detector, a Playwright browser,
a `/design-review` prompt and a `/council-product` prompt, and accessibility and wireframing
MCP integrations. See [Install and setup](#install-and-setup).

## Skills

Every skill below is listed and triggers on its description. `design-guide` is a router whose
body maps each situation to a skill file, by a path relative to its own directory.

| Skill | Phase | When |
| --- | --- | --- |
| `impeccable` | ALL | Design steering for any new or redesigned UI: shape, critique, audit, polish, animate (vendored, see [impeccable](#impeccable)) |
| `design-system-audit` | GROUND | Inventory existing tokens, scales and primitives before UI work |
| `design-md` | SPECIFY | Write or update `DESIGN.md` from the audit, then lint it |
| `design-prototype` | SPECIFY | Route a wireframe, mockup, prototype or deck request to the right producer |
| `wireloom` | SPECIFY | A wireframe as a fenced `wireloom` block rendered to SVG (vendored) |
| `motion-design` | BUILD | Durations, easings and reduced-motion branches from the project scale |
| `ui-microcopy` | BUILD | Errors, empty states, CTAs, confirmations and onboarding copy (vendored guidance) |
| `ui-review` | VERIFY | Drive the rendered surface: ARIA snapshot, computed styles, keyboard walk, three widths |
| `accessibility-audit` | CRITIQUE | WCAG 2.2 AA with measured values |

Five design rules are skills the workflow skills and agents load by name:

| Skill | When |
| --- | --- |
| `design-token-discipline` | Styling a component or editing tokens: named tokens only, approval for new scales |
| `design-no-slop` | Critiquing or building a rendered UI: generated-UI tells and missing states |
| `design-component-truth` | Passing component props or writing stories: verify every prop against its docs |
| `design-evidence` | Any claim about a rendered surface: ARIA, computed style or screenshot, plus the width |
| `design-upstream-preflight` | Before routing to an upstream skill or CLI: install and probe only what the route needs |

## impeccable

The plugin ships [impeccable](https://github.com/pbakaus/impeccable)'s skill pack, its
`SKILL.md`, `reference/` and `scripts/`, as the `impeccable` skill. Installing the plugin installs it; `impeccable install` is not needed. `design-guide`
loads it first for any new or redesigned UI, and `ui-ux-specialist` and `ui-implementer` load
it before they start.

- Pin: release `skill-v4.13.16`. `scripts/impeccable-pins.json` approves the tarball's sha256,
  and the vendor script refuses to extract a tarball that does not match it.
  `common/skills/impeccable/NOTICE` records the commit and the approved digest. The skill is upstream's own pi form with its project install path
  made relative to the skill directory.
- Engine: the skill's `scripts/impeccable` launcher runs the impeccable CLI on `PATH`, or an
  engine already in `~/.impeccable`. With neither, it prints the install command and exits
  127. It downloads the engine only with `IMPECCABLE_ALLOW_DOWNLOAD=1`, which an agent sets
  only after you agree, so nothing is fetched unasked.
- Not shipped: upstream's agents (`impeccable-*`) and its hooks. The skill falls
  back to its `reference/degraded/` paths without those agents.
- Licence: Apache-2.0, Copyright 2025 Paul Bakaus. `reference/ios.md` and
  `reference/android.md` derive from ehmo's MIT `platform-design-skills`, so they are
  Apache-2.0 AND MIT, with that licence in `LICENSE-platform-design-skills`. The skill
  directory also has the `LICENSE`, the `NOTICE` that lists every modification, and a
  `REUSE.toml`.

To move to another release, download its tarball and check the digest yourself, then run one
command and commit the result:

```sh
curl -fsSL https://api.github.com/repos/pbakaus/impeccable/tarball/refs/tags/skill-v<version> | shasum -a 256
bun scripts/vendor-impeccable.ts <version> --approve <sha256>
```

It fetches that `skill-v<version>` tag, refuses it unless its sha256 is the approved one, adds
the pin to `scripts/impeccable-pins.json`, rewrites `common/skills/impeccable/`, moves the pin
in the script, `package.json` and this README, and runs `bun run build`. It fails when an
upstream launcher no longer has the line its download guard is anchored to.

Renovate watches the `skill-v*` tags and opens a pull request that moves `IMPECCABLE_VERSION`.
Run `bun scripts/vendor-impeccable.ts` in that pull request (the script approves a version only
against `scripts/impeccable-pins.json`), and read the vendored diff before you merge it.

The vendored text stays as upstream wrote it, apart from the install paths, the listing
description and the launchers' download guard. Changes to the skill's behavior go in an overrides page instead:

- [`impeccable-overrides.md`](https://github.com/sjors-agentic/pi-plugins/blob/main/plugins/design/common/skills/design-guide/references/impeccable-overrides.md)
  in `design-guide`, for example a smaller harden pass and no sign-in prompt.
- `design-guide` and the agents that use `impeccable` load it after the skill.

## Agents

| Agent | Role | Limits |
| --- | --- | --- |
| `ui-ux-specialist` | Leads multi-component UI work through GROUND, GATE INTENT, SPECIFY, BUILD, VERIFY, CRITIQUE, RECONCILE, GATE ACCEPT | may start only `design-critic`, `a11y-auditor`, `scout` and `worker` |
| `ui-implementer` | Builds one UI unit on existing tokens and components, verified at 1440, 768 and 375 px; escalates anything bigger | no web search or fetch, no subagents |
| `design-critic` | Read-only critique for hierarchy, rhythm and generated-UI tells | no edit, shell or subagents |
| `a11y-auditor` | Read-only WCAG 2.2 AA audit with measured values | no edit or subagents; shell only for preflight probes and the axe CLI fallback, by prompt |

All four are pi-subagents agents, from `common/agents/<id>.pi.md`. Their first line is
`VERDICT: PASS|MINOR|MAJOR`. They run in the background (`async: true`) so that they get the
package's Playwright browser. The agents and their tools are listed under
[Agents on pi](#agents-on-pi).

The browser steps need a browser the agent can drive: the package's Playwright MCP server, or
Playwright through the shell. The `ui-review` skill's `references/tools.md` maps each step to both.

## Tools

| Tool | What it does |
| --- | --- |
| `design_setup` | Copies the nine formulas into a beads workspace's `.beads/formulas/`. Identical copies stay; a divergent copy is refused unless `force=true`; a symlinked `.beads` or formulas path is refused. The workspace needs `.beads/` already (`bd init`). |
| `design_impeccable_scan` | Runs `impeccable detect --json`, with the impeccable on `PATH` or a cached engine, over files, directories or a URL (optional `viewport`, `noConfig`, `timeoutSeconds`) and returns the JSON. Exit 0 is clean, 2 is findings, 1 is a target it could not scan. |

`design_impeccable_scan` runs the `impeccable` on `PATH` without a prompt. When impeccable is not
on `PATH`, the tool asks you to approve the npx download. A session that cannot ask, such as a
subagent or `pi -p`, gets a refusal and the command that installs impeccable (`mise use -g
npm:impeccable`). The impeccable `PostToolUse` hook is not shipped: it ran impeccable's launcher
after every UI file write and fetched the engine from the network unasked. Instead the formulas
and `ui-ux-specialist` run the tool once the changed UI is finished.

Detector findings are a coarse corroborating signal: HTML-engine findings can carry
`"line": 0`, so the critique confirms each one on the rendered surface.

## Formulas

Install them with the `design_setup` tool, or copy `formulas/*.formula.toml` into
`<repo>/.beads/formulas/` (or `~/.beads/formulas/`) yourself; `bd formula list` then
shows them. They need bd 1.4 and the `beads` plugin.

Three tiers are poured, one molecule per piece of work:

```sh
bd mol pour design-touch --var surface=<route> --var scope=<paths>    # 8 steps, 1 human gate
bd mol pour design-surface --var surface=<route> --var scope=<paths>  # 15 steps, 3 human gates
bd mol pour design-system --var surface=<route> --var scope=<paths>   # 22 steps, 3 human gates
```

Optional vars: `platform` (default `web`), `want_design_md` (default `false`), and on
`design-system` `themes` and `density`.

Six sub-processes are bonded onto the step whose result called for them:

| Formula | Bond it when | Extra vars |
| --- | --- | --- |
| `mol-design-a11y` | an accessibility audit returned MAJOR | `round` |
| `mol-design-component` | a primitive needs its own isolated build | `component` |
| `mol-design-iterate` | the user wants another round of visual intent | `round` |
| `mol-design-motion` | motion or reduced-motion needs a pass | |
| `mol-design-responsive` | reflow or target size failed | |
| `mol-design-tokens` | the system audit returned ABSENT or PARTIAL | |

```sh
bd mol bond mol-design-iterate <step-id> --var surface=<route> --var node=<step-id> --var round=2
```

Every var of a `mol-` formula is required: `bd mol bond` does not apply var defaults.
The critique and audit steps carry `execution_agent_type` `design-critic` or
`a11y-auditor` with `execution_mode` `subagent`, so the beads plugin's routing gate
admits a spawn of that agent and blocks a spawn of any other.

## MCP servers

The plugin ships the pinned accessibility and wireframe servers in
[`common/.mcp.json`](https://github.com/sjors-agentic/pi-plugins/blob/main/plugins/design/common/.mcp.json). Both start in every session that loads the package,
with no frontend detection.

| Server | Command | Used by |
| --- | --- | --- |
| `accessibility-scanner` | `npx -y accessibility-scanner-mcp@0.3.1` | Automated measurement route of `accessibility-audit` and `a11y-auditor`; needs a local Google Chrome or `CHROME_PATH` |
| `wire-dsl` | `npx -y @wire-dsl/mcp-server@0.1.3` | Vector wireframes for `design-prototype` |

The `ui-review` and `design-component-truth` skills can use a Storybook MCP server, served
while `storybook dev` runs with `@storybook/addon-mcp`. The package does not ship it; add it to
your own `mcp.json`.

## Install and setup

Install the package in each frontend project:

```sh
pi install -l npm:@srobroek/pi-design
```

`-l` writes the project's `.pi/settings.json`. Every session that loads the package
starts its MCP servers, so install it per project.

### Prerequisites

At session start, the package looks for these tools on `PATH` and names each missing tool:

| Tool | Used for | Install |
| --- | --- | --- |
| `impeccable` 4.13.16 or later | `design_impeccable_scan` and the engine of the `impeccable` skill | `mise use -g npm:impeccable` |
| `npx` | the Playwright, `accessibility-scanner` and `wire-dsl` MCP servers | `mise use -g node` |

The `impeccable` skill ships with the package. Remove an earlier project copy in
`.pi/skills/impeccable/` so it does not shadow the package's skill.

The Playwright server drives Google Chrome where it is installed. On a host without it, such
as a Linux ARM server, it drives Playwright's Chromium. Install that Chromium once through the
pinned Playwright MCP, so the browser revision matches the one the server looks for:

```sh
npx -y @playwright/mcp@0.0.86 install-browser chromium chromium-headless-shell
```

### Browser

The extension registers a `playwright` MCP server. It runs Playwright MCP with an in-memory
profile. At session start the extension picks the browser:

- `PLAYWRIGHT_MCP_BROWSER` names it, for example `chromium` or `msedge`.
- With no such setting, it is `chrome` when Google Chrome is installed, else `chromium`.

Then the extension picks the mode:

1. `PLAYWRIGHT_MCP_HEADLESS=1` (or `true`) makes it headless, and `0` (or `false`) makes it
   headed. The extension ignores other values.
2. With no such setting, a Mac gets a headed browser. Linux gets one when `DISPLAY` or
   `WAYLAND_DISPLAY` has a value.
3. Otherwise it is headless, because a headed Chrome cannot start on a host with no display.

A headed `/design-review` opens two windows, one for each reviewer. The extension hides
three tools:

- `browser_run_code_unsafe` runs code in the server's Node process.
- `browser_file_upload` hands local files to the page.
- `browser_drop` drops local files onto the page.

The server runs in a new temporary directory for each session, and that directory is its
only workspace root. Snapshots, screenshots and the other files the tools save go there.
The extension deletes the directory when the session ends, so copy a file you want to keep.
A write outside that root fails with "File access denied", and the server blocks `file:` URLs.

`pi-src/playwright-tools.json` records the 25 tools the pinned release offers. The design
tests check each recorded tool that takes a file, a path or code, and fail on a tool a version
bump adds or changes, so review it by hand.

A `playwright` server in your `mcp.json` replaces this one. Pi gives a server that an
extension registers only to background subagents. So the four design agents set
`async: true`, and `/design-review` and `ui-ux-specialist` start them in the background.
A foreground run of a design agent fails unless your own `mcp.json` has the server.

To add it, put this entry in `~/.pi/agent/mcp.json`, or in a trusted project's
`.pi/mcp.json`, and create the `cwd` directory first. Your own entry follows the
Playwright MCP rule instead: headless on Linux without `DISPLAY`, unless its `env` sets
`PLAYWRIGHT_MCP_HEADLESS`.

```json
{
  "mcpServers": {
    "playwright": {
      "command": "npx",
      "args": ["-y", "@playwright/mcp@0.0.86", "--isolated", "--browser", "chrome", "--viewport-size", "1440x900", "--ignore-roots", "--file-paths", "absolute"],
      "cwd": "~/.cache/pi-design-playwright",
      "toolExposure": { "browser_run_code_unsafe": "hidden", "browser_file_upload": "hidden", "browser_drop": "hidden" }
    }
  }
}
```

### Using your own browser

The design agents always use the isolated browser above. To let your own pi session work
in the Chrome where you sign in, add a second server yourself. The package does not
register it.

1. In Chrome, install the "Playwright Extension" from the Chrome Web Store. Use a Chrome
   profile that you keep for the agent, and sign in there only to the sites it needs.
2. Add the server to `~/.pi/agent/mcp.json`, disabled, and create its `cwd` directory:

   ```json
   {
     "mcpServers": {
       "playwright-mine": {
         "command": "npx",
         "args": ["-y", "@playwright/mcp@0.0.86", "--extension", "--session-name", "pi", "--session-color", "red", "--ignore-roots", "--file-paths", "absolute", "--redact-url-params", "access_token,code,state,id_token"],
         "cwd": "~/.cache/pi-playwright-mine",
         "env": { "npm_config_registry": "https://registry.npmjs.org/" },
         "enabled": false,
         "exposure": "deferred",
         "description": "My Chrome through the Playwright Extension: only the tabs I share at the connect prompt.",
         "toolExposure": { "browser_run_code_unsafe": "hidden", "browser_file_upload": "hidden", "browser_drop": "hidden", "browser_evaluate": "hidden" }
       }
     }
   }
   ```

3. Turn it on only in a trusted project. Put
   `{"mcpServers":{"playwright-mine":{"enabled":true}}}` in that project's `.pi/mcp.json`,
   or use `/mcp` and choose "Enable in this project".

At each connection, Chrome opens an approval page where you pick the tabs to share. The
session reaches only those tabs and the tabs it opens itself. It works only where your
Chrome runs, so it needs a display and `PLAYWRIGHT_MCP_HEADLESS` does not apply.

Rules for this server:

- Never name it `playwright`. That name replaces the isolated browser for every design agent.
- Never add `mcp:playwright-mine` to a design agent. The design agents run in the background,
  and nobody watches what they do in your browser.
- Do not set `PLAYWRIGHT_MCP_EXTENSION_TOKEN`, so that every connection needs your approval.
- Do not add `--caps`.
- For read-only use, also hide the tools that act on the page:
  - `browser_click`, `browser_type` and `browser_fill_form`
  - `browser_press_key` and `browser_select_option`
  - `browser_drag` and `browser_handle_dialog`

  `browser_navigate` can still send data out in a URL.
- A page where you sign in can carry prompt injection, and what the session reads goes
  into its transcript.

### Agents on pi

The four agents keep their contracts and list their pi tools explicitly:

| Agent | Tools |
| --- | --- |
| `ui-ux-specialist` | read, edit, write, bash, `subagent`, `contact_supervisor`, `design_impeccable_scan`, web tools, Playwright |
| `ui-implementer` | read, edit, write, bash, `design_impeccable_scan`, Playwright |
| `design-critic` | read, `design_impeccable_scan`, web tools, Playwright |
| `a11y-auditor` | read, bash for probes and the axe CLI, `design_impeccable_scan`, web tools, Playwright |

Each agent loads the package extension, and pi-web-access when it has web tools, through
`subagentOnlyExtensions`. `ui-ux-specialist` may start only `design-critic`,
`a11y-auditor`, `scout` and `worker`. It asks its intent questions through
`contact_supervisor` and continues with the answers. The agents pin no model. Set one with
`subagents.agentOverrides.<name>.model` in pi's settings.

### Prompts

- `/design-review <url> [paths]` runs the scan once, then `design-critic` and
  `a11y-auditor` in parallel in the background. It merges their findings and keeps the
  two verdicts apart.
- `/council-product <question>` runs the pi-subagents council protocol for a product or
  UI decision, with three passes at most.

The `/council-product` roster has four advisors:

| Advisor | Lens | From |
| --- | --- | --- |
| `council-ux` | The view of the design lead | this package |
| `council-user` | The view of the people who use the product, task by task | this package |
| `council-advocate` | The strongest case for the proposal | `@srobroek/pi-debate` |
| `council-skeptic` | The strongest case against the proposal | `@srobroek/pi-debate` |

All four advisors only read files.

`council-ux` and `council-user` are new in this package.

## Attribution

`design-md`, `impeccable`, `ui-microcopy` and `wireloom` carry vendored upstream material; each
skill directory has its LICENSE and NOTICE. The other upstream skills the workflow
routes to are installed from their authors, never bundled; see
`design-upstream-preflight`.

## Works with

This package works with these pi packages. Install them next to it.

| Package | Required | For | Install |
| --- | --- | --- | --- |
| `pi-subagents` | yes | the design agents, /design-review and /council-product | `pi install git:github.com/nicobailon/pi-subagents` |
| `pi-web-access` | yes | web search and fetch in ui-ux-specialist, design-critic and a11y-auditor | `pi install npm:pi-web-access` |
| `@srobroek/pi-debate` | yes | council-advocate and council-skeptic in /council-product | `pi install npm:@srobroek/pi-debate` |
