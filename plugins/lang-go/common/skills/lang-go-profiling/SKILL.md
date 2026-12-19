---
name: lang-go-profiling
description: Use for Go profiling and benchmarks (go test -bench, pprof CPU/heap/block profiles, go tool trace, benchstat).
---

# Go profiling

Tooling only. The method (target, fixed workload, baseline with variance, one change at a time, re-measure) is the `quality-profiling` skill; load it first.

- Benchmark with `go test -run='^$' -bench=<name> -benchmem -count=10`, compare runs with `benchstat old.txt new.txt`, and profile with `-cpuprofile`, `-memprofile`, `-blockprofile`, `-mutexprofile` or `-trace`.
- `GOMAXPROCS` defaults to the cgroup CPU limit on Linux since Go 1.25; benchmark with the same limit as production.
- `import _ "net/http/pprof"` registers `/debug/pprof/` on `http.DefaultServeMux`; serve it on an internal port only.
