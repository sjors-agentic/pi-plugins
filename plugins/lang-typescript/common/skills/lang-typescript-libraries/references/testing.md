# Testing tools

Choose tests and doubles that exercise the production boundary; commands stay in the quality and testing skills.
See [TypeScript testing practice](../../lang-typescript-testing/references/practice.md) for runner idioms and use-case choices, [quality.md](quality.md) for lint, types, audit, API breaks and docs; follow `quality-testing` for the rules.
Follow the install policy in `toolchain-languages` `concerns.md`: detect with the first command, recommend the install command, and ask before you add a dependency. Install commands use `npm i -D`; use the project's package manager equivalent (`bun add -d`, `pnpm add -D`).

Checked 2026-11-16.

## Concerns

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `test-runner` | `vitest`, run once with `vitest run` and `--reporter=junit` for CI | `node_modules/.bin/vitest --version` · `npm i -D vitest` | every-pr |
| `assertions` | Built-in: the runner's `expect` (Vitest `expect`, `bun:test` `expect`) | Built-in | every-pr |
| `watch` | Built-in: `vitest watch` (the default in a TTY) and `vitest --changed [since]` for test selection | Built-in | on-demand |
| `property` | `fast-check`; seed with `fc.configureGlobal({ numRuns: Number(process.env.FC_RUNS ?? 100) })` | `npm ls fast-check --depth=0` · `npm i -D fast-check` | every-pr |
| `fuzz` | `@jazzer.js/core` on Node LTS, run as `npx jazzer fuzz/parse.fuzz.js corpus/ --sync -- -max_total_time=60` | `npm ls @jazzer.js/core --depth=0` · `npm i -D @jazzer.js/core` | bounded-pr |
| `mutation` | `@stryker-mutator/core` with `@stryker-mutator/vitest-runner`, emitting `--reporters json` | `node_modules/.bin/stryker --version` · `npm i -D @stryker-mutator/core @stryker-mutator/vitest-runner` | diff-pr + scheduled |
| `snapshot` | Built-in: the runner's snapshots (Vitest, bun test) of small stable public output | Built-in | every-pr |
| `component` | `@vitest/browser-playwright`, Vitest browser mode with the Playwright provider, plus Testing Library (`@testing-library/dom` 10.4.2, `@testing-library/react` 16.3.3, `@testing-library/user-event` 14.6.12, MIT) | `npm ls @vitest/browser-playwright --depth=0` · `npm i -D @vitest/browser-playwright @testing-library/dom @testing-library/user-event` | every-pr |
| `concurrency` | No maintained tool: injected clocks, fake timers, awaited work, shuffled and repeated runs | - | - |
| `coverage` | `@vitest/coverage-v8` with `vitest run --coverage` and an lcov reporter | `npm ls @vitest/coverage-v8 --depth=0` · `npm i -D @vitest/coverage-v8` | every-pr |
| `benchmark` | `tinybench` | `npm ls tinybench --depth=0` · `npm i -D tinybench` | on-demand |
| `flaky-order` | `vitest` with `--sequence.shuffle`, a recorded `--sequence.seed` and `repeats` | `node_modules/.bin/vitest --version` · `npm i -D vitest` | scheduled |

## Language-specific

| Topic | Default | Use instead when | Avoid (why) |
| --- | --- | --- | --- |
| HTTP mocking | `msw` `>= 3` for outbound HTTP only | Hono `app.request()` for handlers; `nock` `>= 15` for existing Node HTTP interception; real server for transport tests | Assuming Node interception covers Bun native fetch; replacing the handler under test |
| HTTP recording | Redacted fixtures plus tested replay at the owned boundary | Existing recorder only after checking transport coverage and maintenance | Default adoption of older recorders without review; captured credentials or PII |
| Factories | Small project builders; `fishery` `>= 2` when factories are substantial | `@faker-js/faker` `>= 10` for seeded varied data | Random fixture defaults or global shared mutable fixtures |
| AWS doubles | `aws-sdk-client-mock` `>= 4` | DynamoDB Local or LocalStack for supported integration cases | SDK call mocks as evidence of IAM policy or database behavior |
| Browser and E2E | See the `toolchain-languages` skill's `references/surfaces.md` for E2E, visual and accessibility checks | Playwright runs under Node even in Bun repos | UI snapshots alone for security or network error paths |
| Type behaviour tests | `expect-type` via `vitest --typecheck` for specific public type behaviours | `tsc` alone when assignability is the only claim | Runtime tests that re-check what the compiler proves |
| Telemetry | SDK in-memory exporters plus a collector smoke test | Deployed propagation tests for ADOT or runtime integration | Mocked SDK imports as proof that instrumentation works |

## Rules

- Golden-path defaults: Vitest with `environment: "node"` by default and DOM specs opting in to jsdom or happy-dom, Playwright web-first assertions and `--shard`, fast-check and msw. Assert on structured output (`--json`) or snapshots, not parsed stdout. Details: [practice.md](../../lang-typescript-testing/references/practice.md), "Golden-path defaults"; where each runs in CI: the `ci-github-actions` skill's `references/tests-in-ci.md`.
- Follow `quality-testing`, `lang-typescript-testing` and `lang-typescript-quality` for
  strategy, runner idioms and commands. Test the runtime you deploy, including Bun
  native SQL, fetch and server APIs and Node-native add-ons.
- One runner per project. Run fuzz targets on Node even in a Bun project.
- Unit-test business functions; integration-test parsing, middleware, database and
  broker adapters. Include cancellation, retry, timeout and shutdown failure paths.
- Keep fixtures deterministic. Scrub recordings. Run contract tests against real
  provider behavior. Benchmarks must disclose environment and workload.

## Sources

- [Vitest](https://vitest.dev/guide/), [Bun tests](https://bun.com/docs/test), [Node tests](https://nodejs.org/api/test.html), [fast-check](https://fast-check.dev/).
- [MSW](https://mswjs.io/docs/), [Testcontainers](https://node.testcontainers.org/), [Pact](https://docs.pact.io/implementation_guides/javascript).
- [Stryker](https://stryker-mutator.io/docs/stryker-js/introduction/), [Bun runner for Stryker](https://www.npmjs.com/package/@hughescr/stryker-bun-runner), [Jazzer.js](https://github.com/CodeIntelligenceTesting/jazzer.js), [Vitest coverage](https://vitest.dev/guide/coverage), [Bun coverage](https://bun.com/docs/test/coverage).
- [tinybench](https://github.com/tinylibs/tinybench), [Playwright](https://playwright.dev/docs/intro), [expect-type](https://github.com/mmkal/expect-type), [Registry metadata](https://registry.npmjs.org/).
