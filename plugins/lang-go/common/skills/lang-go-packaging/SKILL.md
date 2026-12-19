---
name: lang-go-packaging
description: Use for Go module and package layout (monorepo, cmd/, internal/, go.work, build tags, tool directive, depguard).
---

# Go Packaging

Package design (consumer-owned interfaces, no `utils` package) is the `quality-code-design` skill's `go.md` reference. This skill is the module mechanics.

## One module first

A monorepo whose services ship together is one module: shared code under `internal/`, binaries under `cmd/<name>`, one `go.mod`. Put code in `internal/` by default; move it out only when another repository must import it. Split into several modules only when parts are versioned and released separately; each extra module adds its own `go.mod`, tags (`sub/v1.2.0`) and tidy step.

## go.work for local multi-module development

`go.work` makes local modules override each other's required versions, so CI would build against local versions instead of what each `go.mod` requires. Keep it out of version control. For a deliberately committed workspace, still run `GOWORK=off go test ./...` per module in CI. From a workspace root without `go.mod`, `./...` matches nothing: use `go test work` or `go -C ./api test ./...`.

## Tools pinned in go.mod

`go get -tool <pkg>` records a `tool` directive and `go tool <name>` runs the pinned version. This replaces the `tools.go` blank-import file.

## Build tags for debug-only code

Pair `//go:build debug` and `//go:build !debug` files that define a `debugEnabled` constant, so debug-only code drops out of normal builds. Vet both variants: `go vet ./...` and `go vet -tags debug ./...`.

## Import rules with depguard

Enforce layering in CI with golangci-lint v2, not in review:

```yaml
# .golangci.yml
version: "2"
linters:
  enable: [depguard]
  settings:
    depguard:
      rules:
        domain:
          files: ["**/internal/domain/**"]
          deny:
            - pkg: "database/sql"
              desc: the domain uses the repository interface; SQL lives in internal/storage
```

Prove a new rule by adding a forbidden import and watching it fail. A `files` glob that matches nothing and a parent `go.work` capturing the module are in [references/pitfalls.md](references/pitfalls.md).
