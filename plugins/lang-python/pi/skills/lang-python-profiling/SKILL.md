---
name: lang-python-profiling
description: Use for Python profiling and benchmarks (py-spy, profiling.sampling, memray).
---

# Python profiling

Tooling only. The method (fixed workload, baseline, one change at a time) is the
`quality-profiling` skill; load it first.

- CPU and wall time, start here: `py-spy record -o profile.svg -- python app.py`.
  Attach with `--pid`; `py-spy dump --pid N` shows where each thread is stuck. `--idle`
  includes waiting frames, `--native` includes C frames, `--subprocesses` follows pools.
- On Python 3.15 the standard library has a sampler:
  `python -m profiling.sampling run --flamegraph -o profile.html app.py`
  (also `attach PID` and `dump PID`).
- Memory: `python -m memray run -o out.bin app.py`, then
  `python -m memray flamegraph out.bin`.
- Multithreaded CPU work is serialised by the GIL; check with py-spy `--gil`.
