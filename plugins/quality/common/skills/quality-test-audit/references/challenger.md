# Test challenger

Read when you review a diff, challenge code (the `code-challenge` tests lens), audit a
suite, or rule on a slow test. Reviewers apply the baseline (sections 1 to 5) to the diff and recorded evidence on every
review and run nothing: a check that needs a run is a `gap`, and they call in `test-challenger`. The `test-challenger` agent runs everything,
including the heavy proofs in section 6.

## Stance

Every test is a cost until it earns its place. Argue for removal; the test must prove a
named contract that nothing cheaper proves. Decide on evidence (durations, a mutation
result, a checker name), never on opinion. Read the repository's threat model first (the
`quality-code-design` skill's `references/threat-model.md`).

## Independence

- **Withheld priors:** brief the challenger with the code, the tests and the evidence
  (durations, mutation reports, CI logs), never the author's conclusion or a reviewer's
  verdict. A reviewer that fetches comments and reviews records its independent pass
  first, then reads them.
- **Re-checks:** a re-check starts from the earlier challenge and covers its open rows and the
  tests changed since, so withholding priors applies to the first challenge only.
- **One challenger per finding set:** one challenger takes the whole set; never shard it.
- **Reduced independence:** when the challenger is of the same model family as the
  author, write `reduced independence: <family>` in the Challenge section.

## Scope per review

1. **Tests touched:** run the full challenger on each added or changed test: the six
   questions (`quality-test-audit` skill, "Stance"), the patterns, the budgets.
2. **Code touched, tests not:** recheck the tests that exercise the changed code. Find
   them through the impact map or coverage, else by name:
   `git diff --name-only origin/main...HEAD | xargs -n1 basename | sed 's/\.[^.]*$//' | sort -u | xargs -I{} rg -l {} tests`.
   Ask: still needed, still proves something, now redundant or vacuous, over budget?
3. **Always:** hunt hand-rolled tooling and checkers, in test and non-test code, where a
   standard tool exists (the `quality-testing` skill's `references/standard-tools.md`).
   Flag every CI or test-config change that adds cost: a new job, a per-test generator,
   a serial gate, a wider matrix.
4. **Placement:** for each test or CI check in the diff, ask whether it belongs in
   pre-commit instead, or as well (the `quality-testing` skill, "Where a check runs"):
   - fast static check on changed files (format, lint, spelling, schema, secret scan,
     workflow header or drift, generated-file drift): pre-commit and CI; CI stays the
     authority, and a CI-only check of this kind is a finding: add the hook;
   - slower check (5 s or more): also pre-commit when it is relevant to the changed files,
     saves CI time and keeps the whole pre-commit run under about 10 to 15 s for a typical
     commit; otherwise `pre-push` (CI-only only for network, secrets or a full build);
   - network, secrets or full-repo builds: CI only;
   - a unit test that asserts a source-structure property a linter or hook catches
     (over-engineering class 5, C13): `delete: replaced by <hook id>` only when the configured hook covers every assertion (otherwise remove only the redundant assertion), once the hook exists
     in `.pre-commit-config.yaml`;
   - bot-generated content (release-please through the release App, Renovate) never runs
     local hooks: CI is its only lint gate, so configure the generator and the linter so
     its output passes;
   - no `.pre-commit-config.yaml` in the repository is a finding; the baseline comes from
     the ci-workflows prek presets.

## 1. Durations first

Collect per-test timings from the repository's own data as JUnit, then rank by cost. A reviewer reads recorded timings; with none it records a `gap` and
calls in `test-challenger`, which measures them.

| Runner | Command |
| --- | --- |
| pytest | `uv run pytest -p no:randomly -q --junitxml=junit.xml`, or pytest-split's `.test_durations` (`--store-durations`) |
| cargo-nextest | `[profile.ci.junit] path = "junit.xml"` in `.config/nextest.toml`, then `cargo nextest run --profile ci` (report in `target/nextest/ci/junit.xml`) |
| Vitest | `vitest run --reporter=junit --outputFile=junit.xml` |
| bun test | `bun test --reporter=junit --reporter-outfile=junit.xml` |
| Go | `gotestsum --junitfile junit.xml --jsonfile go-test.json -- ./...`; `gotestsum tool slowest --jsonfile go-test.json --threshold 100ms` |

Report the total and the cost share of tests of 1 s or more and of 5 s or more. An empty
or all-zero report is a gap, not a share:

```sh
jq '[.[]] as $d | ($d | add // 0) as $t | if $t == 0 then "gap: no timings" else {total_s: $t, share_ge_1s: (([$d[] | select(. >= 1)] | add // 0) / $t), share_ge_5s: (([$d[] | select(. >= 5)] | add // 0) / $t)} end' .test_durations
python3 -c 'import sys, xml.etree.ElementTree as E; t = [float(c.get("time", 0)) for f in sys.argv[1:] for c in E.parse(f).iter("testcase")]; s = sum(t); print("gap: no timings" if s == 0 else f"total {s:.0f} s, >=1 s {sum(x for x in t if x >= 1) / s:.0%}, >=5 s {sum(x for x in t if x >= 5) / s:.0%}")' junit.xml
```

For JUnit reports, `quality_test_summarize` (or its CLI) lists the slowest tests.
Profile a slow test before you optimise it (C20).

## 2. Hunt the patterns

Each pattern has a "don't write this" entry with its fix in the `quality-testing` skill's
`references/bad-tests.md` (same ID), and a per-language idiom in the
`lang-<language>-testing` skill's `references/practice.md`, "Challenger patterns".
`test-challenger` runs the detections over the test tree (`tests` below; use the repository's paths).
A reviewer applies each to the diff and recorded results, runs no test, generator, profiler or
mutation tool, and records a `gap` for what needs a run.

- **C1 A resource rebuilt per test** (binaries, migrated databases, parsed corpora,
  records, processes, compiled regexes).
  Detect: `pytest --durations=0 -q | rg ' setup '`;
  `rg -n 'migrate|create_all|build_record|Regex::new|re\.compile|new RegExp' tests`.
  Cut: build once at the widest scope that keeps tests isolated; give each test a copy,
  a transaction or an immutable value. A shared mutable resource is a flake finding.
  The resource table is in the `quality-testing` skill's `references/test-budget.md`,
  "Build each resource once". Report the measured saving.
- **C2 A limit tested at its real size.**
  Detect: `rg -n -i '(limit|max|bound|cap)\w*\W+[0-9]{3,}' tests`.
  Cut: inject a small limit; test at limit and limit + 1.
- **C3 A generator re-run per drift test.**
  Detect: `rg -n 'generate|codegen|just contracts' tests`, then their durations.
  Replace: one CI step, the generator then `git diff --exit-code -- <generated paths>` and an
  empty `git status --porcelain -- <generated paths>`.
  Keep at most one session-fixture test per generator, for logic the diff can't show.
- **C4 A hand-rolled schema or contract checker.**
  Detect: `rg -l -i schema tests | xargs rg -n 'def (check|validate)_|function (check|validate)'`.
  Replace: Sourcemeta `jsonschema metaschema`, `jsonschema lint` and
  `jsonschema validate <schema> <fixtures>` in CI; `check-jsonschema` in pre-commit.
- **C5 Two third-party engines cross-checked.**
  Detect: `rg -l ajv tests | xargs rg -l jsonschema`.
  Cut: delete (a third-party test), or one smoke case on PRs and the full set nightly.
- **C6 A wall-clock assertion or in-test ceiling.**
  Detect: `rg -n 'elapsed|Instant::now|perf_counter|monotonic|performance\.now|Date\.now|time\.Since|BUDGET|still running after' tests`.
  Cut: delete. Hangs go to nextest `slow-timeout`, pytest-timeout or Vitest
  `testTimeout`. Speed goes to a benchmark, report-only: CodSpeed simulation, or walltime
  in any repository, with no spend guard; a one-line comment on why a benchmark needs
  walltime is optional.
- **C7 A binary built inside a test body.**
  Detect: `rg -n 'Command::new\("cargo"\)|"cargo", *"build"|go build|bun build|npm run build' tests`.
  Replace: prebuild once per CI job (`cargo build --examples`, a nextest archive) and pass
  the path.
- **C8 A parametrize explosion.**
  Detect: `pytest --collect-only -q | sed 's/\[.*//' | sort | uniq -c | sort -rn | head`;
  `rg -c '#\[case' tests`.
  Cut: one case per class on PRs; the rest nightly.
- **C9 A crash or kill at every boundary.**
  Detect: `rg -l -i 'kill|crash|SIGKILL|abort' tests`, then C8's count on those files.
  Cut: boundary classes on PRs; the full matrix nightly.
- **C10 A silent skip on a missing input** (`origin/main` absent, a tool not installed).
  Detect: `pytest -q -rs | rg SKIPPED`;
  `rg -n 'pytest\.skip|importorskip|t\.Skip|\.skip\(|#\[ignore\]' tests`.
  Fix: fail, or `xfail(strict=True, reason=...)`; provide the input in CI
  (`fetch-depth: 0`).
- **C11 A vacuous assert after a default flip** ("off, no finding").
  Detect: `git diff origin/main...HEAD -- <defaults file>`; break the behaviour and count
  the tests that still pass.
  Fix: start each test from the state that produces the finding; record "N of M fail with
  the behaviour broken".
- **C12 A test that copies a version pin.**
  Detect: `rg -n '[0-9]+\.[0-9]+\.[0-9]+' tests -g '!**/fixtures/**'`.
  Cut: read the pin from its one source, or call the entry point. Renovate owns the value.
- **C13 Repeated deterministic runs, OS-level proofs of static properties,
  source-structure checks a linter covers, tests of tests.**
  Detect: `rg -n 'for _ in range|readFileSync\(.*\.(ts|js)|read_text\(\)|rglob\(|collect-only|nextest list' tests`.
  Cut: delete; name the lint rule or static checker that holds the property. Keep a gate
  run with planted objects (a planted violation it must catch, a clean twin it must
  pass): that is a control, not a test of tests.
- **C14 An empty selection that passes the gate.**
  Detect: `pytest -m <marker> --collect-only -q; echo $?` (5 means empty);
  `cargo nextest run -E '<filter>' --no-tests=fail`.
  Fix: the gate fails on an empty selection; never `--passWithNoTests`.
- **C15 A fuzz or property case that never reaches its subject.**
  Detect: `rg -n '@given|proptest!|bolero::check|fc\.assert|fc\.pre|assume\(|func Fuzz' tests`;
  `pytest --hypothesis-show-statistics` shows how many examples were rejected.
  Fix: generate inputs the subject accepts, and assert on the subject's result inside
  each case. A counter checked once after the run passes with one hit among many misses;
  `event()` only reports.
- **C16 A subprocess per test** (about 1 s each).
  Detect: `rg -n 'subprocess\.(run|Popen|check_output)|Command::new|spawn\(|execa|exec\.Command' tests`.
  Fix: call the code in process, or share one process per module.
- **C17 Test and production configuration diverge** (interpreter instead of JIT,
  features, opt level).
  Detect: `rg -n 'opt-level|features|jit|JIT|interpreter' Cargo.toml pyproject.toml package.json tests`.
  Fix: build the system under test with the shipped configuration, or name the reason in
  the test.
- **C18 Two tiers replay the same inputs against the same goldens.**
  Detect: `rg -ln golden tests scripts .github/workflows`; a scoped mutation run per tier.
  Cut: identical mutation catches prove redundancy; delete one tier.
- **C19 A "coverage report" test that catches no mutation.**
  Detect: a scoped mutation run in which the test kills nothing.
  Cut: delete, or move it to a report job.
- **C20 A test optimised before it was profiled.**
  Detect: `py-spy record -o prof.svg -- pytest -k <name>`;
  `samply record cargo nextest run <name>`;
  `go test -run <name> -cpuprofile cpu.out && go tool pprof -top cpu.out`;
  `node --cpu-prof`.
  Fix: profile first, then fix the hot spot, often in the product, with byte-identical
  output.
- **C21 A mutation no test catches** (a rule token absent from every corpus and example).
  Detect: the mutation run's survivors (`mutants.out/missed.txt`, `mutmut results`,
  Stryker "Survived").
  Fix: report it as a coverage gap, separately from slowness; add one minimal case.
- **C22 A test never seen failing.**
  Detect: recorded red output for each new test (the PR body, the commit, a CI log of the
  test commit, or a `test-challenger` artifact).
  Fix: record the red, failing on its assertion (not an import error, typo or fixture
  crash). Unproven until then.
- **C23 A regression or guard test that passes without its fix or guard.**
  Detect: recorded revert evidence; otherwise the revert check in section 6.
  Fix: rewrite it until the revert turns it red, or replace it. A test of an
  optimisation fails when the optimisation is reverted, or asserts the work it skips.
- **C24 A red test without its green** (an `xfail`, `skip` or `ignore` left after the fix
  landed).
  Detect: `rg -n 'xfail|\.skip\(|\.fails\(|t\.Skip|#\[ignore' tests`, then check each
  marker's bead is still open.
  Fix: remove the marker and keep the test as the regression guard. Delete it only with
  a replacement test's failing-revert artifact. Only a strict xfail with an open bead
  stays.
- **C25 An optimisation tested by the clock.**
  Detect: C6's detection over tests of caches, guards and short-circuits.
  Fix: count the work at a fixed limit (33 engine calls with the guard, 867 without).
  Each case goes red on its own when its guard is removed.
- **C26 A test that passes under the wrong rule** (a tie-break that holds either way).
  Detect: `test-challenger` flips the rule once (swap the comparison, invert the tie-break)
  and runs the test. A reviewer reads that evidence or records a `gap`.
  Fix: choose inputs on which the two rules disagree.
- **C27 A derived artefact left stale** (a digest, a binding, generated code).
  Detect: `<regenerate> && git diff --exit-code -- <paths>`, and `git status --porcelain -- <paths>`
  must print nothing (an untracked generated file passes the diff); a CI failure in some shards
  only.
  Fix: regenerate in the same commit; run the regenerate-and-diff, with the status check, as a
  pre-commit hook.

## 3. Decide per test

Verdict order: is it needed at all, then can it be simpler, then which tier. Do the cheap
simplification before ruling on a tier: a simpler test may fit the budget. Before you cut
cases, ask whether the requirement demands them: narrowing an over-broad clause (45 cases
down to 6) is the largest cut, proposed to the owner as "challenge the requirement".

| Verdict | When | Record |
| --- | --- | --- |
| keep | Needed, within budget, proven red | Its contract and evidence |
| delete | It proves nothing a cheaper test, type, lint or schema doesn't | The evidence below |
| replace | A standard tool does the job, or a derived proof replaces a list of everything | The tool and its command, or the replacement proof: the declaration the expectation derives from, and the per-item invariants |
| simplify | Needed, but over budget and a cheaper proof exists | The exact change (inject a cap, share the fixture, call in process) |
| move tier | Needed and inherently slow | `merge_group`-only, nightly or RC, with a bead; or stay on PRs with a `PR-justified:` line |

When the cost exceeds the budget and a cheaper proof exists, the verdict is cut.

**Deletion evidence**, one per batch, each citing its stored artifact path (the mutation
report, the durations file, the checker's output). A regression or guard test needs its
own: a replacement test's failing-revert artifact.

- a scoped mutation run (`cargo mutants --file <src>`, mutmut on the module, Stryker
  `--mutate <glob>`) before and after: no new surviving mutant;
- a static checker that already enforces the property: name it. For a regression or guard
  test it counts only if it keeps exercising the reproducing input after merge (a CI step
  or hook, not a one-off run); otherwise keep the test;
- the test tests a third-party library, a derive or a constant;
- the test can't fail, or it is a test of tests.

**Slow-test verdicts** need a written mutation and corpus-overlap analysis (3 to 5
mutations per test, the overlap with cheaper tests, a subset stand-in), challenged by a
different tool or agent (a scoped `cargo-mutants` run). A test may sit on the heavy,
nightly or RC list for at most 48 h without a verdict; track each area in a bead.

**Regression tests** keep their place until a revert run proves otherwise. Never delete
one only because it is slow or looks redundant: first show that another test fails with
the fix reverted (the replacement's failing-revert artifact), then delete it or cut it to
the smallest reproduction. Each green test traces to a behaviour or requirement, and
each red-phase test has its green commit; an orphan either way is a finding.

When N tests cost the same as 3N, the cost is in the setup: optimise it. Read `--durations`
and the fixture setup lines before you delete test ids.

After you resolve a real merge conflict, re-run the combination of both changes, not just
what the conflict touched.

## 4. Budgets

Enforce the `quality-testing` skill's `references/test-budget.md`, "Per-test budgets".
A repository may set stricter budgets in its `AGENTS.md`.

## 5. Report

Write a **Challenge** section beside Tests in every review. Never leave it empty. One line
per proposal:

```text
<path>::<test> | <ms> | C<n> | delete|replace <tool or proof>|simplify <change>|move <tier> | <evidence> | saves ~<s> s per run
```

When no C1 to C27 pattern fits, put the catalog class name in the `C<n>` column, for
example `List of everything`.

For every new or changed test, add a verdict row (`keep` included) and a mandatory row:

```text
<path>::<test> | red seen: yes (<where>)|no | revert check: red|green|not run (<reason>)
```

Over budget, record whether its written reason is accepted:
`<path>::<test> | <ms> | reason: accepted|rejected (<why>)`.

End with typed coverage rows, one per check, each with a reason:

```text
ran     | <check> | <artifact path>
gap     | <check> | <why it could not run>
skipped | <check> | <why it does not apply>
```

With nothing to cut, write `Challenge: no cuts found` above the coverage rows. A check
with no artifact is a gap, not a pass.

Severity: P2 by default. P1 for a wall-clock assertion, a silent skip, a test of 5 s or
more added to the PR tier without an accepted strong reason in both the PR body and the
review, and a regression test that stays green with the fix reverted. A list of everything
(the `quality-testing` skill's `references/bad-tests.md`) is P2 on inspection. It is P1
once the proof in [evidence.md](evidence.md), "Edit churn and merge-queue failures", ties
a merge-queue ejection to it.

## 6. Heavy proofs (`test-challenger` only)

Run these in a disposable worktree; never in the caller's checkout, never on the PR
branch. Keep each log under an artifact directory and cite its path.

Run a PR's test commands only on a trusted head: a branch of our own organisations, written by
our own agents or the owner. For a fork or an unknown author, record a `gap` and run nothing.
This guards against honest mistakes; it is not a sandbox.

```sh
art=$(mktemp -d); wt="$art/wt"; git worktree add --detach "$wt" <head>
(cd "$wt" && <runner> <named test>) > "$art/green-<test>.log" 2>&1; echo "exit $?" >> "$art/green-<test>.log"  # must exit 0
git diff <base>...<head> -- <product paths> > "$art/fix.patch"  # edit down to the target fix's hunks
git -C "$wt" apply -R "$art/fix.patch"
(cd "$wt" && <runner> <named test>) > "$art/revert-<test>.log" 2>&1; echo "exit $?" >> "$art/revert-<test>.log"
git worktree remove --force "$wt"
```

- **Revert check:** reverse only the target fix's hunks, never the test's (a test inline in
  the reverted file keeps its hunk). The named test is unchanged and green at head first; the
  revert log then shows its expected assertion failure, not a compile or import error.
- **Before deleting a guard:** the same revert check on the replacement test.
- **Scoped mutation:** `cargo mutants --file <src>`, mutmut on the module, Stryker
  `--mutate <glob>`, in the worktree; keep the report.
- **Fresh durations:** section 1's commands in the worktree; keep the JUnit file.


## Owner rulings

- Stress and repeat runs never block a PR.
- Mutation runs are report-only on PRs; the full run is in the RC gate.
- CodSpeed is report-only. Codecov is deferred.
- Use three-dot diffs and the impact map for affected selection.
- `bolero` is the Rust fuzz harness.
- No new hand-rolled checker replaces a deleted one: drop it, or use a lint rule.
- Every test and CI check gets the placement question (scope item 4): pre-commit instead, or as well. A source-structure test a hook fully covers is `delete: replaced by <hook id>`; partial coverage removes only the redundant assertion.
