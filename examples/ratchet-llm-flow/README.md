# ratchet-llm-flow

A standalone example: an LLM flow with 20 cases and no real model.

- `cases.mjs`: 20 questions in 4 categories.
- `model.mjs`: a deterministic fake model. It answers a question only when `src/prompt.txt` names its category on the `handle:` line. Cost and latency grow with the prompt length.
- `grader.mjs`: scores `pass` and the `schema_valid` gate.
- `flow.mjs`: the harness. One execution per case and rep; it writes `pass`, `cost_usd` and `latency_s` to `$RATCHET_OUT/results.jsonl`.
- `src/prompt.txt`: the file a ratchet run changes.

Run a case by hand:

```sh
RATCHET_CASE=c02 RATCHET_REP=0 RATCHET_OUT=/tmp/out node flow.mjs && cat /tmp/out/results.jsonl
```

No test drives it: the split, the guards and `max_usd` are covered by the unit tests of the ratchet plugin (`engine/split.test.ts`, `engine/policy-ratchet.test.ts`, `controller.test.ts`) and `tests/ratchet-e2e.test.ts`.
