# Go quality tools

Linters, analyzers and audits for Go. Security controls and secret, SBOM, licence, container and workflow scanners are in [defaults.md](defaults.md); testing concerns are in [testing.md](testing.md).

Checked 2026-11-16.

Commands belong in `lang-go-quality`. Install policy: detect the tool, recommend the install, ask before running it (`concerns.md` in `toolchain-languages`). Prefer a `tool` directive in `go.mod` (Go 1.24+, `go get -tool`, run with `go tool <name>`); the Maintenance cell is a minimum, so use the latest release. Shared tools: `shared-tools.md` in `toolchain-languages`.

## Concerns

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `lint` | `golangci-lint` | `golangci-lint --version` · `brew install golangci-lint` | every-pr |
| `format` | Built-in: `gofmt` | Built-in | every-pr |
| `types` | Built-in: `go vet` | Built-in | every-pr |
| `sast` | `golangci-lint` with `gosec` enabled | `golangci-lint --version` · `brew install golangci-lint` | every-pr |
| `memory-safety` | Built-in: `-race`; `-asan` and `-msan` for cgo | Built-in | every-pr |
| `dep-audit` | `govulncheck` | `grep -F golang.org/x/vuln go.mod` · `go get -tool golang.org/x/vuln/cmd/govulncheck@latest` | every-pr + scheduled |
| `dead-code` | `deadcode`, run as `go tool deadcode -test ./...` | `grep -F golang.org/x/tools/cmd/deadcode go.mod` · `go get -tool golang.org/x/tools/cmd/deadcode@latest` | scheduled + on-demand |
| `unused-deps` | Built-in: `go mod tidy -diff` | Built-in | every-pr |
| `complexity` | `golangci-lint` with `gocognit` at 15 | `golangci-lint --version` · `brew install golangci-lint` | every-pr |
| `duplication` | `golangci-lint` with `dupl` | `golangci-lint --version` · `brew install golangci-lint` | every-pr |
| `api-break` | `go-apidiff` | `grep -F joelanford/go-apidiff go.mod` · `go get -tool github.com/joelanford/go-apidiff@latest` | every-pr + release |
| `docs` | Built-in: `go doc`, doc comments and `Example` functions | Built-in | every-pr |

## Language-specific

| Concern | Default | Use instead when | Avoid (why) |
| --- | --- | --- | --- |
| Cognitive complexity limit | `gocognit` at 15 in golangci-lint | The project already sets a different reviewed limit | Reporting only above 30, golangci-lint's own default. |
| Licence inventory | `go-licenses` for dependency licences | Organization-approved compliance tooling | Repository licence read as dependency compliance. |

## Placement

Where each check runs: (a) pre-commit, (b) pull request, (c) nightly or RC, (d) skill or agent only. The places, analysis classes and overlap map are in `toolchain-languages`' `concerns.md`.

| Concern | (a) pre-commit | (b) pull request | (c) nightly or RC | (d) skill only |
| --- | --- | --- | --- | --- |
| `format` | `gofmt` | `gofmt -l` | - | - |
| `lint` | - | `golangci-lint` | - | `challenge_scan` golangci-lint lens |
| `types` | - | `go vet` | - | - |
| `sast` | - | `golangci-lint` with `gosec` | Semgrep CE or Opengrep, CodeQL | - |
| `memory-safety` | - | `-race`; `-asan` and `-msan` for cgo | - | - |
| `dep-audit` | - | `govulncheck` | `govulncheck` rescan | - |
| `dead-code` | - | - | `go tool deadcode -test ./...`, report only (it compiles; meaningful for executables, misleading for libraries) | - |
| `unused-deps` | - | `go mod tidy -diff` | - | - |
| `complexity` | - | `gocognit` 15 inside `golangci-lint` | Whole repository against a baseline | `gocyclo`, `gocognit` and `staticcheck` standalone are redundant inside golangci-lint |
| `duplication` | - | `dupl` inside `golangci-lint` when enabled; `jscpd`, report only | Whole repository against a baseline | - |
| `api-break` | - | `go-apidiff` | - | - |
| `docs` | - | `go doc` and example tests | - | - |

## Sources

- [golangci-lint](https://golangci-lint.run/docs/), [linters](https://golangci-lint.run/docs/linters/), [staticcheck](https://staticcheck.dev/), [gosec](https://pkg.go.dev/github.com/securego/gosec/v2).
- [govulncheck](https://pkg.go.dev/golang.org/x/vuln/cmd/govulncheck), [deadcode](https://pkg.go.dev/golang.org/x/tools/cmd/deadcode), [go mod tidy](https://go.dev/ref/mod#go-mod-tidy), [race detector and sanitizers](https://go.dev/doc/articles/race_detector).
- [go-apidiff](https://github.com/joelanford/go-apidiff), [apidiff](https://pkg.go.dev/golang.org/x/exp/apidiff), [pkgsite](https://pkg.go.dev/golang.org/x/pkgsite/cmd/pkgsite), [godoclint](https://github.com/godoc-lint/godoc-lint), [revive](https://github.com/mgechev/revive), [doc comments](https://go.dev/doc/comment).
