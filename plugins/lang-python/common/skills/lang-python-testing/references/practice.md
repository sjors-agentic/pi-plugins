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
- `pytest-xdist` runs a `scope="session"` fixture once per worker, not once per run: build
  an expensive resource in a pre-step, or share it through a file lock (`filelock.FileLock`
  beside `tmp_path_factory.getbasetemp().parent`), then have tests read it.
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
- **Expectations:** syrupy for an external snapshot file, inline-snapshot
  (`assert x == snapshot()`, `--inline-snapshot=fix`) for a small inline value; never a
  hand-kept table. Neither tool replaces a registry-wide list: never a snapshot or
  literal of a whole registry; derive it (the `quality-testing` skill's
  `references/bad-tests.md`, "A list of everything"). dirty-equals for volatile fields.
- **CLI output:** call the command's `--json` mode and assert on `json.loads(stdout)`,
  or on a syrupy snapshot of the parsed document. Parsing human output needs a reason.
- **Selection:** pytest exit code 5 (no tests collected) is a failure in a selection
  script; build the list from the combined impact targets
  (`git diff --name-status -M`, old paths mapped at the merge base; `tests-in-ci.md`,
  "Impact targets"), not from `--name-only`.
- **Flake hunts:** `pytest --count=N` (pytest-repeat) nightly on changed and quarantined
  tests, never as a pull-request gate.

## Challenger patterns

Don't write the slow, wasteful, vacuous and unproven tests C1 to C27 (the
`quality-testing` skill's `references/bad-tests.md`). The Python form of each fix:

- **C1 resource per test:** build once in a `@pytest.fixture(scope="session")` and give each test a copy: `copy.deepcopy(record)`, or a template database copied with `sqlite3.connect(template).backup(sqlite3.connect(tmp_path / "db.sqlite"))`. Compile regexes at module level.
- **C2 real-size limit:** `monkeypatch.setattr(limits, "MAX_PARTS", 8)`, or pass `Limits(max_parts=8)`.
- **C3 generator per test:** in CI, `uv run python -m tools.gen && git diff --exit-code -- src/generated`, and `git status --porcelain -- src/generated` prints nothing; at most one test, on a session fixture that generates into `tmp_path_factory.mktemp("gen")`.
- **C4 hand-rolled schema checks:** the `check-jsonschema --schemafile schema.json` pre-commit hook and `jsonschema validate` in CI, not `assert REQUIRED <= doc.keys()` per file.
- **C5 engines cross-checked:** no test that runs `jsonschema` and `fastjsonschema` (or ajv) over every fixture and compares them.
- **C6 wall clock:** pytest-timeout (`timeout = 60` under `[tool.pytest.ini_options]`) as the hang guard; no `time.monotonic()` asserts; speed goes to pytest-codspeed.
- **C7 build in a test:** build once in CI (`uv build`, or the binary's own build) and export `TOOL_BIN`; a session fixture reads `os.environ["TOOL_BIN"]` and fails without it.
- **C8 parametrize explosion:** one `pytest.param` per class; mark the rest `pytest.param(..., marks=pytest.mark.nightly)` and run PRs with `-m "not nightly"`.
- **C9 kill at every boundary:** one case per boundary class; the full matrix under `pytest.mark.nightly`.
- **C10 silent skip:** `pytest.fail("origin/main missing: check out with fetch-depth 0")`, not `pytest.skip`; or `@pytest.mark.xfail(strict=True, reason="...")`. Run CI with `-rs`.
- **C11 vacuous after a flip:** start from `replace(DEFAULTS, spelling=True)`; mutmut on the mapping module shows the tests fail with it broken.
- **C12 copied pin:** `importlib.metadata.version("pkg")` or `tomllib` over `pyproject.toml`, never a literal.
- **C13 static proofs:** no `for _ in range(2)` comparison of a pure function, no `ast.parse` over `src/`: import-linter, ruff `TID251`.
- **C14 empty selection:** exit code 5 fails the step; never map it to success (`|| [ $? -eq 5 ]`).
- **C15 subject never runs:** build valid inputs with strategies instead of `assume()`, and assert on the subject's result in each example; `event()` and `--hypothesis-show-statistics` only report.
- **C16 subprocess per test:** call `main(["--json", str(path)])` in process with `capsys`, not `subprocess.run([sys.executable, "-m", "tool", ...])`; keep one entry-point test.
- **C17 config diverges:** run the tests against the shipped build and extras (`uv sync --extra <release extras>`), with the same engine flags, or name the reason in the test.
- **C18 duplicate golden tiers:** one golden runner, pytest over `goldens/` or the CI script, not both.
- **C19 coverage as a test:** `pytest --cov --cov-report=term` in a report job, not a test that asserts a number.
- **C20 profile first:** `py-spy record -o prof.svg -- pytest -k <name>`; `python -X importtime` for start-up.
- **C21 uncaught mutation:** each survivor in `mutmut results` is a coverage gap: add one minimal case.
- **C22 never seen failing:** run the new test before the code exists (`pytest <path>::<name>`) and paste the assertion failure into the PR.
- **C23 passes without the fix:** the `test-challenger` revert check reverses only the target fix's hunks in a disposable worktree and runs `pytest <path>::<name>`: it fails on its assertion. Or mutmut on the fixed module.
- **C24 stale marker:** `@pytest.mark.xfail(strict=True, reason="<bead>: <reason>")` only for a known bug with an open bead; set `xfail_strict = true` under `[tool.pytest.ini_options]`. Remove the marker in the fix.
- **C25 optimisation by the clock:** count the work with `mocker.spy(engine, "match")` and `assert spy.call_count == 33` at a fixed limit.
- **C26 wrong rule passes:** pick inputs the rules split on; flip the comparison once and see the test fail.
- **C27 stale derived artefact:** a pre-commit hook (`language: system`) runs `uv run python -m tools.gen && git diff --exit-code -- <generated paths>`, then requires an empty `git status --porcelain -- <generated paths>`.
