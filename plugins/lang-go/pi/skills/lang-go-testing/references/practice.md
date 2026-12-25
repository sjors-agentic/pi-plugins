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
- **Expectations:** go-cmp `cmp.Diff`, and golden files with an `-update` flag for
  output. Never a golden file or literal of a whole registry; derive it (the
  `quality-testing` skill's `references/bad-tests.md`, "A list of everything").
- **CLI output:** assert on the command's JSON output decoded into a struct, not on
  `strings.Contains(stdout, ...)`.
- **Flakes:** `go test -run '^TestX$' -count=N` nightly for flake hunts; gotestsum
  `--rerun-fails` only as a reported stopgap.

## Challenger patterns

Don't write the slow, wasteful, vacuous and unproven tests C1 to C27 (the
`quality-testing` skill's `references/bad-tests.md`). The Go form of each fix; run
independent tests with `t.Parallel()`:

- **C1 resource per test:** build once per package: in `TestMain`, or lazily behind a package-level `sync.Once` that every test calls. Copy a template database into each test's `t.TempDir()`. Compile regexes with a package-level `regexp.MustCompile`.
- **C2 real-size limit:** pass `Limits{MaxParts: 8}`, or set an unexported `maxParts` from `export_test.go`.
- **C3 generator per test:** in CI, `go generate ./... && git diff --exit-code -- <generated paths>`, and `git status --porcelain -- <generated paths>` prints nothing.
- **C4 hand-rolled schema checks:** Sourcemeta `jsonschema validate` in CI, not a test per file.
- **C5 engines cross-checked:** no test that runs two validators over every fixture.
- **C6 wall clock:** `go test -timeout 5m` as the hang guard; `testing/synctest` for time; no `time.Since` asserts; speed goes to `testing.B`, report-only.
- **C7 build in a test:** build the binary once in CI and pass `TOOL_BIN`, or once per package in `TestMain`, never per test.
- **C8 parametrize explosion:** one table row per class; the full table behind `if testing.Short() { t.Skip("<bead>: full matrix runs nightly without -short") }`. Use `testing.Short()` only with that reason.
- **C9 kill at every boundary:** one row per boundary class; the full matrix behind the same `testing.Short()` guard.
- **C10 silent skip:** `t.Fatal("origin/main missing: check out with fetch-depth 0")`, not `t.Skip`.
- **C11 vacuous after a flip:** start with the feature on; gremlins on the package shows the tests fail with the mapping broken.
- **C12 copied pin:** read the version from its constant or `debug.ReadBuildInfo()`, never a literal.
- **C13 static proofs:** no `go/parser` walk over the tree: `go vet`, staticcheck, golangci-lint `depguard`.
- **C14 empty selection:** before the gated run, `go test -list '<regexp>' ./... | grep -E '^(Test|Fuzz|Example)'` must print test names. `-list` covers top-level tests only: for a subtest filter (`-run 'TestGroup/case'`), require a matching `run` event for that test in the actual `go test -json` output.
- **C15 subject never runs:** `f.Add` seeds that reach the function, and an assertion on its result in each `f.Fuzz` call; return early only for inputs the contract rejects, after asserting the rejection.
- **C16 subprocess per test:** call `run(ctx, args, stdout)` in process, not `exec.Command(os.Args[0])` per test.
- **C17 config diverges:** test with the release build tags and `CGO_ENABLED` (`go test -tags "$RELEASE_TAGS"`), or name the reason.
- **C18 duplicate golden tiers:** one golden runner (`-update` golden files or the CI script).
- **C19 coverage as a test:** `go test -coverprofile=cover.out ./...` in a report job.
- **C20 profile first:** `go test -run <name> -cpuprofile cpu.out`, then `go tool pprof -top cpu.out`.
- **C21 uncaught mutation:** each LIVED mutant in the gremlins report is a coverage gap: add one minimal case.
- **C22 never seen failing:** run the new test before the code exists (`go test -run '^TestName$' ./pkg`) and paste the assertion failure into the PR.
- **C23 passes without the fix:** the `test-challenger` revert check reverses only the target fix's hunks in a disposable worktree and runs `go test -run '^TestName$' ./pkg`: it fails on its assertion. Or gremlins on the package.
- **C24 stale marker:** `t.Skip("<bead>: <reason>")` only with an open bead; remove it when the bead closes.
- **C25 optimisation by the clock:** count the work through a counting fake (`calls++` in its method), then `if calls != 33 { t.Fatalf("calls = %d", calls) }` at a fixed limit.
- **C26 wrong rule passes:** pick inputs the rules split on; flip the comparison once and see the test fail.
- **C27 stale derived artefact:** a pre-commit hook runs `go generate ./... && git diff --exit-code -- <generated paths>`, then requires an empty `git status --porcelain -- <generated paths>`.
