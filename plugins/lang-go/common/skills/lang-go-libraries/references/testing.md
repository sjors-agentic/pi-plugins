# Go testing libraries

Use the standard testing stack first and add specialized tools for the behavior being verified.
See `lang-go-testing`'s [practice reference](../../lang-go-testing/references/practice.md)
for Go idioms and tool choices; use `quality-testing` for suite design and maintenance.

Checked 2026-11-16.

Standard-library entries use Go `1.27`; commands belong in `lang-go-testing` and `lang-go-quality`. Install policy: detect the tool, recommend the install, ask before running it (`toolchain-languages` `concerns.md`). Shared tools: `shared-tools.md` in `toolchain-languages`.

## Concerns

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `test-runner` | Built-in: `go test` | Built-in | every-pr |
| `assertions` | Built-in: `testing` package plus `github.com/google/go-cmp` (`cmp.Diff`) as the one diff helper | `grep google/go-cmp go.mod` · `go get github.com/google/go-cmp@latest` | every-pr |
| `watch` | `gotestsum --watch` (Apache-2.0) | `gotestsum --version` · `go install gotest.tools/gotestsum@latest` | on-demand |
| `property` | `pgregory.net/rapid` | `grep pgregory.net/rapid go.mod` · `go get pgregory.net/rapid@latest` | every-pr |
| `fuzz` | Built-in: `go test -fuzz` | Built-in | bounded-pr |
| `mutation` | `gremlins` | `grep -F go-gremlins/gremlins go.mod` · `go get -tool github.com/go-gremlins/gremlins/cmd/gremlins@latest` | diff-pr + scheduled |
| `snapshot` | Built-in: golden files in `testdata` | Built-in | every-pr |
| `concurrency` | Built-in: `-race` and `testing/synctest` | Built-in | every-pr |
| `coverage` | Built-in: `go test -coverprofile` | Built-in | every-pr |
| `benchmark` | Built-in: `testing.B` with `b.Loop` | Built-in | on-demand |
| `flaky-order` | Built-in: `-shuffle=on -count=N` | Built-in | scheduled |

## Language-specific

| Concern | Default | Use instead when | Avoid (why) |
| --- | --- | --- | --- |
| Unit tests | `testing`, table tests and subtests; standard library is sufficient | Assertions: see the `assertions` row | A test framework solely to wrap basic checks. |
| HTTP mocks | `net/http/httptest`, controlled servers and small fakes; standard library is sufficient | `github.com/dnaeon/go-vcr/v4` for recordings against external APIs | Real internet in unit tests; credentials or PII in fixtures. |
| Interface mocks | Small consumer-owned fakes | `go.uber.org/mock` for generated expectations; `github.com/vektra/mockery/v3` for testify-oriented mocks | Archived `github.com/golang/mock`; implementation-detail expectations. |
| Factories/data | Explicit fixture functions and typed literals; standard library is sufficient | Rapid generators for property testing | A global randomized factory hiding critical fields. |
| AWS integration | Typed events and SDK-facing fakes for units | DynamoDB Local or LocalStack for selected behaviour, then isolated cloud tests | Emulator-only claims about IAM, retries, batching and concurrency. |
| Telemetry | OTel SDK in-memory trace facilities and signal readers | Real collector or backend smoke test for export wiring | Random ID or time assertions; missing failure and secret checks. |

## Rules

- Golden-path defaults: `testing/synctest` instead of sleeps, `go test -shuffle=on`, and native fuzz targets for parsers. Assert on structured output (`--json`) or snapshots, not parsed stdout. Details: [practice.md](../../lang-go-testing/references/practice.md), "Golden-path defaults"; where each runs in CI: the `ci-github-actions` skill's `references/tests-in-ci.md`.
- Test business invariants directly; test adapters, middleware order, early exits, cancellation and streaming separately.
- Preserve first-attempt failure evidence. Retries diagnose flakes rather than erase them; quarantines need ownership and expiry.
- Bound normal-CI fuzz and load work. Run longer campaigns separately. Keep fixtures reviewed and secret-free.
- Mutation: scope with `gremlins unleash --diff <ref> --output=<json>`. Neither Gremlins nor go-mutesting emits the Stryker schema; `quality_test_compare` reads the Gremlins JSON.

## Sources

- [testing](https://pkg.go.dev/testing), [synctest](https://pkg.go.dev/testing/synctest), [httptest](https://pkg.go.dev/net/http/httptest), [fuzzing](https://go.dev/doc/security/fuzz/), [go-cmp](https://pkg.go.dev/github.com/google/go-cmp), [Rapid](https://pkg.go.dev/pgregory.net/rapid).
- [Golden helpers](https://pkg.go.dev/gotest.tools/v3/golden), [Goldie](https://pkg.go.dev/github.com/sebdah/goldie/v2), [recordings](https://pkg.go.dev/github.com/dnaeon/go-vcr/v4), [Uber mocks](https://pkg.go.dev/go.uber.org/mock), [Mockery](https://pkg.go.dev/github.com/vektra/mockery/v3), [Testcontainers](https://pkg.go.dev/github.com/testcontainers/testcontainers-go).
- [Pact](https://pkg.go.dev/github.com/pact-foundation/pact-go/v2), [Schemathesis](https://github.com/schemathesis/schemathesis), [Vegeta](https://pkg.go.dev/github.com/tsenart/vegeta/v12), [k6 CLI](https://github.com/grafana/k6/releases), [Gremlins](https://pkg.go.dev/github.com/go-gremlins/gremlins), [go-mutesting](https://github.com/avito-tech/go-mutesting), [goleak](https://pkg.go.dev/go.uber.org/goleak), [runtime/pprof](https://pkg.go.dev/runtime/pprof), [benchstat](https://pkg.go.dev/golang.org/x/perf/cmd/benchstat), [telemetry tests](https://pkg.go.dev/go.opentelemetry.io/otel/sdk/trace/tracetest).
