# Candidate catalog

Read in step 3 of the audit. Each class names its signal, the evidence that confirms it,
and the default action. A signal makes a test or a gap a candidate; only the evidence
makes it a finding. The groups are Prune, Low value, Purge, Fix, Speed up, Simplify,
Strengthen and Keep, then the suite-level practices. Examples of most classes are in the `quality-testing` skill's
`references/bad-tests.md`.

## Delete classes

A test in one of these classes is a delete candidate. Delete it, or replace it with the
cheaper proof the row names, once the evidence holds:

- OS-level proofs of static properties;
- repeated deterministic runs;
- exhaustive matrices;
- wall-clock timing;
- source-structure checks a linter catches;
- tests of third-party behavior;
- defenses beyond the threat model;
- tests of tests;
- line-number citation checks;
- hand-kept expectation tables;
- lists of everything, as a literal or a snapshot;
- pinned totals (assert the invariant instead);
- anything over-engineered or proving nothing.

Each class has a row below with its signal, its evidence and the replacement. A test
that a spec or contract lists is no exception: its action is "challenge the requirement"
(see the audit rules).

## Prune: tests that add no protection

| Class | Signal | Evidence that confirms it | Default action |
| --- | --- | --- | --- |
| Duplicate | Two tests with the same setup, action and assertion shape, or the same scenario at two levels | Every mutant that the test kills is also killed by another test, and the scenario has no separate risk | Delete, or merge into one parametrized test |
| Copied cases | Tests that differ only in literals | The same shape in each test | Merge into one parametrized test with readable case names |
| Removal check | Asserts that a function, export, module, attribute or file is missing | The assertion reads the module's structure; no caller-visible outcome is checked | Delete. When the removal is a requirement, replace it with a test of the forbidden outcome |
| Obsolete | Tests a behavior that the code no longer has, or tests through a deleted path that a shim keeps alive | The behavior is gone from the spec or the code; no caller uses it | Delete with its fixtures and data |
| Never fails | Runs code but would pass if the code returned a wrong value | The test kills no mutant in the code it covers, or survives a forced red | Make it assert the outcome, or delete it |
| Assertion-free | No assertion, or only "does not throw" where throwing is not the risk | Read the test | Assert the outcome, or delete it |
| Trivial | Getters, setters, constants, or what the type checker proves | Read the test; the build fails without the code anyway | Delete |

## Low value: tests that fail the gate

Apply the six questions in the audit's "Stance". Judge each failure against the
repository's `THREAT_MODEL.md`, with the fallbacks and the baseline in the
`quality-code-design` skill's `references/threat-model.md`. A test of a requirement is a
candidate here too: its action is "challenge the requirement" (see the audit rules).

| Class | Signal | Evidence that confirms it | Default action |
| --- | --- | --- | --- |
| Proves nothing | The claim is vague, or no plausible change to the code makes the test fail | Read the test; no mutant in the covered code is killed, or a forced red passes | Delete, or assert the outcome it claims |
| Unrealistic scenario | The setup needs a state the code and its callers cannot reach, or a failure with no history and no mechanism | Read the callers and the history; no path produces the state | Delete |
| Caught earlier | A type, lint rule, schema or boundary assertion already rejects the failure | The named checker fails on the same fault, shown by a forced fault | Delete, and keep the cheaper check; the named checker is the retained protection |
| OS-level proof of a static property | Runs a process, a shell or a file-system probe to prove something readable from source, such as a file mode, a config key or an import | The property is a constant or a config line; a lint, a schema or a grep in the build proves it | Replace with a static check |
| Repeated deterministic run | Loops or reruns a deterministic case to "be sure" | The iterations have the same inputs, and the result never varies | Run once |
| Exhaustive matrix | A cross product of inputs where most cells share a branch | Mutation shows a few cells kill every mutant | Keep the boundary cases, or generate with a property test |
| Wall-clock assertion | Asserts elapsed real time or a duration threshold; the most common flake | A timing bound in the assertion, which varies with load; history of relaxing it after a flake | Assert the counted work, or inject a clock; move a real budget to a benchmark lane. Never relax the bound |
| Tests third-party behavior | Asserts what a library, runtime or framework already guarantees | The test passes through to the dependency and exercises none of our code | Delete; test our use of it at the adapter |
| Test of a test | Proves that another test exists, is marked, is listed or runs, often by building or running the suite; looks up other tests by name or marker | The test reads test names, markers or runner listings and checks no behavior of the code | Delete; read coverage of requirements from the runner's output (JUnit, nextest filters) or a review, and challenge the contract that asked for it |
| Source-structure check a linter catches | Reads source files to assert an import, a call, a naming rule or a file layout | A lint rule (ruff, biome, clippy, import-linter, ast-grep) states the same rule | Delete, and add the lint rule if the rule is worth keeping |
| Line-number citation check | Checks a doc's `file:line` citations, or that a cited line holds a symbol | It breaks when another pull request edits the cited file; it ejected a queue entry | Delete. Cite a stable id or symbol; lychee checks files and anchors |
| Hand-kept expectation table | Compares with a table of expected names, rows or outputs kept by hand | Each data or inventory change edits the test | Delete, or derive the expected set from the registry the code reads and assert per-item invariants |
| Pinned total | Asserts an exact count or total that grows with the data | Each data change edits the number | Assert the invariant instead, such as "the archive hash is unchanged and live rows = archive rows + rows appended since" |
| List of everything (literal or snapshot) | The test compares the whole aggregate of a registry (checks, codes, tools, commands, providers, routes) with `==`. Most pull requests that add an item edit the test or its snapshot. Merge-queue groups fail on it while each pull request's own run passed | The churn list and the merge-queue failures ([evidence.md](evidence.md), "Edit churn and merge-queue failures"), and the assertion itself | Derive the expected set from the registry the code reads. Parametrize the cases from it and assert per-item invariants (the `quality-testing` skill's `references/bad-tests.md`, "A list of everything") |
| One aggregate corpus snapshot | One snapshot file holds the results for a whole corpus (every rule, every document). Most pull requests that change any unit edit it. Merge-queue groups fail on it while each pull request's own run passed | The same churn list and merge-queue failures, with the snapshot file at the top | Shard it: one snapshot per unit (per rule, per document) |
| Over-engineered | A harness, fixture system or helper layer larger than the behavior it checks, or a proof far beyond the risk | Read it against the six questions; a simpler test or none gives the same protection | Simplify it to the smallest test that proves the behavior, or delete it |
| Hand-rolled checker | An AST walker, a regex scanner over the repo, a `readFileSync` source scan, or a pytest suite that parses workflow YAML | A standard tool in the `quality-testing` skill's `references/standard-tools.md` states the same rule, even if a little less exactly | Replace it rule by rule with the tool; keep it only with a stated reason the tool can't do it |
| Expensive for its value | Near the top of the cost ranking, or past a review trigger: over 1 s for a unit test, or over 2% of the suite or a shard | The runner's durations and the test's share of the total, against what the gate says it proves | Make it cheaper, move it to a lower level, or cut it |
| Beyond the threat model | Defends against a failure the component does not face under its threat model, for example fuzzing trusted internal input, or a tamper test against a hostile local process | `THREAT_MODEL.md` (or its fallback or the baseline) and the callers: the input comes from our own code. Authentication alone is not evidence: a caller asking for someone else's data is an authorization failure, and stays in scope where the component has real users | Delete, or report the requirement that asked for it |

A test that a static check can replace starts from the same list in
`standard-tools.md`.

Independent per-item entries do not collide: a dict of per-site exceptions with a reason
each, or parametrized cases, is not a list of everything. A file can be hot without being
either pattern, so churn alone is not a finding; read the assertion.

## Purge: test assets that nothing uses

| Class | Signal | Evidence that confirms it | Default action |
| --- | --- | --- | --- |
| Unused snapshot | A snapshot or golden file that no test reads | The runner's obsolete or unreferenced snapshot report | Delete through the runner's own command |
| Unused fixture or builder | A fixture, factory, fake or helper with no caller | Search and the runner's fixture listing show no use | Delete |
| Orphan test data | Files under `testdata/`, `fixtures/` or similar that no test opens | Search for each file name and path | Delete |
| Dead quarantine | A skipped or quarantined test past its expiry, or with no issue | The skip marker, its date and its issue | Fix it or delete it, and close the issue |

## Fix: tests that protect behavior badly

| Class | Signal | Evidence that confirms it | Default action |
| --- | --- | --- | --- |
| Flaky | Passes and fails across repeated runs | Mixed outcomes in the repeat report | Flag it at once with a bead or issue naming the test, the failing run and the suspected cause; fix the cause (the `quality-testing` skill's `maintenance.md`). Quarantine, or a retry scoped to that test, only as a stopgap |
| Output parsed line by line | Reads stdout one line at a time or by regex where the consumer reads a structured document | A second document or a stray line on stdout still passes | Parse the whole output as the consumer does (`json.loads(stdout)`), or assert the behavior |
| Leaks temp files | Temp directories made outside the runner's fixture, or `tmp.*` left after a run | Count the temp directory's entries before and after a run | Use the runner's fixture under a per-run base (`pytest --basetemp`), and keep only the files of failed runs |
| Coupled to the implementation | Tests private helpers, call order, or mocks of the module's own collaborators | The test breaks on a refactor that keeps behavior, or it asserts calls instead of outcomes | Rewrite through the public interface with real objects or a fake |
| Copied expected value | The expected value repeats the implementation's computation | Read the test | Replace it with a value from the requirement or a worked example |
| Checks around the interface | Reads a table, file or private field although a read operation exists | Read the test | Check through the read operation |
| Logic in the test | `if`, loops or exception handlers decide what to assert | Read the test | Parametrize with explicit cases |
| Eager | One test checks several behaviors | Several acts, or unrelated assertions | Split into one test per behavior |
| Leaks state | A test passes alone and fails after another, or only in shuffled runs | Fails in a shuffled run (`order-dependent` in the summary) and passes in default order; the leaked-state checklist in `maintenance.md` names the source | Reset the state in setup or teardown; never lengthen a timeout |
| Noisy run | Thousands of identical stderr errors, or a huge JUnit file | The summary's per-run stderr lines and file size; the repeated message | Fix the cause, usually a missing environment setup, so the run is quiet |
| Unmocked I/O | Connection-refused or DNS lines in the output; tests that reach the network | The error lines name a host or port the test never set up | Fake the boundary, or fail the test on unexpected requests |
| Silent skip or hidden prerequisite | Passes only after a build step or local service; a `skipIf` hides a failure | A run from a clean checkout without the build step, and the skip condition | Make the prerequisite explicit so the test fails with a clear message, or remove the skip |
| Oversized snapshot | A snapshot of a whole object or a long output | Its size, and updates accepted without review in the history | Assert the part that the behavior is about |

## Speed up

| Class | Signal | Evidence that confirms it | Default action |
| --- | --- | --- | --- |
| Slow | Among the slowest tests by median time | The repeat report's slowest list | Find the cost: real I/O, sleeps, broad fixtures, a high level |
| Sleepy | Waits a fixed time | A sleep call in the test or its helpers | Await the condition, or fake the clock |
| Wrong level | An end-to-end or integration test that checks pure logic | The logic has no I/O dependency | Move the cases to unit tests; keep one wiring test |
| Speed-up that changes production code | An option that skips an expensive check in a tested function | Identical output on real data in full and partial mode | Make the partial mode visibly distinct (name, flag in the result) so it cannot pass as the full path |
| Expensive setup | A fixture rebuilt for each test without need, or a session fixture that leaks state | Fixture scope and durations | Narrow or widen the scope to match what the tests change |

## Simplify: tests that are hard to read or change

| Class | Signal | Evidence that confirms it | Default action |
| --- | --- | --- | --- |
| Mystery guest | The outcome depends on a file, row, environment variable or global fixture the test does not show | Read the test and its fixtures | Build the data in the test, or name it in a builder call |
| General fixture | Many tests share one large setup and each uses a small part of it | Fixture size against the fields each test reads | Per-test builders with valid defaults |
| Obscure test | The action or the expected values sit in helpers, so the test body does not show the claim | Read the test body alone | Inline the action and the expected values; keep only setup in helpers |
| Long arrange | The setup is much longer than the act and the assert | Line counts per section | A builder or factory that states only the fields the test is about |
| Mock-heavy | Mock setup is longer than the test, or mocks return mocks | Read the test | A fake at the boundary, or the real collaborator |
| Over-abstracted helpers | Test helpers with flags, branches or their own tests | Read the helpers and their callers | Split them, or inline them where they hide the behavior |

## Strengthen: behavior that no test protects

| Class | Signal | Evidence that confirms it | Default action |
| --- | --- | --- | --- |
| Surviving mutant | A mutant that changes caller-visible behavior survives | The baseline mutation report, and a reading that the mutant is not equivalent | Extend the test that covers the code with the case that kills it; add a test only when none fits |
| Uncovered public branch | An error path, boundary or branch of public behavior that no test runs | Branch coverage, read against the public contract | Add the case to the matching parametrized test, or add one test at the lowest level that reaches it |
| Bug without a regression test | A fixed bug in the history or the issue tracker whose trigger no test reproduces | The fix commit and the test diff beside it | Add one regression test that fails without the fix |
| Weak assertion | A test asserts less than the behavior promises: not-null, a length, or a substring where a value is known | Read the test against the requirement | Assert the exact outcome |

Skip a branch or mutant in trivial code, in generated code, or in code that the
`quality-testing` skill's `what-to-test.md` says needs no test. Record the skip.

## Keep

Keep a test only when it answers the six questions: it is the only test that kills a
mutant, or it is a contract test that a fake or a consumer relies on, and its scenario
is realistic under the threat model. A test that exists because a requirement lists it
(an audit log, a security exclusion, a public API) is never kept for that reason alone:
challenge the requirement, and keep the test only when the requirement survives. Record
why.

## Suite practices

Read the suite as a whole and recommend changes in the report. Each recommendation
names the evidence and the place to change. Check:

- **Runner settings:** both kinds of random order (file order and test order within a
  file) with the seed printed. Retries off. A retry only for one known flaky test, with a
  bead for its fix, shown in the job summary, never on a whole job. A timeout per test,
  and parallel runs where the tests are isolated. Temp directories under a per-run base.
- **Isolation by default:** the runner resets mocks, spies, stubbed globals and
  environment variables before each test. Check the setting reaches every project of a
  workspace: root options may not apply to projects with their own config. Prove it with
  a probe test that leaks state on purpose and fails when the next test sees it.
- **CI lanes:** a fast unit lane on every change, an integration lane, mutation testing
  on changed files, and a flaky-test lane for quarantined tests with their issues. A
  check that runs only in the merge queue also runs on pull requests that touch its
  inputs.
- **Coverage settings:** branch coverage on; exclusions that hide code nobody decided to
  skip; a coverage target used as a gate.
- **Shared setup:** global or `autouse` fixtures, a large shared fixture file, or a
  builder that hides the fields a test depends on.
- **Conventions:** test names, file layout, and assertion and mocking libraries that
  differ across the suite for no reason.
- **Snapshots:** snapshot files in total, the largest ones, and how often they are
  updated in bulk.
- **Tooling gaps:** a missing mutation tool, a missing JUnit reporter, or no
  per-test coverage, with the tool from the language's `practice.md`.
