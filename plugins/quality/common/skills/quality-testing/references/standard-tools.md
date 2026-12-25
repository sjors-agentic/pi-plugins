# Golden-path tools before custom checkers

Read before you write test logic, a script, a binary or a utility of your own, or when a
static check could replace a test. Examples: an AST walker, a regex scanner, a test that
parses YAML, a custom harness.

## The rule

- If a golden-path tool covers a check, use it and write no custom checker, even when the
  tool is a little less exact.
- A custom checker needs a stated reason the tool can't do it, in its header or the pull
  request.
- Replace a custom checker rule by rule. Before you delete it, show the tool failing on
  the cases the old check failed on: add the forbidden import, the unpinned action or
  the bad link, and see the tool fail.
- When you delete a brittle test or check, do not write a new hand-rolled checker in its
  place. Drop it, or use a lint rule from the table. A new test that polices how a doc
  or a test is written is the same defect one level up.
- A hand-written parser for a standard format (TOML, JSON, YAML, a shell receipt) only
  proves that it agrees with its author. Use the standard parser, and test the policy on
  top of it.

Where a check runs in CI, and how the tiers split, is in the `ci-github-actions` skill's
`references/tests-in-ci.md`.

## Golden path

| Concern | Golden path | How | Where it runs | Replaces |
| --- | --- | --- | --- | --- |
| Python import and layer rules | import-linter | `lint-imports`, with `layers` or `forbidden` contracts under `[tool.importlinter]` in `pyproject.toml` | pre-commit and CI | AST-walking tests over `rglob("*.py")` |
| JS and TS import bans | biome `noRestrictedImports`, ESLint `no-restricted-imports`, dependency-cruiser | Biome: `linter.rules.style.noRestrictedImports` with `options.paths` in `biome.json`. Layers: `depcruise src` with `forbidden` rules | pre-commit and CI | Tests that `readFileSync` the source tree and match imports |
| Banned APIs, standard lint rules | ruff rules (`TID251` banned APIs, the flake8-* plugins), biome or ESLint rules, clippy lints | `[tool.ruff.lint.flake8-tidy-imports.banned-api]`; `clippy.toml` `disallowed-methods` | pre-commit and CI, when fast | Tests that read every file and search for a call |
| Code patterns | ast-grep, the default | `ast-grep scan` over rules in `rules/`, each with cases run by `ast-grep test`. Any text: a prek or pre-commit hook with `language: pygrep` | pre-commit and CI | Regex scanners over source; pytest suites that drive ast-grep rules |
| Deep scans | semgrep or opengrep | `semgrep --config .semgrep/` or `opengrep scan` | nightly or pre-release only | Per-PR data-flow scans |
| Semantic SAST | CodeQL | `github/codeql-action`, pinned by SHA | nightly and on main releases (not release candidates); never per pull request or in the merge queue | none |
| Workflow policy | actionlint plus zizmor | `actionlint`, then `zizmor --persona=auditor .github/workflows`. The pedantic and auditor personas add audits such as `secrets-outside-env`; rule settings go in `.github/zizmor.yml` | pre-commit and CI | pytest suites that parse workflow YAML for permissions, secrets or pins |
| `curl` and download patterns in workflows | an ast-grep rule | First check whether the check is needed at all. If it is: one ast-grep rule over `run:` blocks | pre-commit and CI | Tests that grep workflows for `curl \| sh` |
| Shell scripts | shellcheck plus shfmt | `shellcheck` on `*.sh` and shebang scripts; `shfmt -d` | pre-commit and CI | `bash -n` as the only check; tests for quoting bugs |
| Spelling | typos | `typos`, words in `_typos.toml` | pre-commit and CI | Word-list tests |
| Config schemas | Sourcemeta `jsonschema` in CI, check-jsonschema as the pre-commit hook | CI: `jsonschema validate schema.json config.json`. Hook: `check-jsonschema --schemafile schema.json`, or `--builtin-schema` for known formats | pre-commit and CI | Per-file schema tests copied for each config |
| Container files | hadolint | `hadolint Dockerfile`. Each repository keeps one baseline `.hadolint.yaml` (`failure-threshold`, `trustedRegistries`, the ignored rules with a reason). hadolint reads only the first config it finds; keep no sync machinery | pre-commit and CI | Tests that read the Dockerfile |
| Markdown | markdownlint-cli2; marksman in the editor only | `markdownlint-cli2 '**/*.md'` with `.markdownlint-cli2.jsonc` | pre-commit and CI | Tests that check headings or list style |
| Doc links and anchors | lychee | `lychee --offline '**/*.md'` on pull requests; online with `--cache` on a schedule | CI (offline on PRs, online nightly) | Link-walking tests; `file:line` citation tests |
| Generated files | the generator and git | Regenerate, then `git diff --exit-code -- <paths>` and an empty `git status --porcelain -- <paths>` | pre-commit and CI | Tests that compare generated output field by field |
| Release provenance | GitHub attestations | An `actions/attest-build-provenance` step with `subject-path: dist/*`; check with `gh attestation verify` | release job | A provenance script that polls the API |
| Rust dependencies and licences | cargo-deny | `cargo deny check` with `[licenses]` and `[bans]` in `deny.toml` | CI | Tests that parse `Cargo.lock` |
| Network isolation | pytest-socket | `pytest --disable-socket --allow-unix-socket`; mark the few tests that need a socket with `@pytest.mark.enable_socket` | every test run | `sys.addaudithook` detectors, user-namespace sandboxes |
| Inventory tests (checks, codes, tools, commands, providers, routes) | the registry the code reads | Parametrize the cases from the registry: `@pytest.mark.parametrize("check", CHECKS)`, Vitest `test.each(CHECKS)`. Assert invariants per item, such as "the registry declares every emitted code". Never a snapshot or literal of the whole registry ([bad-tests.md](bad-tests.md), "A list of everything") | every test run | Hand-kept expectation tables, pinned counts, snapshots of a whole inventory |
| Rendered or serialized output (report formats, CLI and error text, generated code) | snapshots: syrupy or inline-snapshot (Python), insta (Rust), Vitest snapshots (TS), Go `-update` with `testdata/` | syrupy: `assert result == snapshot`, `pytest --snapshot-update`. inline-snapshot: `assert x == snapshot()`, `pytest --inline-snapshot=fix`. insta: `insta::assert_json_snapshot!(out)`, `cargo insta review`. Vitest: inside an `async` test, `await expect(x).toMatchFileSnapshot("./golden/out.txt")` (it returns a Promise) for golden or file outputs; `expect(x).toMatchInlineSnapshot()` (synchronous) for small values. Go: a `-update` flag over `testdata/*.golden`. A test that silently creates a missing golden file is a finding | every test run | Hand-rolled `UPDATE_GOLDEN` / `BLESS` flags |
| CLI output | the CLI's `--json` mode, then snapbox or trycmd (Rust) and assert_cmd | Assert on the parsed JSON envelope, or `snapbox` `stdout_eq(file![..])`; trycmd case files for flag matrices | every test run | Parsing human output line by line |
| Timing and readiness | an injected clock or time-machine; counted-work asserts; Playwright web-first assertions; Go `testing/synctest` | First check whether the timing test is needed at all, and whether it is over-engineered. `@time_machine.travel("2026-01-01", tick=False)`, `vi.useFakeTimers()`, `tokio::time::pause()`, `await expect(page.getByRole("status")).toHaveText("Saved")` | every test run | Sleeps, `page.waitForTimeout(500)`, elapsed-time asserts |
| Hang guards | the runner's timeout | nextest `slow-timeout = { period = "30s", terminate-after = 4 }`; pytest-timeout; Vitest `testTimeout` | every test run | Per-test wall-clock ceilings |
| Test binaries | one build per CI job | `cargo build --examples`; `cargo nextest archive --archive-file tests.tar.zst`, then `cargo nextest run --archive-file tests.tar.zst` | CI | `cargo build` or `go build` inside a test body |
| Empty selections | the runner's own failure | pytest exit code 5 is a failure; `cargo nextest run --no-tests=fail`; no `--passWithNoTests` | every gated run | A test that counts the selected tests |
| Property tests | hypothesis, proptest, fast-check, rapid | `@given(st.text())`; `proptest! { … }`; `test.prop([fc.string()])` with `@fast-check/vitest`; `rapid.Check`. Fix the seed in gating runs. Case count: the PR run is small and bounded (proptest `ProptestConfig::with_cases` or `PROPTEST_CASES`; hypothesis profile `ci` with 25 examples and `derandomize`; fast-check `numRuns` from `FC_RUNS`; rapid `-rapid.checks`), each test at 10 ms or less, and a `nightly` profile raises it. Rust: bolero for new byte or parser properties, proptest for rich structured strategies and existing suites | every test run | Exhaustive input matrices, hand-written random walks |
| Mutation testing | Stryker (JS/TS), cargo-mutants (Rust), mutmut (Python), gremlins (Go) | Target list = the combined impact targets (`ci-github-actions` skill, `references/tests-in-ci.md`, "Impact targets"). `cargo mutants --in-diff pr.diff` and `cargo mutants --file <covered>`; `mutmut run` with `paths_to_mutate` set to the target list; `npx stryker run --incremental --mutate '<target globs>'` | report-only on pull requests (no gate; a gate is a future owner decision, not enabled); full run in the release-candidate gate only, never nightly | Hand-made fault injection as the default evidence |
| Fuzzing | bolero (Rust), Jazzer.js (TS), atheris, Go native fuzzing. cargo-fuzz is the legacy engine: convert existing targets to bolero | Rust: `cargo bolero test parse::fuzz -T 60s`, corpus cached and reduced with `cargo bolero reduce`; `cargo test` replays the corpus. Go: `go test -fuzz=FuzzParse`. TS: `npx jazzer target.js corpus/ -- -max_total_time=60`. Convert a legacy cargo-fuzz target to bolero so its seeds replay in `cargo test` on PRs. Commit the bolero corpus seeds and Go `testdata/fuzz` seeds. Delete a fuzz target only when a property test has equivalent input coverage (an unbounded generator over the same input space), the same checks (every call the target makes, for example `deserialize`) and corpus replay; otherwise convert it to bolero | heavy tier: nightly or path-triggered | Hand-rolled random-input loops |
| Parallel tests | pytest-xdist, cargo-nextest | `pytest -n auto`; `cargo nextest run`; shard balance with `pytest-split --store-durations` | every test run | Shard scripts, duration files kept by hand |
| Order and flakes | pytest-randomly, pytest-repeat, nextest `--stress-count`, Playwright `--repeat-each`, pytest-rerunfailures (stopgap only) | pytest-randomly shuffles and prints its seed. Flake check for a new test: `pytest --count=N` over the changed and new tests, in the nightly or weekly lane only. It never blocks a pull request; a failure files a bead. Stopgap: `@pytest.mark.flaky(reruns=1)` on one known flaky test with a bead | every run (order); nightly or weekly (repeat) | Home-made shuffle plugins and retry loops |
| Diff coverage | diff-cover | `diff-cover coverage.xml --compare-branch=origin/main --fail-under=80` | pull requests, report first | Gates on the project's total coverage |
| Benchmarks | CodSpeed simulation mode (instruction counts), report-only; criterion, pytest-benchmark, Go `testing.B`, hyperfine for reports | `CodSpeedHQ/action` with `mode: simulation`. Walltime in any repository, with no spend guard; a one-line comment on why the benchmark needs walltime is optional | a benchmark job on push to main (baseline), pull requests, nightly and the release-candidate gate; never `merge_group`. A hard gate (a `ci-gate` job on the CodSpeed check) is deferred | Wall-clock asserts in unit tests |

The language's concerns table (through the `toolchain-languages` skill's
`references/concerns.md`) lists the tool for each concern per language.
