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
- Seed runs with `fc.configureGlobal({ numRuns: Number(process.env.FC_RUNS ?? 100) })` so CI can raise the count.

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
- **Expectations:** inline or file snapshots (`toMatchInlineSnapshot`) for listings,
  `toMatchAriaSnapshot` for an accessibility tree; never a hand-kept table.
- **CLI output:** run the command's `--json` mode and assert on `JSON.parse(stdout)`.
- **Properties and network:** fast-check with `@fast-check/vitest` (`test.prop`), msw
  for network-level mocks.
