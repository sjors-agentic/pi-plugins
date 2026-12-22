---
name: lang-go-testing
description: Use to write or fix Go tests (table tests, subtests, -race, golden files, fuzzing, httptest, synctest, testify).
---

# Go Testing

Read [practice.md](references/practice.md) for Go gotchas and tool choices. Use `quality-testing` for what to test, behavior budgets, maintenance and review rules. Follow the existing tests' style first: if the package uses `testify`, keep using it; do not add it to a package that does not.

- Table tests use named `t.Run` cases. Messages read `Func(input) = got, want want`. `t.Fatalf` stops the subtest, `t.Errorf` keeps checking.
- Compare structs and slices with `cmp.Diff(want, got)` from go-cmp, not `reflect.DeepEqual`. Check errors with `errors.Is` / `errors.As`, not by string.
- Helpers call `t.Helper()` first. Use `t.TempDir()`, `t.Cleanup` and `t.Context()`. `t.Setenv` and `t.Chdir` cannot be combined with `t.Parallel()`.
- Black-box tests live in `package foo_test`; keep `package foo` tests for internals that cannot be reached otherwise.
- Run `go test -race ./...` by default (see `lang-go-quality`), `-count=1` to bypass the result cache, `-shuffle=on` to expose order dependence.
- Golden files live under `testdata/` and are regenerated behind a custom `-update` flag, which is not a built-in Go flag. Review the golden diff like code. Never auto-update in CI. Replace an `UPDATE_GOLDEN` / `BLESS` env flag with it. A missing golden file fails the test; a test that silently creates it is a finding.
- Property tests: use `pgregory.net/rapid` (`rapid.Check(t, func(t *rapid.T) { … })`). Case count: the PR run passes `-rapid.checks=25` for the packages that use rapid only (`go test -race ./internal/foo/... -rapid.checks=25`; a test binary that does not register the flag fails with "flag provided but not defined") and each test stays at 10 ms or less; the nightly run raises it (`-rapid.checks=1000`).
- Fuzz targets (`FuzzXxx`) assert an invariant, not an exact value. Bound every campaign: `go test -run='^$' -fuzz='^FuzzParse$' -fuzztime=60s ./pkg`. Commit the failing input written to `testdata/fuzz/`, and the interesting seeds too (copy them from the fuzz cache); plain `go test` replays them.
- Mutation: `go tool gremlins unleash --diff origin/main --output=gremlins.json`. `gremlins` is not installed by default: detect it, recommend `go get -tool github.com/go-gremlins/gremlins/cmd/gremlins@latest`, and ask before running it. Scope it to the changed packages plus the packages that changed or deleted tests covered. Report-only on a PR; the full run is in the release-candidate gate only.
- Use `-race`, `testing/synctest` (`synctest.Test`) and `go.uber.org/goleak` (`goleak.VerifyNone(t)`) together on concurrent code. Fake time advances only when every goroutine in the bubble is durably blocked; network I/O and mutex waits are not.
- HTTP clients point at `httptest.NewServer(handler)`; handlers are called with `httptest.NewRecorder()` and `httptest.NewRequest`.
- Slow or external integration tests go behind `//go:build integration` (run with `go test -tags integration ./...`).

Before writing or judging tests, read the repository's `THREAT_MODEL.md` (fallbacks and baseline: the `quality-code-design` skill's `references/threat-model.md`); write tamper or attacker tests only for attackers it puts in scope. Assert on structured output (`--json`) or snapshots rather than parsed stdout, and use the golden-path defaults in [practice.md](references/practice.md).
