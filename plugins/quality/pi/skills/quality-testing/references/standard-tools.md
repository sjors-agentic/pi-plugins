# Standard tools before custom checkers

Read before you write test logic, a script, a binary or a utility of your own, or when a
static check could replace a test. Examples: an AST walker, a regex scanner, a test that
parses YAML, a custom harness.

If a standard tool covers the check, use it and write no custom checker. Use it even
when it is a little less exact. A custom checker needs a stated reason the tool can't do
it, in its header or the pull request. Replace a custom checker rule by rule, and keep
each rule's protection.

| Concern | Standard tool | Use it like | Replaces |
| --- | --- | --- | --- |
| Python import and layer rules | import-linter | Run `lint-imports` with a `layers` or `forbidden` contract under `[tool.importlinter]` in `pyproject.toml` | AST-walking tests over `rglob("*.py")` |
| JS and TS import bans | ESLint `no-restricted-imports`, biome `noRestrictedImports`, dependency-cruiser | Biome: `linter.rules.style.noRestrictedImports` with `options.paths` in `biome.json`. Layers: `depcruise src` with `forbidden` rules | Tests that `readFileSync` the source tree and match imports |
| Code patterns | ast-grep or Semgrep | `ast-grep scan` over rules in `rules/`, with their cases in `ast-grep test`. Or `semgrep --config .semgrep/` | Regex scanners over source, pytest suites that drive ast-grep rules |
| Forbidden strings or commands | ruff `TID251`, or a pre-commit or prek `pygrep` hook | A Python API: `[tool.ruff.lint.flake8-tidy-imports.banned-api]`. Any text: a local hook with `language: pygrep` and `entry: '--no-verify\|rm -rf\|tsp install'` | Tests that read every file and search for a string |
| Workflow policy | actionlint plus zizmor | `actionlint`, then `zizmor --persona=auditor .github/workflows`. The auditor persona adds audits such as `secrets-outside-env`. Rule settings go in `zizmor.yml` | pytest suites that parse workflow YAML for permissions, secrets or pins |
| Dockerfiles | hadolint | `hadolint Dockerfile`, settings in `.hadolint.yaml` | Tests that read the Dockerfile |
| Doc links | lychee | `lychee --offline '**/*.md'` on pull requests, online on a schedule | Link-walking tests |
| Config schemas | check-jsonschema | `check-jsonschema --schemafile schema.json config/*.yaml`. Known formats: `--builtin-schema` | Per-file schema tests copied for each config |
| Generated files | the generator and git | Regenerate, then `git diff --exit-code` in CI or a hook | Tests that compare generated output field by field |
| Network isolation in tests | pytest-socket | `pytest --disable-socket --allow-unix-socket`. Mark the few tests that need a socket with `@pytest.mark.enable_socket` | `sys.addaudithook` detectors, user-namespace sandboxes |
| Time | freezegun or time-machine, or an injected clock | `@time_machine.travel("2026-01-01", tick=False)`. `vi.useFakeTimers()`. `tokio::time::pause()`. A `clock` parameter | Sleeps and elapsed-time asserts |
| Readiness in e2e | Playwright web-first assertions | `await expect(page.getByRole("status")).toHaveText("Saved")` | `page.waitForTimeout(500)` |
| Property tests | hypothesis or proptest | `@given(st.lists(st.integers()))`. `proptest! { #[test] fn f(x in 0..100u32) { … } }`. Fix the seed in gating runs | Exhaustive input matrices, hand-written random walks |
| Snapshots | syrupy or insta | syrupy: `assert result == snapshot`, updated with `pytest --snapshot-update`. insta: `insta::assert_snapshot!(out)`, reviewed with `cargo insta review` | Hand-kept expectation tables, pinned counts |
| Mutation testing | mutmut, cargo-mutants or Stryker | `cargo mutants --in-diff pr.diff`. `mutmut run`. `npx stryker run` | Hand-made fault injection as the default evidence |
| Fuzzing | cargo-fuzz, atheris | `cargo fuzz run parse -- -max_total_time=60`, with the corpus cached between runs and shrunk by `cargo fuzz cmin`. Python: `atheris.Setup(sys.argv, test_one_input)` | Hand-rolled random-input loops |
| Parallel tests | pytest-xdist, cargo-nextest | `pytest -n auto`. `cargo nextest run`. Shard balance: `pytest-split --store-durations` | Shard scripts, duration files kept by hand |
| Flakiness | pytest-rerunfailures (stopgap only), pytest-randomly, pytest-repeat | A stopgap: `@pytest.mark.flaky(reruns=1)` on one known flaky test with a bead. Order: pytest-randomly, which shuffles and prints its seed. A new test: `pytest --count=50` | Home-made shuffle plugins and retry loops |
| Rust dependencies and licences | cargo-deny | `cargo deny check` with `[licenses]` and `[bans]` in `deny.toml` | Tests that parse `Cargo.lock` |
| Release provenance | GitHub attestations | An `actions/attest-build-provenance` step with `subject-path: dist/*`. Check with `gh attestation verify` | A 1,000-line provenance script that polls the API |

The language's concerns table (through the `toolchain-languages` skill's
`references/concerns.md`) lists the tool for each concern per language.
