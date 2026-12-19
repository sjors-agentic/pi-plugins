---
name: lang-go-quality
description: Use to run Go build, format, lint, vet, go mod tidy, govulncheck and go test -race checks with the project toolchain.
---

# Go Quality

Run the checks from the module root (the directory with `go.mod`), in this order. Stop at the first failing step, fix it, rerun that step, then continue.

| Step | Command |
| --- | --- |
| Build | `go build ./...` |
| Format check | `golangci-lint fmt --diff` when `.golangci.yml` enables formatters, otherwise `gofmt -l .` (any output is a failure) |
| Lint | `golangci-lint run` when the project configures it, otherwise `go vet ./...` |
| Test | `go test -race ./...` |
| Module tidy | `go mod tidy -diff` (prints the diff and exits non-zero when `go.mod` or `go.sum` is stale) |
| Vulnerabilities | `go tool govulncheck ./...` (a `tool` directive in `go.mod`) |
| Format fix | `golangci-lint fmt`, or `gofmt -w .` |

API-break, docs and dead-code tools are in `lang-go-libraries` `references/quality.md`.

The `golangci-lint` v2 baseline includes `errcheck`, `govet`, `ineffassign`, `staticcheck`, `unused` and explicitly enabled `gosec`; `go vet` alone is not that gate. Enable `gocognit` at 15 (the linter's own default reports only above 30) and `gocyclo` at 10-12, ratcheting reviewed exceptions.

- After an edit that spans files or packages or changes a signature, run `go vet ./...` and `go build ./...` before handing back, or the project's own task target for them.
- Respect the project's formatter. When `.golangci.yml` enables `gofumpt`, `goimports` or `gci`, a `gofmt`-only check passes code its CI rejects; with plain `gofmt`, do not reformat with `gofumpt`.
- `-race` is the default for tests. It needs cgo on Linux (`CGO_ENABLED=1` and a C compiler); when it cannot run, run `go test ./...` and report `-race` as not run. For cgo code, `go test -asan` or `-msan` add memory checking.
- In a `go.work` workspace, `./...` from a root without `go.mod` matches nothing. Use the `work` pattern (`go build work`, `go test -race work`) or run per module: `go -C ./svc test ./...`. `go mod tidy` is per module: `go -C ./svc mod tidy -diff`.
- Never `go install ...@latest` a tool inside a check. Use the project's binary: a `tool` directive in `go.mod` (detect with `grep -F <module> go.mod`, run with `go tool <name>`), or for `golangci-lint` a binary on `PATH`, because its docs advise against `go get -tool` and `go install`. When a tool is missing, recommend the install (`go get -tool <pkg>@latest`; `golangci-lint`: `brew install golangci-lint`), ask before running it, and report the step as not run if declined.
- A missing `go.mod` or toolchain binary means that step did not run. Report it as not run, never as a pass.
- Tool choices per concern are in `lang-go-libraries` `references/quality.md` and `references/testing.md`. CI workflow structure is `ci-github-actions`.
