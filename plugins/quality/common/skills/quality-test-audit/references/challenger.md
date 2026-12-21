# Test challenger

Read when you review a diff, challenge code (the `code-challenge` tests lens), audit a
suite, or rule on a slow test. Reviewers run it on every review, whatever the diff.

## Stance

Every test is a cost until it earns its place. Argue for removal; the test must prove a
named contract that nothing cheaper proves. Decide on evidence (durations, a mutation
result, a checker name), never on opinion. Read the repository's threat model first (the
`quality-code-design` skill's `references/threat-model.md`).

## Independence

- **Withheld priors:** brief the challenger with the code, the tests and the evidence
  (durations, mutation reports, CI logs), never the author's conclusion or a reviewer's
  verdict.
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

## 1. Durations first

Collect per-test timings from the repository's own data, then rank by cost.

| Runner | Command |
| --- | --- |
| pytest | `uv run pytest -p no:randomly --durations=0 -q`, or pytest-split's `.test_durations` (`--store-durations`) |
| cargo-nextest | `[profile.ci.junit] path = "junit.xml"` in `.config/nextest.toml`, then `cargo nextest run --profile ci` (report in `target/nextest/ci/junit.xml`) |
| Vitest | `vitest run --reporter=junit --outputFile=junit.xml` |
| bun test | `bun test --reporter=junit --reporter-outfile=junit.xml` |
| Go | `gotestsum --jsonfile go-test.json -- ./...`, then `gotestsum tool slowest --jsonfile go-test.json --threshold 100ms` |

Report the total and the cost share of tests of 1 s or more and of 5 s or more:

```sh
jq '[.[]] as $d | ($d | add) as $t | {total_s: $t, share_ge_1s: (([$d[] | select(. >= 1)] | add // 0) / $t), share_ge_5s: (([$d[] | select(. >= 5)] | add // 0) / $t)}' .test_durations
python3 -c 'import sys, xml.etree.ElementTree as E; t = [float(c.get("time", 0)) for f in sys.argv[1:] for c in E.parse(f).iter("testcase")]; s = sum(t); print(f"total {s:.0f} s, >=1 s {sum(x for x in t if x >= 1) / s:.0%}, >=5 s {sum(x for x in t if x >= 5) / s:.0%}")' junit.xml
```

For JUnit reports, `quality_test_summarize` (or its CLI) lists the slowest tests.
Profile a slow test before you optimise it (C20).

## 2. Hunt the patterns

Each pattern has a "don't write this" entry with its fix in the `quality-testing` skill's
`references/bad-tests.md` (same ID), and a per-language idiom in the
`lang-<language>-testing` skill's `references/practice.md`, "Challenger patterns".
Run the detections over the test tree (`tests` below; use the repository's paths).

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
  Replace: one CI step, the generator then `git diff --exit-code -- <generated paths>`.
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
  `testTimeout`; speed goes to a CodSpeed walltime benchmark, report-only.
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
  Cut: delete; name the lint rule or static checker that holds the property.
- **C14 An empty selection that passes the gate.**
  Detect: `pytest -m <marker> --collect-only -q; echo $?` (5 means empty);
  `cargo nextest run -E '<filter>' --no-tests=fail`.
  Fix: the gate fails on an empty selection; never `--passWithNoTests`.
- **C15 A fuzz or property case that never reaches its subject.**
  Detect: `rg -n '@given|proptest!|bolero::check|fc\.assert|func Fuzz' tests`;
  `pytest --hypothesis-show-statistics`.
  Fix: assert the subject ran (a call count, coverage of the subject, Hypothesis
  `event()`) before the case counts.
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
  Detect: for each new test, the red output in the PR body or commit, or the test red at
  its own commit: `git checkout <test commit> && <runner> <test>`.
  Fix: show the red, failing on its assertion (not an import error, typo or fixture
  crash). Unproven until then.
- **C23 A regression test that passes without the fix.**
  Detect: revert the fix and run the test:
  `git revert --no-commit <fix commit> && <runner> <test>; git revert --abort`; or a
  scoped mutation run over the fixed lines.
  Fix: rewrite it until the revert turns it red, or replace it.
- **C24 A red test without its green** (an `xfail`, `skip` or `ignore` left after the fix
  landed).
  Detect: `rg -n 'xfail|\.skip\(|\.fails\(|t\.Skip|#\[ignore' tests`, then check each
  marker's bead is still open.
  Fix: remove the marker, or delete the test. Only a strict xfail with an open bead
  stays.

## 3. Decide per test

Verdict order: is it needed at all, then can it be simpler, then which tier. Do the cheap
simplification before ruling on a tier: a simpler test may fit the budget.

| Verdict | When | Record |
| --- | --- | --- |
| delete | It proves nothing a cheaper test, type, lint or schema doesn't | The evidence below |
| replace | A standard tool does the job | The tool and its command |
| simplify | Needed, but over budget and a cheaper proof exists | The exact change (inject a cap, share the fixture, call in process) |
| move tier | Needed and inherently slow | `merge_group`-only, nightly or RC, with a bead; or stay on PRs with a `PR-justified:` line |

When the cost exceeds the budget and a cheaper proof exists, the verdict is cut.

**Deletion evidence**, one per batch, each citing its stored artifact path (the mutation
report, the durations file, the checker's output):

- a scoped mutation run (`cargo mutants --file <src>`, mutmut on the module, Stryker
  `--mutate <glob>`) before and after: no new surviving mutant;
- a static checker that already enforces the property: name it;
- the test tests a third-party library, a derive or a constant;
- the test can't fail, or it is a test of tests.

**Slow-test verdicts** need a written mutation and corpus-overlap analysis (3 to 5
mutations per test, the overlap with cheaper tests, a subset stand-in), challenged by a
different tool or agent (a scoped `cargo-mutants` run). A test may sit on the heavy,
nightly or RC list for at most 48 h without a verdict; track each area in a bead.

**Regression tests** keep their place until a revert run proves otherwise. Never delete
one only because it is slow or looks redundant: first show another test fails with the
fix reverted (a revert or mutation run, with the artifact path), then delete it or cut it
to the smallest reproduction. Each green test traces to a behaviour or requirement, and
each red-phase test has its green commit; an orphan either way is a finding.

## 4. Budgets

Enforce the `quality-testing` skill's `references/test-budget.md`, "Per-test budgets".
A repository may set stricter budgets in its `AGENTS.md`.

## 5. Report

Write a **Challenge** section beside Tests in every review. Never leave it empty. One line
per proposal:

```text
<path>::<test> | <ms> | C<n> | delete|replace <tool>|simplify <change>|move <tier> | <evidence> | saves ~<s> s per run
```

For every new or changed test, add a mandatory row:

```text
<path>::<test> | red seen: yes (<where>)|no | revert check: red|green|not run (<reason>)
```

End with typed coverage rows, one per check, each with a reason:

```text
ran     | <check> | <artifact path or command>
gap     | <check> | <why it could not run>
skipped | <check> | <why it does not apply>
```

With nothing to cut, write `Challenge: no cuts found` above the coverage rows. A check
with no artifact is a gap, not a pass.

Severity: P2 by default. P1 for a wall-clock assertion, a silent skip, a test of 5 s or
more added to the PR tier without the justification in the PR body, and a regression
test that stays green with the fix reverted.

## Owner rulings

- Stress and repeat runs never block a PR.
- Mutation runs are report-only on PRs; the full run is in the RC gate.
- CodSpeed is report-only. Codecov is deferred.
- Use three-dot diffs and the impact map for affected selection.
- `bolero` is the Rust fuzz harness.
- No new hand-rolled checker replaces a deleted one: drop it, or use a lint rule.
