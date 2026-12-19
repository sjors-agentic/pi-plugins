---
name: lang-typescript-profiling
description: Use for Bun or Node profiling and benchmarks (--cpu-prof, --heap-prof, heap snapshots, mitata, tinybench).
---

# JavaScript and TypeScript profiling

Tooling only. The method is the `quality-profiling` skill; load it first.

## Bun

```sh
bun --cpu-prof-md script.ts            # markdown CPU profile on exit: grep-friendly, read it directly
bun --cpu-prof script.ts               # .cpuprofile for Chrome DevTools or VS Code
bun --heap-prof-md script.ts           # markdown heap summary on exit
```

`BUN_OPTIONS="--cpu-prof-md" bun run start` profiles through a script. Bun's heap profile is one snapshot taken at exit. For growth, call `Bun.gc(true)` and compare `heapStats()` from `bun:jsc` at chosen points.

## Node

```sh
node --cpu-prof --cpu-prof-dir ./profiles app.js
node --heap-prof --heap-prof-dir ./profiles app.js
```

## Micro-benchmarks

`mitata` on Bun, `tinybench` on Node and Vitest. Whole commands: `hyperfine` (see `quality-profiling`).

## Pitfalls

- Profiles are written on exit. A process killed with SIGKILL or a crash loses the profile; exit cleanly after the workload (handle `SIGINT` with `process.exit()`).
- Profile the production command. `bun --watch`, `--hot` and `--inspect` slow everything down.
- An idle or IO-bound server shows almost nothing in a CPU profile; time the request stages instead.
- TypeScript frames map to source only with source maps (`--enable-source-maps` on Node).
- Send warm-up load first: the first requests run unoptimised code.
