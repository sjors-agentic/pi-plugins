---
name: lang-typescript-testing
description: Use to write or fix TypeScript/JavaScript tests (bun test, vitest, module mocks, snapshots, msw, fake timers, fast-check).
---

# TypeScript Testing

Read [practice.md](references/practice.md) for TypeScript gotchas. Known traps (Bun module mocks leaking across files, `Bun.spawn` env, bare `vitest`, mock restore) are in [references/pitfalls.md](references/pitfalls.md). Follow `quality-testing` for what to test, the budget, maintenance and review.

Use the runner the project already has (`bun test`, `vitest`, `jest`, `node --test`); never add a second. For an unconfigured project: `bun test` on Bun, Vitest otherwise.

## Running

```sh
bun test --bail                       # stop at the first failure
bun test src/orders -t "refund"       # path filter plus test-name regex
bun test --isolate                    # fresh globals and module registry per file
vitest run --bail=1                   # run once; bare `vitest` starts watch mode and never exits
vitest run src/orders -t "refund"
```

Coverage commands are in `lang-typescript-quality`.

## Rules

- Prefer passing a dependency in over mocking a module. When a module mock is the only way, Vitest: `vi.mock` is hoisted above imports. Bun: `mock.module()` before a dynamic `import()` of the subject.
- Bun runs all files in one process and `mock.restore()` keeps `mock.module()` replacements: run `bun test --isolate` or mock in a `--preload` file.
- Restore after each test: `mock.restore()` in Bun, `restoreMocks` plus `mockReset` in the Vitest config.
- MSW covers outbound HTTP only: `server.listen({ onUnhandledRequest: "error" })`, `resetHandlers()` after each test, `close()` after all. Run application handlers through the framework (Hono `app.request()`). Verify MSW interception under Bun before relying on it.
- Snapshot only stable output. Golden or file outputs use `await expect(x).toMatchFileSnapshot(path)` (Vitest, in an `async` test); small values use `toMatchInlineSnapshot()`. Replace a hand-rolled `UPDATE_GOLDEN` / `BLESS` flag with the runner's snapshot update; a test that silently creates a missing golden file is a finding. Update with `bun test --update-snapshots` or `vitest run -u` and read the diff like code.
- Inject a clock where you can; otherwise `setSystemTime` from `bun:test`, or `vi.useFakeTimers()` and `vi.setSystemTime()` in Vitest, restored after the test.
- `fast-check`: on failure it prints the shrunk counterexample and a `seed`; add that input as an ordinary test case. Case count: the PR run uses a small, bounded `numRuns` read from `FC_RUNS` (`fc.assert(prop, { numRuns: Number(process.env.FC_RUNS ?? 25) })`). Keep each test at 10 ms or less; the nightly run sets a larger `FC_RUNS`.

Before writing or judging tests, read the repository's `THREAT_MODEL.md` (fallbacks and baseline: the `quality-code-design` skill's `references/threat-model.md`); write tamper or attacker tests only for attackers it puts in scope. Assert on structured output (`--json`) or snapshots rather than parsed stdout, and use the golden-path defaults in [practice.md](references/practice.md).
