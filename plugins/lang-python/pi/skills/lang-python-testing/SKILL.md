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
  shrunk failure into `@example(...)`. Register a CI profile in `conftest.py`:
  `settings.register_profile("ci", max_examples=500, deadline=None)`, selected with
  `pytest --hypothesis-profile=ci`.
- Async tests need the plugin the project uses (`pytest-asyncio` or `anyio`); do not
  enable both plugins' auto modes.
- For HTTP clients, stub the transport (`httpx.MockTransport`, or `respx` / `responses`
  when the project already uses them), not the client class.
- Coverage: `python -m pytest --cov=billing --cov-branch --cov-report=term-missing`.
  `--cov-fail-under` only when the project already gates on it. `-n auto`
  (pytest-xdist) requires tests that share no files or ports.

Before writing or judging tests, read the repository's `THREAT_MODEL.md` (fallbacks and baseline: the `quality-code-design` skill's `references/threat-model.md`); write tamper or attacker tests only for attackers it puts in scope. Assert on structured output (`--json`) or snapshots rather than parsed stdout, and use the golden-path defaults in [practice.md](references/practice.md).
