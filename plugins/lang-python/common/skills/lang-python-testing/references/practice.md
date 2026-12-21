# Python testing practice

Python gotchas and tool choices for `pytest` suites. Tool defaults and install commands
are in [testing.md](../../lang-python-libraries/references/testing.md); detect a missing
tool, recommend its install command and ask before adding the dependency. Use
`quality-testing` for what to test and review rules (including its
`references/bad-tests.md`); the parent skill keeps runner commands and configuration.

## Layout and fixtures

- Follow the existing layout; otherwise `tests/` with `test_*.py` files. Register custom
  marks and use strict marker checking.
- `unittest.TestCase` methods do not take fixture arguments or `pytest` parametrization.
  Prefer functions for new fixture-rich tests.
- Start fixtures in the test module; move shared ones to the nearest `conftest.py`. Do
  not hide behavior in `autouse=True` fixtures: the test then depends on state it never
  requests. Pair resource acquisition with cleanup in a yield fixture.
- Use `tmp_path`, `monkeypatch`, `capsys` and `caplog` before writing your own. Assert
  logs only when they are contractual.

## Doubles

- Prefer real deterministic collaborators, then small fakes. Mock with
  `unittest.mock` using `autospec=True` (or `create_autospec(..., spec_set=True)`);
  `AsyncMock` for awaitables. Patch where the name is looked up: patching
  `payments.client.charge` does nothing when `payments.checkout` imported `charge`
  directly.
- `pytest.raises(Exception)` passes on any error. Name the type and `match=`.
- For HTTPX choose `respx` or `pytest-httpx`, not both. Fail unexpected requests.

## Async, time and concurrency

- `pytest-asyncio` for asyncio-only code, the AnyIO plugin for backend-portable code;
  never enable both plugins' auto modes.
- Inject clocks and synchronize with events or barriers, not sleeps.
- `pytest-timeout` is a hang guard only: its termination can bypass graceful cleanup.
- Add `pytest-xdist` only after tests are isolated (files, ports, resources). Parallel
  success is not evidence of race safety.
- `pytest-run-parallel` runs each test in several threads (most useful on free-threaded
  builds); `pytest-xdist` uses processes and is not race evidence.

## Property tests

- `hypothesis` for invariants, round trips and idempotence. Keep important shrunk
  failures as `@example` values.
- A function-scoped fixture is not reset for each Hypothesis example. Create mutable
  state inside the test body.
- Do not use the implementation as the oracle, and do not suppress health checks
  instead of fixing shared setup.

## Snapshots

`syrupy` or `inline-snapshot` for a stable public projection. Normalize incidental IDs,
times and ordering. Never update snapshots automatically in CI.

## Mutation, fuzzing and coverage

- Run `mutmut` on a pull request as a report-only check, never a gate, over a target list
  built from the combined impact targets (`ci-github-actions` skill,
  `references/tests-in-ci.md`, "Impact targets"), with `paths_to_mutate` set to the files
  that still exist at HEAD. The full run is in the
  release-candidate gate only. Investigate meaningful surviving mutants, not a universal score.
- `Atheris` for hostile byte parsers and native-extension crash risks. Its PyPI wheels
  cover Linux x86_64 only; elsewhere use a source build, or `hypothesis` for pure-Python
  parsers. Keep the corpus and minimized failures as regression inputs.
- Branch coverage with `pytest-cov`, and `diff-cover` for changed-line gaps against the
  project's real base:

```sh
python -m pytest --cov=billing --cov-branch --cov-report=xml
diff-cover coverage.xml --compare-branch=origin/main
```

- `pytest-testmon` speeds local affected-test runs but is not a correctness gate.

## Flaky tests

- Diagnose with `pytest-randomly` (save the failing seed) and reproduce one test with
  `pytest-repeat`. Check leaked globals, clocks, random data and port collisions.
- `pytest-rerunfailures` masks failures: keep retries off by default and record first
  failures. Quarantine needs an issue, an owner and an expiry.

## Golden-path defaults

- **Speed:** `pytest -n auto` (pytest-xdist) once tests share no files or ports; put
  tests that contend for one lock (a shared build directory) in one `xdist_group` with
  `--dist loadgroup`. Set `UV_COMPILE_BYTECODE=1` on `uv sync` in CI. Find slow
  start-up with `python -X importtime -m pytest --collect-only -q` and slow tests with
  `--durations=20`.
- **Isolation:** pytest-randomly (shuffled order, seed printed), pytest-socket
  (`--disable-socket --allow-unix-socket`) on unit tiers, pytest-timeout as the hang
  guard instead of per-test ceilings. A test that looks up a binary sets `PATH` itself.
- **Temp files:** `pytest --basetemp=<per-run dir>/pt` under the run's own directory, and
  `tmp_path_retention_policy = "failed"`; delete the base after the run.
- **Time and readiness:** time-machine (`@time_machine.travel(..., tick=False)`), not
  freezegun, where code reads the clock. Replace readiness sleeps with one
  `wait_until(predicate, deadline)` helper that polls and fails with the last state, or
  an event the code sets.
- **Expectations:** inline-snapshot (`assert x == snapshot()`, `--inline-snapshot=fix`)
  for literals, syrupy for large outputs; never a hand-kept table. dirty-equals for
  volatile fields.
- **CLI output:** call the command's `--json` mode and assert on `json.loads(stdout)`,
  or on a syrupy snapshot of the parsed document. Parsing human output needs a reason.
- **Selection:** pytest exit code 5 (no tests collected) is a failure in a selection
  script; build the list from the combined impact targets
  (`git diff --name-status -M`, old paths mapped at the merge base; `tests-in-ci.md`,
  "Impact targets"), not from `--name-only`.
- **Flake hunts:** `pytest --count=N` (pytest-repeat) nightly on changed and quarantined
  tests, never as a pull-request gate.
