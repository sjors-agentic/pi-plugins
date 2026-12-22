# Taskfile

One task surface for humans, hooks, worktrunk and CI, run by [Task](https://taskfile.dev)
(go-task). Keep the root `Taskfile.yml` small and put per-layer tasks in
`taskfiles/<layer>.yml`, included with `flatten: true` and `optional: true` (a missing file
then breaks only its own tasks), or in the root file for a small project. Every tool a task
invokes must be pinned in `mise.toml` (or `.mise/conf.d/<layer>.toml`), including `task`
itself (`task = "3.55.0"`, exact, never `latest`), `prek`, `jq` and linters. Start the file
with `version: '3.55'`, give every task a `desc`, and make `default` run `task --list-all`.
Task 3.55.0 refuses a root `version: '3'` that includes a `'3.55'` file ("Taskfiles versions
should match"), and the shared Taskfiles declare `'3.55'`, so use it in the root and in every
file of the project.

A project in the sjors-agentic estate includes the shared Taskfiles of `ci-workflows` by
release tag (`?ref=vX.Y.Z`, `flatten: true`; its `docs/taskfiles.md`) and writes only its own
tasks. The including Taskfile sets `vars: LANGS: <space-separated languages>` and includes one
shared file per listed language. With `LANGS` unset, the shared `check`, `test` and `ci` run
nothing and exit 0, so a missing value passes silently. A caller of the shared `lint.yml` that
uses these remote includes sets `task-required: true` (from v3.5.0), so a Taskfile that fails
to load fails the job instead of falling back to the built-in checks.

The shared `check` runs only `check-<lang>` for each word in `LANGS`; the all-file hooks are
the shared `lint`. To make `check` the aggregate this guide describes (hooks, then each
language gate), exclude the shared `check` and `ci` from the include and define both locally;
a top-level task with a flattened task's name is a `Found multiple tasks` error:

```yaml
version: '3.55'
vars:
  LANGS: rust python
includes:
  ci:
    taskfile: https://github.com/sjors-agentic/ci-workflows.git//taskfiles/ci.yml?ref=vX.Y.Z
    flatten: true
    excludes: [check, ci]
tasks:
  check:
    desc: Hooks on all files, then each language gate.
    cmds:
      - task: lint
      - for: {var: LANGS}
        task: 'check-{{.ITEM}}'
  ci:
    desc: What CI runs, in order.
    cmds:
      - task: check
      - task: test
```

Excluding `ci` as well keeps the shared `ci` (`lint`, `check`, `test`) from running the hooks
twice. Probed on Task 3.55.0 with local includes.

Task runs commands in its built-in shell interpreter, not bash. Use no bash 4 features
(macOS ships bash 3.2: no `mapfile`), and call a script or `bash -c` for bash-only syntax.
Start a multi-line command with `set -euo pipefail`.

## Values and arguments

- **A safety value goes inline in the command**, not in `env:`, not behind
  `{{.NAME | default "x"}}` and not as a `NAME=value` argument. An inherited variable of the
  same name beats an `env:` entry, and `{{.NAME}}` reads the environment when the Taskfile
  does not define `NAME`, so an inherited `CONFIRM=yes`, bind address or AWS profile would
  replace the default. Write `BIND=127.0.0.1 cmd`, or `--confirm` as a literal flag, in the
  command itself. This covers anything that spends money, deploys, binds a network address or
  picks an account.
- **A parameter is a raw argument after `--`** (`task deploy -- <ref>`, `{{.CLI_ARGS}}`), never
  a `NAME=value` variable. Parse it inside the command (`set -- {{.CLI_ARGS}}`), default it
  there (`"${1:-main}"`), and exit 2 with a usage line on surplus arguments, before any side
  effect. A task that takes no argument rejects any.
- **A task reached by more than one path** (`check` through `test` and again by name) sets
  `run: once`, so its dependency runs one time.
- **A nested `task` call** that must pass its exit code through (a lint's exit 2 for an
  incomplete run) is `task -x <name>`; plain `task <name>` turns a failure into exit 201.

## Aggregates

| Task | Behaviour |
| --- | --- |
| `setup` | fresh clone: `mise trust --yes`, `mise install --yes`, per-language install tasks, hook install (`prek install --git-dir "$(git rev-parse --absolute-git-dir)"`), capability installs |
| `setup-worktree` | the shorter list for a linked worktree after copied caches: trust, per-language install (cheap refresh), hook install (a worktree's git dir differs, so shims must be installed per worktree), capability installs |
| `check` | no formatter or lint fixer in write mode; the baseline hygiene hooks may rewrite (see Fixer hooks): hooks on all files, then each language gate and each capability gate present. With the shared Taskfiles, define it locally as above; the shared `check` has no hooks |
| `each` | one phase across every language, named after `--` (`task each -- lint`: `fmt`, `lint`, `test`, `types`, `cov`) |
| `fmt` | the writers |
| `dev` / `run` | only if the project serves or runs something |

When mise scopes matter, `mise install` with a global config installs the developer's whole
collection; install the project's tools only (point `MISE_GLOBAL_CONFIG_FILE` at an empty
file for that one command).

## Fixer hooks in `check`

`check` runs the prek hooks on all files, and the baseline hygiene hooks (trailing-whitespace,
end-of-file-fixer, mixed-line-ending) fix files as well as report them. On a local run they may
rewrite files and exit non-zero; that is expected, so review the diff and rerun the gate until
it passes. CI runs the same hooks and fails on any change, so commit what they rewrote. Do not
claim `check` "only checks" or skip these hooks to keep it read-only.

Formatters and safe lint fixes (`cargo fmt`, `ruff format`, `ruff check --fix`, `gofmt -w`,
`biome check --write`) stay in `task fmt`. Never let `check` run a formatter in write mode; it
uses the `fmt-check` form instead.

## Per-language tasks (names `<lang>-<phase>`)

| Lang | fmt / fmt-check | lint | types | test | coverage | dependency and security |
| --- | --- | --- | --- | --- | --- | --- |
| Rust | `cargo fmt --all` / `--check` | `cargo clippy --all-targets --all-features -- -D warnings` | (clippy) | `cargo nextest run --all-features --no-tests=pass` | `cargo llvm-cov nextest --all-features --no-tests=pass --lcov --output-path lcov.info` | `cargo deny check`, `cargo machete`; install `cargo fetch --locked` |
| Python | `uv run ruff format .` / `--check` | `uv run ruff check .` | `uv run pyright` | `uv run pytest` | `uv run pytest --cov --cov-report=term-missing --cov-report=lcov` | `uv run deptry .`; matrix `uv run nox`; install `uv sync --frozen` |
| Go | `gofmt -w` / `golangci-lint fmt --diff` | `golangci-lint run ./...` | (vet/staticcheck in lint) | `go test -race ./...` | `go test -race -coverprofile=coverage.out -covermode=atomic ./...` then `go tool cover -func=coverage.out` | `go tool govulncheck ./...`, `go mod tidy -diff`; install `go mod download` |
| TypeScript | `bunx biome check --write .` / `biome check .` (or selected formatter) | Selected Biome 2, ESLint 10 or optional Oxlint stack (`typescript.md`), not mandatory Oxlint | `bunx tsc --noEmit` | `bun test` or `vitest run` | `vitest run --coverage` or `bun test --coverage` | Knip 6 (`bunx knip`); install `bun install --frozen-lockfile` |

## Depth tasks (not part of `check`)

Each task maps to a Run token from `toolchain-languages` (`references/concerns.md`). Each
language's tool is the Default in its concerns table; use the project's existing tool if it
has one. Tools are detected and installed under the install policy there (ask first); the
tasks never install anything. Add only the tasks whose concern the project has chosen.

| Task | Run token | Behaviour |
| --- | --- | --- |
| `mutate-diff` | diff-pr | mutate the combined impact targets (the changed source plus the source mapped from changed, added or deleted tests; `tests-in-ci.md`, "Impact targets"); report survivors, never gate |
| `mutate` | release | full or sharded mutation run, uncached, in the release-candidate gate only |
| `fuzz-smoke` | bounded-pr | each target for about 60 seconds, corpus and crashers kept |
| `fuzz` | scheduled | long campaign; time is a variable (`task fuzz -- 3600`) |
| `api-break` | every-pr + release | libraries only; compare against the last release or `origin/main` |
| `docs` | every-pr | build the API reference with warnings as errors |
| `flaky` | scheduled | shuffled order and repeated runs; print the seed |

| Lang | mutate-diff / mutate | fuzz-smoke / fuzz | api-break | docs | flaky |
| --- | --- | --- | --- | --- | --- |
| Rust | `git diff -U0 origin/main...HEAD > git.diff; cargo mutants --in-place --in-diff git.diff`, then `cargo mutants --in-place --file <each mapped source>` / `cargo mutants --in-place` (CI: `--shard k/n`) | `cargo bolero test <target> -T 60s` / same with a longer `-T` | `cargo semver-checks` | `RUSTDOCFLAGS="-D warnings" cargo doc --no-deps` | `cargo nextest run --stress-count 20`; `cargo +nightly test -- -Z unstable-options --shuffle` |
| Go | `go tool gremlins unleash --diff origin/main`, then `go tool gremlins unleash <package dir of each mapped source>` / `go tool gremlins unleash` | `go test -run='^$' -fuzz=<Fuzz> -fuzztime=60s <pkg>` / longer `-fuzztime` (one `-fuzz` target per run) | `go tool go-apidiff origin/main` | `go vet ./...` and `go doc` checks via lint (`godoclint`) | `go test -shuffle=on -count=5 ./...` |
| Python | `uv run --locked mutmut run` with `paths_to_mutate` set to the existing targets / on all selected modules | `uv run --locked python fuzz/<target>.py -max_total_time=60 corpus/` (Atheris) / longer | `uv run --locked griffe check <pkg> --against <last-tag>` | `uv run --locked sphinx-build -W docs docs/_build` | `uv run --locked pytest -p randomly` (note the printed seed); `pytest --count=10` with `pytest-repeat` |
| TypeScript | `bunx stryker run --incremental --mutate '<existing targets>'` / `bunx stryker run` (uncached: no `--incremental`) | Jazzer.js: `npx jazzer fuzz/<target> --sync -- -max_total_time=60` (Node) / longer | `attw --pack .`, `publint`, `api-extractor run` | `typedoc` | `vitest run --sequence.shuffle --repeats=5` or `bun test --randomize` |
| Shell | forced-fault loop over the changed scripts, bats under `timeout` | N/A | `bats` CLI contract tests | `shdoc` | `bats --jobs 4 tests/` repeated; use `BATS_TEST_TMPDIR` |
| Terraform | N/A | N/A | contract test on module outputs | `terraform-docs` | N/A |
| CDK | N/A | N/A | `jsii-diff` (construct libraries only) | `jsii-docgen` (construct libraries only) | N/A |

Shell gate: `shellcheck -x`, `shfmt -d -ln bash`, `bats tests/`; coverage `kcov` in Linux CI.
Terraform gate: `terraform fmt -check -recursive`, `terraform init -backend=false` then
`terraform validate`, `tflint`, `terraform test`, `checkov -d .`, `terraform-docs`; plan and
drift are CI (`ci-hooks.md`). CDK gate: `cdk synth` (with `cdk-nag`), template assertions,
`cfn-lint cdk.out/*.template.json`; `cdk diff --fail-on=broadening` is the CI plan check.

In the mutation row, `<each mapped source>`, `<package dir of each mapped source>` and `<existing targets>` come from the combined impact target list, filtered to files that exist at HEAD at invocation.

Mutation, fuzz and flaky tasks are depth checks: a failure reports and never blocks a pull request; mutation and repeat runs follow `ci-hooks.md`.

Capability gates join `check`: `api` (`api-lint`, `api-breaking`), `i18n`, `a11y`,
`aws-cdk` (synth, `cdk-nag`; `cdk diff` in CI). Add `deadcode`, `audit` and `sbom` tasks only for configured scanners
and release needs; use the language picks and `ci-hooks.md`, not mandatory duplicate scans.
Python check tasks use `uv run --locked`; keep fixing separate. Docs checks: `python-docs` style advisory tasks (`ruff check --select D
--exit-zero`) never fail the gate. A formatter or safe lint fix does not belong in `check` (see Fixer hooks).
Dependency bumps are the Renovate or Dependabot job; do not look up latest versions during
setup beyond picking current stable.
