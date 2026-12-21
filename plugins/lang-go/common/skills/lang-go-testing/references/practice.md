# Go testing practice

Go gotchas and tool choices. Use `quality-testing` for what to test, double selection and review rules, and `references/bad-tests.md` there for language-neutral bad-test pairs. Follow existing package conventions first.

## Assertions and parallel tests

- Keep existing `testify` or `is` conventions rather than adding a second assertion library. Use `cmp.Diff(want, got)` for compound values. Handle unexported fields deliberately; broad ignore options conceal defects.
- Never call fatal assertions, including `require`, in a worker goroutine: `t.Fatal` must run in the test goroutine. Send worker errors back on a channel.
- `t.Parallel` delays a subtest until its parent returns. Parallelize only isolated cases. Loop variables declared with `:=` are per-iteration under Go `1.22` language semantics; variables reused with `=` and shared pointers or maps stay shared.
- `t.Setenv` and `t.Chdir` change process state and cannot be used in parallel tests or under parallel ancestors.
- Register `t.Cleanup` immediately after acquiring a resource. Cleanups run in reverse order after descendant subtests finish.
- Do not hide scenarios in `init` or a global `TestMain` fixture.
- `ExampleXxx` without an `Output:` or `Unordered output:` comment compiles but does not run.

## Doubles and real boundaries

- Prefer real deterministic collaborators, then small consumer-owned fakes. Check a reusable fake against the real implementation's contract.
- Use `go.uber.org/mock` (`gomock`) or `mockery` only when boundary arguments, counts or order are contractual. Do not mix generators.
- Driver mocks do not establish real SQL, transaction or broker semantics. Put `testcontainers-go` checks in an explicit integration lane with pinned images, readiness checks, isolated data and registered cleanup.

## Async, time and concurrency

- Await channels or completion signals, not wall-clock sleeps. Pass `t.Context()` to lifetime-bound workers and join them in cleanup: the context is canceled before cleanup, but cancellation alone is not termination.
- `testing/synctest` is not exhaustive schedule exploration and does not model sockets or every blocking operation. Keep an exercised `-race` lane and add `go.uber.org/goleak`.
- A clean `-race` run proves only that executed paths exposed no detected race.
- Tool versions and install commands: `lang-go-libraries` `references/testing.md`. Detect a tool, recommend the install, ask before running it.

## Property tests

Use `pgregory.net/rapid` when generation and shrinking let one invariant replace many examples: conservation, idempotence, ordering. Preserve failing seeds and a readable minimized regression case. Do not replace named boundary and error examples with an opaque property campaign.

## Golden files

Store goldens in `testdata/` behind an explicit update flag, compare with `cmp.Diff`, and run the flag explicitly (`go test ./pkg -update`). Never auto-update in CI or accept bulk diffs unreviewed. Do not snapshot timestamps, random identifiers or incidental object internals.

## Fuzzing, mutation and coverage

- Bound fuzz campaigns with `-fuzztime`. Continuous fuzzing uses OSS-Fuzz or ClusterFuzzLite (`compile_native_go_fuzzer`).
- Run `gremlins unleash --diff <ref> --output=<json>` on a PR as a report-only check, never a gate, with `<ref>` the merge base (`git merge-base origin/main HEAD`). Also run it on the packages of the mapped sources of the combined impact targets (`ci-github-actions` skill, `references/tests-in-ci.md`, "Impact targets"). The full run is in the release-candidate gate only; `go-mutesting` v2 is the fallback. Neither emits the Stryker schema; the `quality_test_compare` tool (when available) reads Gremlins JSON. Do not chase equivalent mutants.
- Native Go coverage is statement coverage, not branch coverage. Read `-coverprofile` gaps as prompts for missing behaviors, not a percentage target.
- For CLI and integration runs, `go build -cover`, `GOCOVERDIR` and `go tool covdata` collect, report and merge instrumented process coverage.
- Benchmarks: use `b.Loop()` with setup outside the loop; do not combine it with a `b.N` loop.

## Flaky tests

- Diagnose with `go test -shuffle=on -count=20 ./pkg`. Record the printed seed and replay it with `-shuffle=<seed>`. Use `-count=1` to bypass cached results.
- Inspect shared state, resource collisions, goroutine lifetime and races before retrying. Quarantine only with an owner, an issue, an expiry and continued diagnostic runs.
- `gotestsum` reports useful JSON and JUnit artifacts, but `--rerun-fails` can turn intermittent defects green. Preserve the initial failure and use reruns for diagnosis, not as a passing gate.

## Do not write

- Reflection checks that a removed method is gone, or AST/file checks for a removed function.
- Runtime interface checks duplicating `var _ Store = (*MemoryStore)(nil)`; the compiler already proves it.
- Trivial getter tests, private-helper inventories, or expected values computed by repeating production logic.

## Integration selection

`//go:build integration` selects integration files (a project convention). `-short` skips nothing unless tests check `testing.Short()` themselves.

## Golden-path defaults

- **Time and readiness:** `testing/synctest` (Go 1.25): run the test in
  `synctest.Test`, where the fake clock advances when every goroutine blocks, and call
  `synctest.Wait` instead of `time.Sleep`.
- **Order:** `go test -shuffle=on` in CI; the seed is printed for a rerun.
- **Fuzzing:** a native `FuzzXxx` target per parser, corpus under `testdata/fuzz`;
  `go test -fuzz=FuzzParse -fuzztime=60s` in the heavy tier.
- **Expectations:** go-cmp `cmp.Diff` and golden files with an `-update` flag instead of
  hand-kept tables.
- **CLI output:** assert on the command's JSON output decoded into a struct, not on
  `strings.Contains(stdout, ...)`.
- **Flakes:** `go test -run '^TestX$' -count=N` nightly for flake hunts; gotestsum
  `--rerun-fails` only as a reported stopgap.
