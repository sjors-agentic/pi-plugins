# TypeScript testing pitfalls

## Bun.spawn without env passes the startup environment

**Symptom:** a child ignores a variable the test or preload set on `process.env`: `printf %s "$GIT_CONFIG_GLOBAL"` prints an empty string in the child, and git in a scratch repo still signs commits or runs host hooks.
**Cause:** `Bun.spawn` and `Bun.spawnSync` without `env` give the child the environment from process start, not the current `process.env` (checked on Bun 1.4.4).
**Fix:** pass `env: process.env` or an explicit env, or set test-wide values in a committed `.env.test`, which `bun test` loads before any code runs.

## Bun mock.module leaks into other test files

**Symptom:** a test passes alone but fails in the full `bun test` run with `Received: "mocked"` for a module it never mocked.
**Cause:** `bun test` runs all files in one process, and `mock.restore()` leaves `mock.module()` replacements in place (checked on Bun 1.4.5).
**Fix:** run with `bun test --isolate` (`--parallel` implies it), or put shared mocks in a `--preload` file. Better, pass the dependency in instead of mocking the module.

## Bun mock.module after a static import

**Symptom:** the real module's side effects run even though the test calls `mock.module("./mailer.ts", ...)`.
**Cause:** Bun evaluates the real module at the import, before the later `mock.module()` call.
**Fix:** mock in a preload, or `await import()` the subject after mocking.

## Bare vitest never exits

**Symptom:** a check hangs after the tests finish with `vitest` waiting for file changes.
**Cause:** `vitest` without `run` starts watch mode.
**Fix:** use `vitest run` in scripts and checks; `vitest --changed` only for the local loop.

## Vitest restoreMocks leaves vi.fn implementations

**Symptom:** a `vi.fn().mockReturnValue(...)` set in one test still answers in the next, though `restoreMocks: true` is configured.
**Cause:** `vi.restoreAllMocks()` restores only `vi.spyOn` spies; it does not reset `vi.fn()` implementations or automocks.
**Fix:** enable `mockReset` beside `restoreMocks`. Projects referenced as config files or directories do not inherit root options: add a probe test per project that sets a stub in one test and asserts it is gone in the next.
