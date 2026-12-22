---
name: lang-python-testing
description: Use to write or fix Python tests (pytest config, monkeypatch, hypothesis property tests, coverage).
---

# Python Testing

Read [practice.md](references/practice.md) for Python tool choices. Use `quality-testing`
for what to test, the test budget and review rules. Follow the project's existing tests,
`conftest.py` and `[tool.pytest.ini_options]` first. Run through the project runner
(`uv run python -m pytest …`), as in `lang-python-quality`.

```toml
[tool.pytest.ini_options]
testpaths = ["tests"]
addopts = ["--import-mode=importlib", "--strict-markers", "--strict-config"]
xfail_strict = true
```

`--import-mode=importlib` makes tests import the installed package (with a `src/`
layout, see `lang-python-packaging`) and needs no `__init__.py` in test dirs.

- `monkeypatch.setattr("billing.client.send", fake)` patches where the name is looked
  up, not where it is defined; `from x import send` binds a copy.
- Default fixtures to function scope. A mutable session-scoped fixture leaks state.
- Give each `parametrize` case an `id`.
- Hypothesis: assert invariants, not values copied from the implementation. Copy a
  shrunk failure into `@example(...)`. Case count: the PR run uses a small, bounded
  count. Register `settings.register_profile("ci", max_examples=25, derandomize=True)` in
  `conftest.py` and select it with `pytest --hypothesis-profile=ci`. Keep each test at
  10 ms or less. Register a `nightly` profile with a higher `max_examples` and select it
  in the scheduled run.
- For inputs derived from a JSON Schema, use `hypothesis-jsonschema`
  (`from_schema(schema)`) instead of hand-writing the strategy.
- Snapshots: replace a hand-rolled update flag with syrupy (`pytest --snapshot-update`)
  or inline-snapshot (`pytest --inline-snapshot=fix`). A test that silently creates a
  missing expected file is a finding.
- Async tests need the plugin the project uses (`pytest-asyncio` or `anyio`); do not
  enable both plugins' auto modes.
- For HTTP clients, stub the transport (`httpx.MockTransport`, or `respx` / `responses`
  when the project already uses them), not the client class.
- Coverage: `python -m pytest --cov=billing --cov-branch --cov-report=term-missing`.
  `--cov-fail-under` only when the project already gates on it. `-n auto`
  (pytest-xdist) requires tests that share no files or ports.

Before writing or judging tests, read the repository's `THREAT_MODEL.md` (fallbacks and baseline: the `quality-code-design` skill's `references/threat-model.md`); write tamper or attacker tests only for attackers it puts in scope. Assert on structured output (`--json`) or snapshots rather than parsed stdout, and use the golden-path defaults in [practice.md](references/practice.md).
