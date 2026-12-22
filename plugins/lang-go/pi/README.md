# lang-go

Go skills: the build, lint, test, tidy and vulnerability checks to run through the shell
tool and in CI, how to report a step that could not run, testing and fuzzing idioms,
module and package layout, and the profiler and benchmark tooling.
Formatter config per language is in the `project-scaffold` skill's `formatters.md`.

## Install

Install the pi package from npm:

```sh
pi install npm:@srobroek/pi-lang-go
```

## Skills

Each skill is listed to the model and loads from its own description; there is no router skill.
The profiling skill is also reached through the `quality` plugin's `quality-profiling` skill.

The plugin ships these skills:

- `lang-go-libraries`: compare standard-library defaults and conditional alternatives
  before writing web, data, messaging, AWS, AI, telemetry, CLI, testing or security code.
- `lang-go-quality`: `go build`, `golangci-lint fmt --diff` or `gofmt -l`, `golangci-lint run`
  or `go vet`, `go test -race`, `go mod tidy -diff`, `govulncheck`, in that order, and CI.
- `lang-go-testing`: table tests and subtests, go-cmp, golden files, fuzzing, httptest,
  `testing/synctest`; `references/practice.md` has tool choices, bad tests with fixes,
  and defaults by use case.
- `lang-go-packaging`: one module with `cmd/` and `internal/`, `go.work`, `tool`
  directives, build tags for debug code, depguard import rules.
- `lang-go-profiling`: pprof, `go test -bench`, `go tool trace`, benchstat. The method is
  the `quality` plugin's `quality-profiling` skill.
