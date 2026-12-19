# Shell testing and quality concerns

Checked 2026-11-16.

Rows follow the spec in
[concerns.md](../../toolchain-languages/references/concerns.md). Shared tools are in
[shared-tools.md](../../toolchain-languages/references/shared-tools.md).

## Concerns

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `test-runner` | `bats` (bats-core with bats-support, bats-assert, bats-file) | `bats --version` · `mise use bats` | every-pr |
| `assertions` | Built-in: `bats-assert` 2.2.4 with `bats-support` (`assert_output`, `assert_success`, `assert_line`) | `bats --version` · `mise use bats` | every-pr |
| `watch` | `watchexec` | `watchexec --version` · `mise use watchexec` | on-demand |
| `property` | No maintained tool: seeded `$RANDOM` table tests that print the seed on failure | - | - |
| `mutation` | No maintained tool: a forced-fault loop that flips `-eq`/`-ne`, and-or operators, exit codes or deletes a statement, runs the bats suite under `timeout`, then restores the file with git | - | diff-pr + scheduled |
| `snapshot` | `bats` with `diff` against `fixtures/*.expected` | `bats --version` · `mise use bats` | every-pr |
| `coverage` | `kcov` | `kcov --version` · `brew install kcov` | every-pr |
| `benchmark` | `hyperfine` | `hyperfine --version` · `mise use hyperfine` | on-demand |
| `flaky-order` | `bats` with `--jobs` and repeated runs | `bats --version` · `mise use bats` | scheduled |
| `integration` | `bats` with real binaries in `BATS_TEST_TMPDIR` | `bats --version` · `mise use bats` | every-pr |
| `lint` | `shellcheck` with `-x --severity=style` and the named optional checks `check-extra-masked-returns`, `check-set-e-suppressed`, `check-unassigned-uppercase`, `deprecate-which`, `quote-safe-variables` | `shellcheck --version` · `brew install shellcheck` | every-pr |
| `format` | `shfmt` with `-d -ln bash` | `shfmt --version` · `mise use shfmt` | every-pr |
| `sast` | `shellcheck` | `shellcheck --version` · `brew install shellcheck` | every-pr |
| `dead-code` | `shellcheck` for SC2034 (unused variable) and SC2329 (function never invoked) | `shellcheck --version` · `brew install shellcheck` | every-pr |
| `complexity` | No maintained tool: review any function over about 40 lines or with deep nesting | - | - |
| `api-break` | `bats` CLI contract tests that pin flags, exit codes and stdout | `bats --version` · `mise use bats` | every-pr |
| `docs` | `shdoc` plus a `--help` usage text in every script | `command -v shdoc` · `git clone https://github.com/reconquest/shdoc && make -C shdoc install` | every-pr |

## Language-specific

| Topic | Tool | Note |
| --- | --- | --- |
| Command mocks | PATH stub directory | Put stub executables first on `PATH` inside `BATS_TEST_TMPDIR` |
| zsh scripts | `zsh -n` and `zsh script` from bats | Bats runs Bash; ShellCheck and shfmt do not read zsh |
| Hostile inputs | bats table tests | Cover spaces, newlines, a leading `-`, globs, empty, long and invalid UTF-8 values |
