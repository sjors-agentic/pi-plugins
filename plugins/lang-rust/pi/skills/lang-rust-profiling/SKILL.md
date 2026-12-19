---
name: lang-rust-profiling
description: Use for Rust profiling and benchmarks (samply, cargo flamegraph, perf, criterion baselines, dhat).
---

# Rust profiling

Tooling only. The method (fixed workload, baseline with variance, one change at a time, re-measure) is `quality-profiling`; load it first.

## Build for profiling

Profile optimised code with symbols, and leave release unchanged:

```toml
[profile.profiling]
inherits = "release"
debug = true
```

```sh
cargo build --profile profiling
```

- Benchmarks use the `bench` profile; set `[profile.bench] debug = true` to profile them.
- On Linux with lld (the default linker since Rust 1.90) or mold, add `-Clink-arg=-Wl,--no-rosegment` to `rustflags`, or perf produces broken stacks.
- Never profile or benchmark a debug build.

## Tools

- CPU: `samply record ./target/profiling/app` (perf events on Linux, no root on macOS) or `cargo flamegraph --profile profiling --bin app`. On Linux both may need `perf_event_paranoid` lowered.
- Memory: `dhat` as a global allocator in a test or bench build, `heaptrack` on Linux.
- Micro-benchmarks: `criterion` with `harness = false`. Compare with `cargo bench -- --save-baseline before`, then `cargo bench -- --baseline before`. Trust only changes outside its noise threshold. `cargo test --benches` checks benches compile without measuring.
- Baselines live under `target/criterion`; `cargo clean` deletes them.
- tokio worker threads parked in `epoll`/`kevent` are waiting, not cost. Use `tokio-console` or tracing spans for task latency.
