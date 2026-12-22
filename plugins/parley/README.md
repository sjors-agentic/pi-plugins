# parley

Ask the user a round of typed questions in a full-screen TUI panel and get
structured answers back. Each question carries a markdown body, your
recommended answer (preselected) and a one-line rationale. The user can accept,
change, annotate or defer every question, then submit the round in one go.
Inspired by [octto](https://github.com/vtemian/octto).

## Install

Install the pi package from npm:

```sh
pi install npm:@srobroek/pi-parley-rounds
```

`pi/extensions/parley.js` (source `pi-src/`, on the round, answer and result code in `shared/`)
registers `parley_ask`, `parley_wait` and `parley_end`. It leaves pi's own question tools alone.
`PARLEY_DISABLE=1` makes every call return `unavailable` (`disabled`).

## Tools

The tools are:

| Tool | Does |
| --- | --- |
| `parley_ask` | Opens a round (or adds questions to the session's open round) and, with `wait: "all"` (default), blocks until the user submits. `wait: "any"` / `"none"` return earlier. `timeout_s` defaults to 1800; 0 waits without limit. When it passes, the round closes in the UI and the call returns `timeout` (with several waiting calls, the one with the latest deadline closes it). Aborting the call cancels the round in the UI. |
| `parley_wait` | Keeps waiting on the session's round after a non-blocking ask. Returns only answers it has not returned before. Optional `ids`, `wait: "any"` and `timeout_s`. |
| `parley_end` | Closes the open round (if any) and shows an optional `message`. |

`parley_ask` with `format: "native"` words a submitted result as structured human text,
one labelled line per answer, instead of JSON.

Each question: `{ id, title, kind, body?, rationale?, recommended?, options?, ... }`.
The `id` is yours (for example a design-tree node such as `auth.storage`);
answers come back keyed by it.

| Kind | `recommended` | Answer `value` |
| --- | --- | --- |
| `pick_one` (`allow_other`, default true) | option id | `{ selected }` or `{ other }` |
| `show_options` (options with `pros`/`cons`, side by side) | option id | `{ selected }` |
| `pick_many` (`min`, `max`, `allow_other`, default true) | option ids | `{ selected[], other? }`. `max` limits `selected`, and `other` can be one more |
| `confirm` (`yes_label`, `no_label`) | `yes` / `no` | `{ choice }` |
| `rank` | option ids, highest first | `{ order[] }` |
| `slider` (`min`, `max`, `step`, `unit`, `labels`, `allow_other`, default false) | number | `{ value }` or `{ other }` |
| `ask_text` / `ask_code` (`language`) | text | `{ text }` |
| `review` (`markdown`, `sections`) / `show_diff` (`diff`, unified) | `approve` / `revise` | `{ decision, feedback? }` |
| `rate` (`min`/`max`, default 1..5) | `{ optionId: n }` | `{ ratings }` |
| `thumbs` | `up` / `down` | `{ choice }` |
| `emoji_react` (`emojis`) | emoji | `{ emoji }` |
| `ask_image` / `ask_file` (`multiple`) | | `{ files: [{ name, mime, size, path }] }` |

Use `slider` for numeric quantities only. A categorical choice ("how wide should
the change be") is a `pick_one`; a labelled slider shows its label for the value
under the knob, with the number in brackets unless every step is labelled.
`ask_code` is for code the user writes (the recommendation starts the editor);
to have a snippet approved, put it in a `confirm` body or use `show_diff`.

Answer statuses: `answered`, `accepted` (equals your recommendation),
`noted` (a note only, no value) and `deferred`. Any answer can carry a `note`.
Questions left alone come back in `pending`.

When any answer carries a note, the result text tells the model that notes are
input to act on: answer a question or concern in a note, or ask a follow-up
round, before going on.

Result statuses: `submitted`, `open`, `partial`, `timeout` (`reason: timeout`, the round closed), `cancelled`
(`reason`: `aborted`, `user_closed`, `dismissed`, `ended`, `plugin_unloaded`),
`unavailable` (`reason`: `no_tui`, `disabled`, ...) and `none`. `unavailable`
returns at once, so a skill can fall back to the `question` tool or a plain
markdown round in chat.

Uploaded images reach the model as image content. Text files are inlined in the
result. Other files are reported by their path on disk. In a file field, `tab`
completes a path from the session directory, and relative paths resolve against it.

## Phase three kinds

Phase three adds structured kinds. Each takes its settings in `config` and
returns a full answer object in `value`. A question's `recommended` uses the
same object shape as `value`. The schema is a runtime config object on purpose, to keep the tool
schema small; this table is the reference.

| Kind | Config | Answer `value` |
| --- | --- | --- |
| `form` | `fields: [{ id, label, type: text \| number \| choice \| toggle, options?: string[], min?, max?, required? }]` | `{ fields: { [id]: value } }` |
| `buckets` | `items: [{ id, label }]`, `categories: [{ id, label }]` | `{ buckets: { [categoryId]: [itemId] } }`, every item exactly once |
| `match` | `items` (left), `targets` (right), same cardinality | `{ pairs: { [leftId]: rightId } }`, bijective |
| `allocate` | `options` (question), `total` (default 100, positive) | `{ allocations: { [id]: number } }`, nonnegative, sums exactly to `total` |
| `matrix` | `options` (question), `criteria: [{ id, label }]`; question `min`/`max`/`step` (defaults 0/5/1) | `{ scores: { [optionId]: { [criterionId]: number } } }`, every cell |
| `range` | Question `min`, `max`, `step`, `unit` (not in config) | `{ min, max }`, ordered, on-step, within bounds |
| `path` | `mode`: `files` \| `dirs` \| `both` (default `both`); question-level `multiple` | `{ paths: string[] }`; a folder has a trailing slash; no upload |
| `date` / `time` / `datetime` | `min`, `max`: strict ISO `YYYY-MM-DD` / `HH:mm` / `YYYY-MM-DDTHH:mm` | `{ value: string }`, no timezone |
| `tags` | `suggestions: string[]`; question `min`/`max` (counts) | `{ tags: string[] }`, trimmed, unique; duplicate entries rejected |
| `colour` | `swatches: string[]` as `#rrggbb` | `{ hex: "#rrggbb" }`; `#rgb` is accepted and expanded; truecolour swatches only when the renderer has rgb, otherwise hex text |

Keys for the phase three kinds:

| Kind | Keys |
| --- | --- |
| `form` | `↑` / `↓` field, `←` / `→` choices, toggle or number, `e` edit the selected field |
| `buckets` | `↑` / `↓` item, `←` / `→` category |
| `match` | `↑` / `↓` left item, `←` / `→` partner (swaps) |
| `allocate` | `↑` / `↓` option, `←` / `→` transfer to the next option (the donor is the next option), `e` enter an amount that redistributes among the other options |
| `matrix` | `↑` / `↓` cell, `←` / `→` score, `e` enter a score for the cell |
| `range` | `↑` / `↓` endpoint, `←` / `→` adjust, `e` edit the endpoint |
| `path` | `e` edit, type to fuzzy-filter, `↑` / `↓` suggestion, `tab` complete |
| `date` / `datetime` | `←` / `→` day, `↑` / `↓` week, `shift+←` / `shift+→` month, `e` edit as ISO |
| `time` | `←` / `→` minute, `↑` / `↓` hour, `e` edit as `HH:mm` |
| `tags` | `↑` / `↓` suggestion, `space` toggle, `e` edit as a comma list |
| `colour` | `←` / `→` swatch, `space` choose, `e` edit hex |

Conditions: a question may set a top-level `show_if`, for example
`show_if: { id: "earlier", equals: { choice: "yes" } }`. `id` must name an
earlier question, and `equals` is compared with that question's canonical full
`value`. A question whose parent is hidden is hidden too, and its answers are
suppressed. The UI activates conditions only for answered or accepted drafts:
a hidden question's answers are excluded from `pending` and are discarded on
the server when their parent changes.
Round membership still determines inline placement: hiding a sibling does not
turn a multi-question panel into a single-question card when pressing `f`.

Example, a form:

```json
{ "questions": [{
  "id": "contact", "title": "Contact", "kind": "form",
  "config": { "fields": [
    { "id": "name", "label": "Name", "type": "text", "required": true },
    { "id": "seats", "label": "Seats", "type": "number", "min": 1, "max": 10 }
  ] },
  "recommended": { "fields": { "name": "Ada", "seats": 1 } },
  "rationale": "Start with one seat for the primary contact."
}] }
```

Example, a conditional follow-up:

```json
{ "questions": [
  { "id": "gate", "title": "Need details?", "kind": "confirm", "recommended": "yes" },
  { "id": "detail", "title": "Details", "kind": "ask_text",
    "show_if": { "id": "gate", "equals": { "choice": "yes" } } }
] }
```

## Panel

In pi's interactive TUI a round shows as a full-width overlay at the bottom of the screen, over
the editor and widgets (`ctx.ui.custom()`). It fits the terminal height and keeps the focused
question and the key hints in view. Every question kind works. A one-question round submits on
`enter`. Path suggestions use a built-in fuzzy matcher, with no `fzf` or other binary.

| Key | Action |
| --- | --- |
| `tab` / `shift+tab`, `j` / `k` | Next / previous question |
| `↑` / `↓` | Move between stacked choices (options, yes/no, ranked or rated rows). On side-by-side cards (`show_options`, `emoji_react`) and cards without rows (slider, text), go to the previous / next question |
| `←` / `→` | Move between side-by-side choices; adjust a slider, or the rating of the row under the cursor |
| `space` / `enter`, `1`–`9` | Choose (toggle for pick_many) |
| `a` | Accept the recommendation |
| `n` | Add a note |
| `d` | Defer (again to undo) |
| `e` | Edit text: answer, "other" (pick_one, pick_many), a slider value (a number, a label, or free text with `allow_other`), review feedback, file paths |
| `shift+↑` / `shift+↓`, `J` / `K` | Move a ranked item |
| `ctrl+enter` / `ctrl+s` | Submit the round (partial rounds are fine) |
| `D` | Dismiss the round (the agent gets `cancelled`) |
| `esc` | Minimise |

In a note or text field, `enter` saves the field and returns to the card. In the field,
`shift+enter` adds a line and `esc` also saves. Both `ctrl+enter` and `ctrl+s` save the field and
submit the round. Toggling options on a pick_many card keeps its "other" answer. In `ask_code`
answers, `enter` adds a line. Text pastes with the terminal's own paste.

- **Long cards.** `pgup` and `pgdn` page a long card. A MacBook keyboard has no page keys, so `[`
  and `]` page too, and so do `fn+↑` and `fn+↓`.
- **Fullscreen mode.** In pi's fullscreen mode, the transcript keys still scroll the transcript
  while the panel is open. When a newer dialog has the focus, the panel hides.
- **Minimised rounds.** `esc` hides the panel and the round stays open. The footer then shows
  `parley: round N waiting · /parley`. `/parley` shows the round again with your edits.
- **No panel.** In print, JSON and RPC mode, `parley_ask` checks the questions and returns
  `unavailable` at once, with the reason `no_tui`. A host UI without `ctx.ui.custom` gets the same
  result. So does a host whose `@earendil-works/pi-tui` lacks a member the panel uses. The
  extension still loads on both. `parley_wait` on an open round also returns `unavailable` there
  instead of waiting.
- **One UI module.** `pi-src/panel.ts` holds every use of `ctx.ui.custom()`. It imports pi-tui at
  run time. The adapter sees only its `PanelSurface` interface. The round logic lives in
  `pi-src/session.ts` and `shared/`.
- **Waiting.** `parley_ask` waits as `wait` and `timeout_s` say, and `parley_wait` keeps waiting on
  an open round. A second `parley_ask` joins the open round. When you interrupt the agent's turn,
  its round closes as `aborted`.
- **Persistence.** parley writes each change to a round into the session as a `parley-round`
  custom entry. The model does not see these entries. On start, resume, `/reload` and `/tree`,
  parley reads back the latest entry of each round on the current branch, so rounds survive
  compaction. It drops closed rounds after 30 minutes and open rounds after 24 hours. It keeps no
  upload bytes.
- **Answers after the call ended.** If pi quits or leaves the session while a call waits, the call
  returns `unavailable` and the round stays open. The next pi on that session shows the round in
  the footer. A call that asks the same questions again takes the round over. If no call does,
  submitting or dismissing the round sends the outcome to the agent as a `parley` custom message.
  That message starts a turn when pi is idle.

## Manual test

`bun test plugins/parley/pi-src` drives the panel with keypresses and no model.
`pi -p "Call parley_ask …"` returns `unavailable` (`no_tui`). In an interactive session, ask the
model: "Call parley_ask with three questions: a pick_one with a recommendation, a slider and a
rank." The panel opens. Change one answer, defer one with a note (`d`, `n`), press `esc`, run
`/parley`, check the edits survived, press `ctrl+s`. The tool result lists each id with its status
and note.
