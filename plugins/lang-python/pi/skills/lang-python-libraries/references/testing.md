# Python testing libraries

Choose tools by the behavior under test; `lang-python-testing` and `lang-python-quality` own test and check commands.
See [Python testing practice](../../lang-python-testing/references/practice.md) for idioms and tool selection, and [quality.md](quality.md) for lint, types, audit and docs.
Follow the install policy in `toolchain-languages` `concerns.md`: detect, recommend the install command, and ask before you add a dependency.

Checked 2026-11-16.

## Concerns

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `test-runner` | `pytest`; `--junitxml` for CI; `unittest.mock` for owned boundaries | `uv pip show pytest` · `uv add --dev pytest` | every-pr |
| `assertions` | Built-in: plain `assert` with pytest rewriting, `pytest.approx`, `pytest.raises` | Built-in | every-pr |
| `watch` | `pytest-watcher` (`ptw`) | `uv pip show pytest-watcher` · `uv add --dev pytest-watcher` | on-demand |
| `property` | `hypothesis` | `uv pip show hypothesis` · `uv add --dev hypothesis` | every-pr |
| `fuzz` | `atheris` for parsers and native-extension risk | `uv pip show atheris` · `uv add --dev atheris` | bounded-pr |
| `mutation` | `mutmut` for selected critical code | `uv pip show mutmut` · `uv add --dev mutmut` | diff-pr + scheduled |
| `snapshot` | `syrupy` for external snapshots | `uv pip show syrupy` · `uv add --dev syrupy` | every-pr |
| `concurrency` | `pytest-run-parallel` runs each test in several threads | `uv pip show pytest-run-parallel` · `uv add --dev pytest-run-parallel` | scheduled |
| `coverage` | `coverage` branch coverage through `pytest-cov`; `diff-cover` for changed-line gaps | `uv pip show coverage` · `uv add --dev coverage pytest-cov diff-cover` | every-pr |
| `benchmark` | `pytest-benchmark` | `uv pip show pytest-benchmark` · `uv add --dev pytest-benchmark` | on-demand |
| `flaky-order` | `pytest-randomly` for shuffled order, with the failing seed saved | `uv pip show pytest-randomly` · `uv add --dev pytest-randomly` | scheduled |
| `integration` | `testcontainers` | `uv pip show testcontainers` · `uv add --dev testcontainers` | every-pr |
| `load` | `locust` for Python-authored scenarios | `uv pip show locust` · `uv add --dev locust` | scheduled |

## Language-specific

| Topic | Default | Use instead when | Avoid (why) |
| --- | --- | --- | --- |
| Async tests | `anyio` pytest plugin for AnyIO code | `pytest-asyncio` for asyncio-only code | Competing async plugin auto modes; unsupported backend assumptions |
| Time | `time-machine` | An injected clock where the code already takes one | `freezegun` (slower than time-machine); assuming every native clock is frozen |
| HTTPX mocking | `respx` | `pytest-httpx` for fixture-oriented tests; actual ASGI app tests for route behavior | Mocked HTTP as proof of proxy, TLS or retry behavior |
| HTTP recording | `pytest-recording` with `vcrpy` | Explicit mocks for narrow unit tests | Unredacted secrets or PII in cassettes; replay is not live integration coverage |
| Factories | Plain functions with fresh deterministic defaults | `polyfactory` for typed models; `factory_boy` for ORM relationships | Random important fields without explicit values |
| AWS tests | `moto` and SDK stubs for fast tests | DynamoDB Local, SAM local, LocalStack or isolated cloud tests as appropriate | Emulator success mistaken for production concurrency, IAM or service semantics |
| Telemetry | `opentelemetry-sdk` in-memory exporter and readers | Export-pipeline integration tests for deployment behavior | Asserting random trace IDs or timestamps; SDK globals shared between tests |

## Rules

- Golden-path defaults: pytest-xdist and `UV_COMPILE_BYTECODE=1` in CI, pytest-randomly, pytest-socket on unit tiers, pytest-timeout as the hang guard, time-machine, inline-snapshot and syrupy, and a `wait_until` helper instead of readiness sleeps. Assert on structured output (`--json`) or snapshots, not parsed stdout. Details: [practice.md](../../lang-python-testing/references/practice.md), "Golden-path defaults"; where each runs in CI: the `ci-github-actions` skill's `references/tests-in-ci.md`.
- Keep tests deterministic, own fixtures and resources, and test real storage and protocol boundaries when those semantics matter.
- Assert contracts, state changes and failures; make retries, cancellation, timeouts, tenant authorization and duplicate delivery visible in the suite.
- Review snapshots and cassettes and redact before committing. Shard deterministically, record first-attempt failures, and use retries diagnostically rather than to erase failures.
- Run bounded fuzz smoke in CI and longer campaigns on a schedule. Preserve failing seeds; quarantine needs an owner and expiry.
- Memory safety has no row here: Python is managed. For native extensions see the `memory-safety` row in [quality.md](quality.md).

## Sources

- [pytest](https://docs.pytest.org/), [AnyIO tests](https://anyio.readthedocs.io/en/stable/testing.html), [Hypothesis](https://hypothesis.readthedocs.io/), [hypothesis-jsonschema](https://github.com/python-jsonschema/hypothesis-jsonschema)
- [time-machine comparison](https://time-machine.readthedocs.io/en/latest/comparison.html), [Syrupy](https://github.com/syrupy-project/syrupy), [inline-snapshot](https://15r10nk.github.io/inline-snapshot/)
- [RESPX](https://github.com/lundberg/respx), [pytest-httpx](https://github.com/Colin-b/pytest_httpx), [recording](https://github.com/kiwicom/pytest-recording), [VCR](https://github.com/kevin1024/vcrpy)
- [Polyfactory](https://github.com/litestar-org/polyfactory), [Testcontainers](https://github.com/testcontainers/testcontainers-python), [AWS testing](https://docs.aws.amazon.com/lambda/latest/dg/testing-guide.html)
- [Pact](https://pact-foundation.github.io/pact-python/), [Locust](https://docs.locust.io/), [pytest-run-parallel](https://github.com/Quansight-Labs/pytest-run-parallel)
- [mutmut](https://github.com/boxed/mutmut), [cosmic-ray](https://github.com/sixty-north/cosmic-ray), [Atheris](https://github.com/google/atheris), [OSS-Fuzz Python](https://google.github.io/oss-fuzz/getting-started/new-project-guide/python-lang/), [ClusterFuzzLite](https://google.github.io/clusterfuzzlite/)
- [benchmarks](https://pytest-benchmark.readthedocs.io/), [Coverage](https://github.com/coveragepy/coveragepy), [diff-cover](https://github.com/Bachmann1234/diff_cover), [Package version registry](https://pypi.org/)
