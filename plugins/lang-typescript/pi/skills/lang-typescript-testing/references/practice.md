# TypeScript testing practice

TypeScript-specific gotchas. Behavior selection, test budget and doubles follow `quality-testing`.

## Runner and layout

- Follow the existing layout; otherwise colocate `*.test.ts` with its module.
- Do not add a second runner to an established suite. Bun lacks some Vitest fixture, project and test-selection APIs: check the API against the pinned runtime.
- Split integration tests into Vitest `projects` when their lifecycle differs.

## Doubles

- `vi.mock` is hoisted: factories cannot capture later-initialized variables. Use `vi.hoisted` for shared mock state, or inject the dependency. `vi.doMock` affects later imports only, and `vi.mock` does not intercept `require()`.
- Bun `mock.module` rules are in [pitfalls.md](pitfalls.md).
- Hono handlers: `app.request()` exercises routing and middleware without a server. Do not replace the handler with an MSW response.
- `msw` is ESM-only and needs a supported Node and TypeScript; check the pinned versions. Unexpected requests must fail.

## Async and time

- Await every rejection assertion: `await expect(p).rejects.toThrow()`.
- Pair `vi.useFakeTimers()` with `vi.useRealTimers()` in `afterEach`, and drive time with `vi.advanceTimersByTimeAsync`.
- Concurrent tests need context-local `expect`, especially for snapshots. Never mutate global clocks or MSW handlers concurrently.

## Property tests

- `await fc.assert(fc.asyncProperty(...))` for async code, and reset state for every generated run, not once around it.
- `fc.assert` works in `bun:test` without an adapter; `@fast-check/vitest` adds `test.prop`.
- Replay a failure with `{ seed, path }` and promote it to a named example.
- Seed runs with `fc.configureGlobal({ numRuns: Number(process.env.FC_RUNS ?? 25) })` so the PR run stays small (each test 10 ms or less) and a nightly job raises `FC_RUNS`.

## Fuzzing, mutation and coverage

- `@jazzer.js/core` is a native libFuzzer addon and runs on Node only, also in a Bun project. Bound the PR run: `npx jazzer fuzz/parse.fuzz.js corpus/ --sync -- -max_total_time=60`.
- `@stryker-mutator/core` with `@stryker-mutator/vitest-runner` forces `maxWorkers` 1. Run `--incremental --mutate '<globs>'` on pull requests, report-only and never a gate, with the globs built from the combined impact targets (`ci-github-actions` skill, `references/tests-in-ci.md`, "Impact targets"), passing only files that still exist at HEAD. The full run, uncached (no `--incremental`), is in the release-candidate gate only. `--reporters json` writes the report that `quality-test-audit`'s `scripts/quality-test-compare.ts` reads.
- On Bun, use `@hughescr/stryker-bun-runner` (single maintainer; tests run serially; `mock.module()` of a mutated file has no effect). The fallback is `testRunner: "command"` with `bun test --bail` and `coverageAnalysis: "off"`, so every mutant runs the whole suite.
- `bun test --coverage --coverage-reporter=lcov` reports lines and functions only, no branches, and `coverageThreshold` enforces just those. Vitest's `v8` provider reports branches.
- `vitest run --changed` and `vitest related --run <source>` select by static imports, not computed dynamic imports. Keep the full suite in CI.

## Flaky tests

- Keep `retry: 0`. Diagnose with Vitest `repeats`, `sequence.shuffle` and a recorded `sequence.seed`; with Bun `--randomize --seed <n>`, `--rerun-each <n>`, and `--isolate` or `--parallel` to expose state shared between files.
- Shuffle files and tests separately: `--sequence.shuffle.files` (root config only) and `--sequence.shuffle.tests`. A dependence between two tests in one file passes every file-order shuffle.
- Vitest isolation defaults: `restoreMocks`, `mockReset`, `unstubGlobals`, `unstubEnvs`. They can break concurrent tests. Projects referenced as config files or directories do not inherit root options; see the probe test in [pitfalls.md](pitfalls.md).
- Pass `env` to `Bun.spawn` when a child must see a variable the test set (pitfalls.md).
- Quarantine only with an issue, owner and expiry. No blanket retries or permanent skips.

## Golden-path defaults

- **Environment:** Vitest `environment: "node"` by default. A spec that needs the DOM
  opts in with `// @vitest-environment jsdom` (or `happy-dom`), or the project splits
  into `node` and DOM projects. Read Vitest's duration breakdown: when `environment`
  dominates, too many specs run in a DOM they do not use.
- **Time and readiness:** `vi.useFakeTimers()`, `vi.waitFor`, `expect.poll`. In
  Playwright, web-first assertions (`await expect(locator).toHaveText(...)`), never
  `page.waitForTimeout`.
- **Sharding:** `vitest --shard=k/n` and Playwright `--shard=k/n` with `merge-reports`.
- **Flake hunts:** Playwright `--repeat-each=N` nightly on changed and quarantined
  specs; never a pull-request gate.
- **Expectations:** inline or file snapshots (`toMatchInlineSnapshot`),
  `toMatchAriaSnapshot` for an accessibility tree; never a hand-kept table. Never a
  snapshot or literal of a whole registry; derive it (the `quality-testing` skill's
  `references/bad-tests.md`, "A list of everything").
- **CLI output:** run the command's `--json` mode and assert on `JSON.parse(stdout)`.
- **Properties and network:** fast-check with `@fast-check/vitest` (`test.prop`), msw
  for network-level mocks.

## Challenger patterns

Don't write the slow, wasteful, vacuous and unproven tests C1 to C27 (the
`quality-testing` skill's `references/bad-tests.md`). The TypeScript form of each fix,
with Vitest's `environment: "node"` as the default:

- **C1 resource per test:** build once in Vitest `globalSetup` and `project.provide("dbTemplate", path)`, after declaring `declare module "vitest" { export interface ProvidedContext { dbTemplate: string } }`. Each test calls `inject("dbTemplate")` and copies it with `copyFileSync`. Keep compiled regexes at module scope.
- **C2 real-size limit:** pass `{ maxParts: 8 }` to the factory instead of building 2,000 parts.
- **C3 generator per test:** in CI, `bun run codegen && git diff --exit-code -- src/generated`, and `git status --porcelain -- src/generated` prints nothing.
- **C4 hand-rolled schema checks:** `check-jsonschema` in pre-commit and Sourcemeta `jsonschema validate` in CI, not a test per config file.
- **C5 engines cross-checked:** no test that runs ajv and a second validator over every fixture.
- **C6 wall clock:** `testTimeout` in `vitest.config.ts` as the hang guard; `vi.useFakeTimers()`; no `performance.now()` asserts; speed goes to `@codspeed/vitest-plugin`.
- **C7 build in a test:** build once in a CI step or in `globalSetup`, and provide the output path.
- **C8 parametrize explosion:** one `test.each` row per class; the full table in a nightly Vitest project.
- **C9 kill at every boundary:** one row per boundary class; the full matrix in the nightly project.
- **C10 silent skip:** no `test.skipIf(!existsSync(input))` on a required input; throw in `beforeAll`.
- **C11 vacuous after a flip:** start from `{ ...defaults, spelling: true }`; Stryker `--mutate src/rules.ts` shows the tests fail.
- **C12 copied pin:** `import pkg from "../package.json" with { type: "json" }` and read `pkg.version`, never a literal.
- **C13 static proofs:** no `readFileSync` over `src/` for imports: biome `noRestrictedImports`, dependency-cruiser.
- **C14 empty selection:** never pass `--passWithNoTests`.
- **C15 subject never runs:** build valid inputs with arbitraries instead of `fc.pre`, and `expect` on the subject's result inside each property run.
- **C16 subprocess per test:** import and call `run(argv)`; no `spawn` or `execa` per test.
- **C17 config diverges:** test with the bundle's `define` values and feature flags, or test the built `dist/`, or name the reason.
- **C18 duplicate golden tiers:** one golden suite (`toMatchFileSnapshot` or the CI script).
- **C19 coverage as a test:** `vitest run --coverage` in a report job.
- **C20 profile first:** `node --cpu-prof node_modules/vitest/vitest.mjs run <file>`, then open the `.cpuprofile`.
- **C21 uncaught mutation:** each "Survived" mutant in `npx stryker run --mutate '<file>'` is a coverage gap: add one minimal case.
- **C22 never seen failing:** run the new test before the code exists (`vitest run <file> -t "<name>"`) and paste the assertion failure into the PR.
- **C23 passes without the fix:** the `test-challenger` revert check reverses only the target fix's hunks in a disposable worktree and runs `vitest run <file> -t "<name>"`: it fails on its assertion. Or Stryker `--mutate '<fixed file>'`.
- **C24 stale marker:** `test.fails("<bead>: <name>", ...)` for a known bug with an open bead: it fails once the bug is fixed. No bare `test.skip`. Remove the marker in the fix.
- **C25 optimisation by the clock:** count the work with `const spy = vi.spyOn(engine, "match")` and `expect(spy).toHaveBeenCalledTimes(33)` at a fixed limit.
- **C26 wrong rule passes:** pick inputs the rules split on; flip the comparison once and see the test fail.
- **C27 stale derived artefact:** a pre-commit hook runs `bun run codegen && git diff --exit-code -- <generated paths>`, then requires an empty `git status --porcelain -- <generated paths>`.
