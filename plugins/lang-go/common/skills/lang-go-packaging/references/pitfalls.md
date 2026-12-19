# Go packaging pitfalls

## depguard `files` glob that matches nothing

**Symptom:** a `depguard` rule never reports a forbidden import, and `golangci-lint run` stays green after you add one on purpose.
**Cause:** `files` globs match the full path. `**/internal/domain/**` matches; `**/internal/domain/**/*.go` silently matches nothing.
**Fix:** use `**/internal/domain/**`, then prove the rule by adding a forbidden import and watching it fail. Enabling `depguard` with no rules allows only the standard library everywhere, so always define rules.

## go.work in a parent directory captures the module

**Symptom:** `directory prefix . does not contain modules listed in go.work`
**Cause:** a `go.work` in a parent directory applies to the module, and the module is not listed in it.
**Fix:** run `go` or `golangci-lint` with `GOWORK=off`. For a deliberately committed workspace, still run `GOWORK=off` per module in CI.
