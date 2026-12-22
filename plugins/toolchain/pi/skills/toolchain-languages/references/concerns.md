# Testing and quality concerns

Checked 2026-11-16.

Every language fills the concerns below, in this order, in its own `## Concerns` table.
A language leaves a row out when its kind allows N/A for the concern or a tool in
[shared-tools.md](shared-tools.md) covers it. `bun run concerns` (`scripts/check-concerns.ts`)
fails a table that misses another concern, uses a marker this page does not define, or skips
a required run. Read this page when you add a language, change a language's tool choice, or
need to know which check a project is missing.

## How to use a language's table

1. Load the language's files from [Languages](#languages). Read the row for the concern.
2. Keep the project's existing tool for the concern unless the task is a migration. Use the
   row's Default otherwise.
3. Before you run a tool, follow the [install policy](#install-policy).
4. Run each concern at the times in its Run cell. A concern you could not run is reported as
   not run, with the reason, never as a pass.

## Install policy

Detect a tool with the row's Detect/install command, which never installs. When the tool is missing, ask before you install it, preferring a project dev dependency, then `mise.toml`, then the system package manager. Record the version you used; report a declined or unavailable tool as a gap.

## Concerns

| Id | Name | Group | Definition | N/A allowed for | Run must include |
| --- | --- | --- | --- | --- | --- |
| `test-runner` | Test runner | testing | Runs, isolates, filters and reports tests, with JUnit output for CI | none | every-pr |
| `assertions` | Assertions | testing | The runner's built-in assertions plus at most one diff or matcher helper | none | every-pr |
| `watch` | Watch and test selection | testing | The red-green loop tool and affected-test selection, for local TDD | iac | on-demand |
| `property` | Property tests | testing | Checks invariants over generated inputs, with shrinking and saved failing seeds | shell, iac | - |
| `fuzz` | Fuzzing | testing | Coverage-guided fuzzing of parsers and untrusted input, with a kept corpus | shell, iac | bounded-pr |
| `fuzz-continuous` | Continuous fuzzing | testing | Long fuzz campaigns that run outside the PR | shell, iac | scheduled |
| `mutation` | Mutation | testing | Changes the code on purpose and checks that a test fails | shell, iac | diff-pr + scheduled |
| `snapshot` | Snapshots and golden files | testing | Reviewed output fixtures compared on every run | shell | - |
| `component` | Component tests | testing | A UI unit rendered in isolation in a real browser or DOM | managed, native, shell, iac | every-pr |
| `concurrency` | Concurrency and races | testing | Race detectors and schedule exploration | shell, iac | - |
| `coverage` | Coverage | testing | Line, branch and changed-line coverage, read for gaps, not as a target | iac | every-pr |
| `benchmark` | Benchmarks | testing | Repeatable performance comparisons | iac | - |
| `flaky-order` | Flaky tests and test order | testing | Shuffled order, repeated runs and quarantine with an owner | iac | scheduled |
| `integration` | Integration | testing | Tests against real dependencies: databases, brokers, real cloud resources | none | - |
| `contract` | Contracts | testing | Consumer and provider agreements between independently deployed services | shell, iac | every-pr |
| `api-schema` | API schema checks | testing | Tests generated from an API schema, run against a running server | shell, iac | - |
| `load` | Load | testing | Throughput and latency under load | shell, iac | scheduled |
| `lint` | Lint | quality | The language's linter, with the project's rule set | none | every-pr |
| `format` | Format | quality | One formatter, checked in CI and applied on edit | none | every-pr |
| `types` | Types and static analysis | quality | Type checks and compiler-level static analysis | shell | every-pr |
| `sast` | Security static analysis | quality | Security rules over source code | none | - |
| `memory-safety` | Memory safety and undefined behaviour | quality | Sanitizers, interpreters and checkers for memory errors and undefined behaviour | managed, shell, iac | - |
| `dep-audit` | Dependency audit | quality | Known vulnerabilities in resolved dependencies | shell | every-pr + scheduled |
| `dead-code` | Dead code | quality | Unreachable or unused code across the project | none | - |
| `unused-deps` | Unused dependencies | quality | Declared dependencies that nothing imports | shell | - |
| `complexity` | Complexity | quality | Cognitive and cyclomatic complexity per function, gated against a baseline | iac | - |
| `duplication` | Duplication | quality | Copied code blocks | none | - |
| `api-break` | Public API breaks | quality | Breaking changes to a published library's or module's public interface | shell | every-pr |
| `docs` | Docs generation | quality | API reference generated from source, with doc lint | shell | every-pr |
| `iac-plan` | Plan and change review | iac | The planned infrastructure change, rendered for review on the PR | none | every-pr |
| `iac-drift` | Drift | iac | Differences between the code and the deployed infrastructure | none | scheduled |
| `iac-cost` | Cost | iac | Cost estimate of the planned change | none | - |

Every language fills the testing and quality groups. Only a language of kind `iac` fills
the iac group. A language without a UI component model leaves out `component`.

## Surface concerns

Checks that depend on the product surface, not the language. A project fills them for each
surface it ships, in [surfaces.md](surfaces.md), whatever its language. The N/A column is
`none` here: a surface's N/A choices are in [Surfaces](#surfaces).

| Id | Name | Group | Definition | N/A allowed for | Run must include |
| --- | --- | --- | --- | --- | --- |
| `e2e` | End-to-end | surface | Deterministic whole-flow tests through the real UI, API or CLI; smoke on PRs, full matrix scheduled | none | every-pr + scheduled |
| `visual` | Visual regression | surface | Screenshot comparison against reviewed baselines | none | diff-pr |
| `a11y` | Accessibility | surface | Automated rules plus accessibility-tree snapshots | none | every-pr |
| `journey` | Journey validation | surface | Agent-driven validation of human-readable user journeys from the journeys plugin | none | release + on-demand |

## Surfaces

Surfaces file: `plugins/toolchain/common/skills/toolchain-languages/references/surfaces.md`

| Surface | Id | N/A allowed for |
| --- | --- | --- |
| Web UI | `web` | none |
| Mobile app | `mobile` | none |
| Desktop app | `desktop` | none |
| HTTP API | `http-api` | visual, a11y |
| Command-line tool | `cli` | visual, a11y |

## Kinds

| Kind | Meaning |
| --- | --- |
| `managed` | Garbage-collected or interpreted; memory safety is the runtime's job |
| `native` | Compiled to machine code with manual or ownership-based memory |
| `shell` | Shell scripts |
| `iac` | Infrastructure as code |

## Languages

| Language | Id | Kind | Skill | Files |
| --- | --- | --- | --- | --- |
| TypeScript and JavaScript | `typescript` | managed | `lang-typescript-libraries` | `plugins/lang-typescript/common/skills/lang-typescript-libraries/references/testing.md`, `plugins/lang-typescript/common/skills/lang-typescript-libraries/references/quality.md` |
| Python | `python` | managed | `lang-python-libraries` | `plugins/lang-python/common/skills/lang-python-libraries/references/testing.md`, `plugins/lang-python/common/skills/lang-python-libraries/references/quality.md` |
| Go | `go` | managed | `lang-go-libraries` | `plugins/lang-go/common/skills/lang-go-libraries/references/testing.md`, `plugins/lang-go/common/skills/lang-go-libraries/references/quality.md` |
| Rust | `rust` | native | `lang-rust-libraries` | `plugins/lang-rust/common/skills/lang-rust-libraries/references/testing.md`, `plugins/lang-rust/common/skills/lang-rust-libraries/references/quality.md` |
| Shell | `shell` | shell | `shell-language` | `plugins/toolchain/common/skills/shell-language/references/concerns.md` |
| Terraform and OpenTofu | `terraform` | iac | `terraform-language` | `plugins/toolchain/common/skills/terraform-language/references/concerns.md` |
| AWS CDK | `cdk` | iac | `aws-guidance` | `plugins/aws/common/skills/aws-guidance/references/cdk.md` |

Tools shared by every language are in [shared-tools.md](shared-tools.md). A language without a
row here (Java, Kotlin, .NET, Ruby, PHP, Swift, C and C++) is researched per project.

## Run tokens

| Token | Meaning |
| --- | --- |
| `every-pr` | Runs in the required CI gate on every pull request, and locally before hand-off |
| `diff-pr` | Runs on every pull request, scoped to the changed code |
| `bounded-pr` | Runs on every pull request with a time or input bound |
| `scheduled` | Runs in a scheduled workflow, with `workflow_dispatch` for a manual run |
| `release` | Runs before a release or publish |
| `on-demand` | Runs when a task needs it: a performance change, an audit, an incident |

Join tokens with ` + `, for example `diff-pr + scheduled`. A diff-scoped job reports and does not block the merge; no pull-request gate on mutation is
enabled (a future owner decision). For `mutation`, `diff-pr` is report-only and scoped to the
diff plus the source covered by changed or deleted tests, and `scheduled` means the
release-candidate gate's full run, never nightly or path-triggered.

## Placement

Where each quality check runs. A language's `quality.md` fills a `## Placement` table with its tools, one row per concern, in these four columns. The Run cell of the concern says when the check must run; placement says where it lives.

| Place | Rule |
| --- | --- |
| (a) pre-commit | Fast: all hooks together finish within about 10 to 15 s on a typical commit, and slower work moves to `pre-push`. Takes a file list, runs no repository code, needs no compile and no network. The shared lint workflow runs the same hooks over the pull request's range, so a hook is also PR CI |
| (b) pull request | Cheap and affected-only. A whole-repository tool runs repository-wide and keeps the findings in changed files. A new check reports first and gates later, and a report-only check is never a required status |
| (c) nightly or RC | Whole-repository, build-backed or slow runs, against a baseline so only new findings fail. The merge queue, nightly and RC run the full suite |
| (d) skill only | Judgement tools, tools that need an owner's call, and tools that execute repository code on untrusted input. An agent or a person runs them on request, never CI |

A tool that executes repository code (a build, a config file, a plugin) runs only on trusted events, never on a fork pull request.

## Analysis class

How much of the repository a tool must see to judge the files you changed. It decides how a scoped run works.

| Class | Meaning | Scoped run | Examples |
| --- | --- | --- | --- |
| `local` | Judges each file alone | Pass the changed files | Ruff, Biome, Oxlint, Vulture on one file, Lizard |
| `relational` | Compares the changed files with the rest of the repository | Read the whole repository, keep a finding that touches a changed file on either side | `jscpd` |
| `global` | Builds or graphs the whole program | Run on the whole repository, keep the findings in changed files; name the blind spot: code made dead by a caller removed outside the scope | Knip, `deadcode`, Clippy, `cargo-shear`, golangci-lint, dependency-cruiser, import-linter |

A baseline (a stored finding list that only new findings fail) is a policy for any class, not a fourth class.

## Overlap map

One owner per question. Do not run the tool in the right column beside the owner.

| Question | Owner | Redundant beside it |
| --- | --- | --- |
| Python cyclomatic complexity | Ruff `C901` | Lizard for Python (Lizard stays for Rust and other languages) |
| Python cognitive complexity | `complexipy` with a snapshot baseline | Radon and Xenon (stale) |
| Python dead code | Vulture: 100% confidence is the gate, 80% is a review lead | - |
| Python security rules | Ruff `S` | Bandit |
| TypeScript lint and cognitive complexity | Biome | ESLint with sonarjs, except for a named gap |
| TypeScript dead files, exports and dependencies | Knip | `ts-prune`, `depcheck`, `unimported` |
| TypeScript import cycles | dependency-cruiser (only with a repository config) | Madge (stale) |
| Rust unused dependencies | `cargo-shear` | `cargo-machete` as a second gate; `cargo-udeps` only settles a dispute |
| Go lint, complexity and security | golangci-lint with `gocognit`, `gocyclo` and `gosec` | The same linters run standalone |
| Go dead code | `go tool deadcode -test` (executables) | golangci-lint `unused` covers unexported symbols: keep both |
| Duplication, every language | `jscpd`, as a report | Pylint `R0801`, a second duplicate finder |

## Surface file format

`surfaces.md` has a `Checked YYYY-MM-DD.` line, then one `## <surface-id>` section per row of
[Surfaces](#surfaces), in that order. Each section holds a table with the language header
below and one row per surface concern, in the order of [Surface concerns](#surface-concerns).
Cells follow the [cell rules](#cells), except that `Inherits:` is not allowed. A surface leaves
out a concern its N/A column allows.

## Table format

Each language file has a `Checked YYYY-MM-DD.` line, then these sections in order:

1. `## Concerns`: the canonical rows for this file, in the order above, with exactly this
   header:

   ```markdown
   | Concern | Default | Detect/install | Run |
   ```

2. `## Language-specific`: optional, the language's own rows (HTTP mocks, factories, cloud
   emulators), in any table shape. It never repeats a canonical concern.

A language may split its rows over several files, for example testing rows in `testing.md`
and quality rows in `quality.md`. Each concern appears in exactly one file. A row for a
concern that is N/A for the kind, or covered by a shared tool, is left out, not filled with
`N/A`.

### Cells

| Column | Allowed values |
| --- | --- |
| Concern | The concern id in backticks |
| Default | A backticked tool name, optionally followed by a short note, `Built-in: <feature>`, `Inherits: <language-id>` or `No maintained tool: <fallback>` |
| Detect/install | `` `<detect command>` · `<install command>` `` for a tool. `Built-in` or `Inherits` for those Defaults, `-` for No maintained tool |
| Run | Run tokens joined by ` + `; must include the concern's required tokens |

`Inherits:` takes another language's row for the same concern, for example CDK inherits
TypeScript's linter; it never points at a row that is itself Inherits.
