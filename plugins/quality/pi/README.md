# quality

Code design and review guidance, a short code-quality policy, testing standards and an on-demand
test audit with two helper tools, performance profiling and throwaway logic prototypes.

| Skill | When |
| --- | --- |
| `quality-code-policy` | The short policy: SOLID and invariants over YAGNI, DRY for knowledge that changes together, research first and compare with the library standards before building, middleware for cross-cutting concerns, Powertools on AWS Lambda projects, OpenTelemetry by default, tests kept in step with the code, planning scaled by risk, a type check after multi-file or signature edits, refactors scoped to the change. It requires `quality-code-design` only for new behavior, refactors, hard bugs and reviews |
| `quality-code-design` | Code design, investigation, implementation, refactoring, review, debugging or test-first work in any language. Picks IMPLEMENT, INVESTIGATE or REVIEW and loads only the references the task needs from `references/`, including `middleware.md` (handlers versus middleware, stack order, one error mapper), `telemetry.md` (OpenTelemetry setup and rules) and `feature-flags.md` (typed decisions, safe defaults, storage and removal) |
| `quality-profiling` | Slow or memory-heavy code, endpoints, builds or CLIs: set a target, reproduce with a fixed workload, baseline with variance, pick the profiler, change one thing, re-measure, report before/after. hyperfine, Linux perf and macOS Instruments live in `references/`; language tooling is the `lang-<language>-profiling` skills in the `lang-<language>` plugins |
| `quality-testing` | What to test and how many tests to keep. A workflow and five rules, with references for good and bad tests (`good-tests.md`, `bad-tests.md`), test levels (`what-to-test.md`), the test budget against sprawl (`test-budget.md`), maintenance and deletion with the code (`maintenance.md`), doubles (`doubles.md`), coverage and mutation signals (`signals.md`) reviewing test changes (`review-tests.md`) and standard tools before a custom checker (`standard-tools.md`). Tool choices for coverage, mutation, property tests, fuzzing and flaky order come from the per-language concerns tables; the `lang-<language>-testing` skills and their `references/practice.md` give idioms |
| `quality-test-audit` | Run on demand to audit one test scope. It takes a baseline of repeated random-order runs, coverage and mutation testing. It classifies tests to prune, assets to purge, tests to fix, speed up or simplify, and weak spots to strengthen with new or extended tests, and it recommends suite-level practices such as runner settings and CI lanes. A challenger checks the plan before you approve it, or you take the report only. Each applied batch must keep every mutant that the baseline killed, and each added test must fail first against a forced fault. Tool choices come from the per-language concerns tables, and a missing tool is installed only with your permission. `references/` holds the catalog, the commands per runner and the report template |
| `prototype-logic` | A throwaway single-file HTML demo over a pure reducer or state machine, to test a state model before building it |

Other plugins point at these: `architecture` and the `architect` agent load
`quality-code-design` references, and `toolchain` defers language design guidance
to it.

## Test audit tools

Two read-only tools back the `quality-test-audit` skill. Both refuse report paths outside
the session directory and pi's temporary directory.

| Tool | Does |
| --- | --- |
| `quality_test_summarize` | Read-only. Takes 1 to 50 JUnit XML paths, one per run in run order, and optional `exitCodes`. The agent runs the test command through the shell, one report per run. The tool reports flaky tests, tests that failed in every report, tests retried within a run, the 10 slowest by median time, unreadable or invalid reports and whether the exit codes agree (pytest, Vitest, bun test, gotestsum, cargo-nextest) |
| `quality_test_compare` | Read-only. Compares a baseline and a candidate report: coverage (LCOV, Cobertura XML, Go cover profile) for lost lines and branches, or mutation (mutation-testing-report JSON from Stryker, cargo-mutants `outcomes.json`, Gremlins JSON) for mutants the baseline killed that now survive. Missing branch data is "not measured", not zero. mutmut is not supported: it exports summary counts only |

## Agent

Quality ships no agent. `adversarial-challenger`, which the skills spawn, comes from the
[`agent-reviewer`](https://github.com/sjors-agentic/pi-plugins/blob/main/plugins/agent-reviewer/README.md) plugin (`pi-agent-reviewer`). pi-subagents keeps
the first package's copy of an agent name and skips the rest, so a second copy here would never run.

## Attribution

Parts of this plugin derive from [mattpocock/skills](https://github.com/mattpocock/skills)
1.2.3 under the MIT licence. `skills/prototype-logic` is vendored with its own
LICENSE and NOTICE. Content folded into `quality-code-design` references is listed
in `skills/quality-code-design/NOTICE`, with the licence text in
`skills/quality-code-design/LICENSE-mattpocock-skills`.

## Install

```sh
pi install npm:@srobroek/pi-code-quality
```
