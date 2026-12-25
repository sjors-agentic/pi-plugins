# Bad tests and their fixes

Read when you write, review or prune tests and need a concrete example of a test to
refuse. Each entry shows a bad test, the reason it fails, and the fix. The examples use
TypeScript with Vitest; the patterns hold in every language. Framework pitfalls are in
the `lang-<language>-testing` skill's `references/practice.md`.

## Checks that code is gone

```ts
test("legacy export is gone", async () => {
  const mod = await import("./billing")
  expect("legacyTotal" in mod).toBe(false)
})
```

The build and the deleted call sites already prove the removal. The test protects no
behavior and stays in the suite forever. Delete it together with `legacyTotal` and the
tests of `legacyTotal`. When the removal is a requirement, test the outcome:

```ts
test("the retired v1 endpoint answers 410 Gone", async () => {
  const res = await app.request("/v1/invoices")
  expect(res.status).toBe(410)
})
```

## Expected value copied from the code

```ts
test("adds VAT", () => {
  const net = 100
  expect(withVat(net)).toBe(net + net * VAT_RATE)
})
```

The test repeats the formula, so a wrong rate or a wrong formula passes. Write the value
that the requirement gives:

```ts
test("adds 21% VAT to a net amount", () => {
  expect(withVat(100)).toBe(121)
})
```

## Mocked collaborators and call checks

```ts
test("checkout", async () => {
  const repo = { load: vi.fn().mockResolvedValue(cart), save: vi.fn() }
  await checkout(repo, "c1")
  expect(repo.load).toHaveBeenCalledWith("c1")
  expect(repo.save).toHaveBeenCalledTimes(1)
})
```

The test checks the call graph, which callers never see. A cache in front of `load`
breaks it, and a `save` of the wrong state passes it. Use a fake and check the state that
callers see:

```ts
test("checkout marks the cart paid", async () => {
  const repo = new InMemoryCarts([cart])
  await checkout(repo, "c1")
  expect((await repo.load("c1")).status).toBe("paid")
})
```

## Checks around the interface

```ts
test("create stores the user", async () => {
  await users.create({ email: "a@example.com" })
  const rows = await db.query("SELECT email FROM users")
  expect(rows).toEqual([{ email: "a@example.com" }])
})
```

The test depends on the table layout although `users.findByEmail` exists. Check through
the read operation:

```ts
test("a created user can be found by email", async () => {
  await users.create({ email: "a@example.com" })
  expect(await users.findByEmail("a@example.com")).toMatchObject({ email: "a@example.com" })
})
```

## Copies instead of parameters

```ts
test("slug of an empty string", () => expect(slug("")).toBe(""))
test("slug of one word", () => expect(slug("Hello")).toBe("hello"))
test("slug of two words", () => expect(slug("Hello World")).toBe("hello-world"))
```

The three tests differ only in data. Use one parametrized test with readable case names:

```ts
test.each([
  { input: "", expected: "" },
  { input: "Hello", expected: "hello" },
  { input: "Hello World", expected: "hello-world" },
])("slug($input) is $expected", ({ input, expected }) => {
  expect(slug(input)).toBe(expected)
})
```

## Logic in the test

```ts
test.each(sampleOrders)("discount for %o", (order) => {
  if (order.total > 100) expect(discount(order)).toBe(10)
  else expect(discount(order)).toBe(0)
})
```

The test re-implements the rule, and the case list hides which boundary it checks.
State each case and its expected value:

```ts
test.each([
  { total: 100, expected: 0 },
  { total: 101, expected: 10 },
])("a $total total gets a $expected discount", ({ total, expected }) => {
  expect(discount(anOrder({ total }))).toBe(expected)
})
```

## Sleeps

```ts
test("debounced save runs once", async () => {
  editor.type("a")
  editor.type("b")
  await new Promise((resolve) => setTimeout(resolve, 600))
  expect(store.saves).toBe(1)
})
```

The test is slow, and it fails on a loaded machine. Control the clock:

```ts
test("debounced save runs once", async () => {
  vi.useFakeTimers() // afterEach(() => vi.useRealTimers()) restores the clock
  editor.type("a")
  editor.type("b")
  await vi.advanceTimersByTimeAsync(500)
  expect(store.saves).toBe(1)
})
```

## Elapsed-time assertion

```ts
test("render is fast", () => {
  const started = Date.now()
  render(bigDoc)
  expect(Date.now() - started).toBeLessThan(200)
})
```

The bound fails on a loaded runner, and raising it only moves the flake. Elapsed-time
bounds are the most common flake in the fleet's suites. Count the work that makes it
slow:

```ts
test("render parses each section once", () => {
  const parser = countingParser()
  render(bigDoc, { parser })
  expect(parser.calls).toBe(bigDoc.sections.length)
})
```

A real time budget belongs in a benchmark lane, not in a test that gates merges.

## Output parsed line by line

```ts
test("doctor --json reports ok", async () => {
  const { stdout } = await run(["doctor", "--json"])
  expect(JSON.parse(stdout.split("\n")[0]).ok).toBe(true)
})
```

The test passes when the command prints a second document or plain text after the
first. Parse the whole output, as the consumer does:

```ts
test("doctor --json prints one ok document", async () => {
  const { stdout } = await run(["doctor", "--json"])
  expect(JSON.parse(stdout)).toMatchObject({ ok: true })
})
```

## Human output parsed where a structured mode exists

```python
def test_doctor_reports_missing_tool(cli):
    out = cli("doctor").stdout
    assert "uv: missing" in out
```

The test pins the renderer's wording, and breaks when the text changes while the
behavior holds. Assert on the structured envelope instead, and add a `--json` mode if the
command has none:

```python
def test_doctor_reports_missing_tool(cli):
    report = json.loads(cli("doctor", "--json").stdout)
    assert report["checks"]["uv"]["status"] == "missing"
```

Keep at most one text-format test per command, for the renderer itself. Parsing human
output is the exception and needs a stated reason.

## No assertion

```ts
test("parses the config", () => {
  parseConfig(readFixture("config.toml"))
})
```

The test passes for any result that does not throw. Assert the outcome:

```ts
test("parses the port and the host", () => {
  expect(parseConfig('port = 8080\nhost = "localhost"')).toEqual({ port: 8080, host: "localhost" })
})
```

## Several behaviors in one test

```ts
test("cart", () => {
  const cart = new Cart()
  cart.add(apple)
  expect(cart.total()).toBe(1.5)
  cart.remove(apple)
  expect(cart.isEmpty()).toBe(true)
  expect(() => cart.remove(apple)).toThrow(NotInCart)
})
```

A failure does not say which behavior broke, and later checks depend on earlier steps.
Write one test for each behavior:

```ts
test("adding an item adds its price to the total", () => { /* ... */ })
test("removing the last item empties the cart", () => { /* ... */ })
test("removing an item that is not in the cart throws NotInCart", () => { /* ... */ })
```

## Hidden test data

```ts
test("rejects an overdrawn account", async () => {
  const account = await accounts.load("acct-42") // seeded by a global fixture
  expect(() => account.withdraw(50)).toThrow(Overdrawn)
})
```

The outcome depends on a balance that the test does not show. Build the data in the
test:

```ts
test("rejects a withdrawal larger than the balance", () => {
  const account = anAccount({ balance: 20 })
  expect(() => account.withdraw(50)).toThrow(Overdrawn)
})
```

## Checks that the type checker already makes

```ts
test("an invoice has a string id", () => {
  const invoice: Invoice = makeInvoice()
  expect(typeof invoice.id).toBe("string")
})
```

`tsc` already proves the type. Delete the test. Test runtime validation of untrusted
input instead:

```ts
test("rejects a payload without an id", () => {
  expect(InvoiceSchema.safeParse({ total: 10 }).success).toBe(false)
})
```

## Tampering

```diff
-  expect(roundTotal(10.005)).toBe(10.01)
+  expect(roundTotal(10.005)).toBe(10)
-  expect(parse(input).count).toBe(3)
+  expect(parse(input).count).toBeDefined()
```

The first change edits the expected value to match new output. The second one loosens
the assertion so that any count passes. Without a requirement that changed the
behavior, keep the assertions and fix the code. When the requirement did change, name
it in the pull request and keep an exact expected value.

## Snapshot of a whole object

```ts
test("renders the invoice", () => {
  expect(buildInvoice(order)).toMatchSnapshot()
})
```

The snapshot holds hundreds of lines, timestamps and ids. Reviewers accept each update
without reading it. Assert the part that the behavior is about:

```ts
test("the invoice lists each line with its total", () => {
  const invoice = buildInvoice(anOrder({ lines: [{ sku: "A", qty: 2, price: 3 }] }))
  expect(invoice.lines).toEqual([{ sku: "A", total: 6 }])
})
```

## A list of everything

```python
def test_doctor_reports_every_check(bare_host):
    codes = [finding.code for finding in run_doctor(bare_host)]
    assert sorted(codes) == snapshot(["BH001", "BH002", "BH003", "BH004"])
```

The expected value lists every item that a registry or catalog holds: checks, codes,
tools, commands, providers, packages, routes. It is a literal or a snapshot, and the test
compares the whole aggregate with `==`. Every change that adds or renames an item
edits that one value, so pull requests that pass alone fail together in a merge queue.
A snapshot tool only automates writing the list: its update accepts whatever the code
emits. Derive the expected set from the source the code reads, and assert per item:

```python
@pytest.mark.parametrize("check", CHECKS, ids=lambda check: check.code)
def test_a_missing_tool_fires_its_own_check_once(check, host_without):
    findings = run_doctor(host_without(check.tool))
    assert [f.fix for f in findings if f.code == check.code] == [check.fix]


def test_every_emitted_code_is_declared(bare_host):
    declared = {check.code for check in CHECKS}
    assert {f.code for f in run_doctor(bare_host)} <= declared
```

- Parametrize the cases from the registry.
- Assert invariants per item. Every check whose tool is absent fires once, with its own
  declared fix. The registry declares every emitted code. The catalog holds every tool.
- For one effect, compare with a baseline run in the same test. With
  `before = codes(host)` and `after = codes(host.without("git"))`, assert that the
  finding was absent before and is the only change:
  `assert GIT_CHECK.code not in before` and `assert after == before | {GIT_CHECK.code}`.

Derive the expectation from the declaration (`CHECKS`), and check the behavior against
it. An expectation derived from the code path the test exercises proves nothing, like
pasted output ([good-tests.md](good-tests.md), "Expected values").

## A skip that hides a missing dependency

```python
pcre2 = pytest.importorskip("pcre2")
```

When CI lacks the dependency, every case skips and the test passes forever: 238 cases of
one test were skipped this way until an audit read the summary. Make the dependency a
dev dependency and import it unconditionally, or fail the run when a required test
skips. A fixture that cannot get its resource (a second CPU, a service) fails with a
clear message; it does not skip.

## A test that reads the host

```python
def test_install_refuses_bad_checksum():
    assert find_tool("freecadcmd") is None  # true only on a host without FreeCAD
```

The result depends on what is installed on the machine, a `PATH` shim or a trusted config
file. Two such tests started failing after someone installed a tool on a shared worker.
Give the test its own lookup inputs: set `PATH` to a temp directory with only the fakes
it needs (`monkeypatch.setenv("PATH", str(bin_dir))`).

## A comparison that normalizes away what it checks

```python
def is_current(committed, generated):
    return strip(committed, "line") == strip(generated, "line")
```

Dropping the field from both sides before comparing also accepts a committed file where
the field is missing or `0`. When a check normalizes its input, validate what it dropped
first (a schema check), and test the field-missing case, not only the field-moved case.

## A mapping where order matters

```python
assert dict(report.facts) == {"name": "a", "version": "1"}
```

A dict comparison cannot catch a wrong order or a duplicate. When the order or the count
is part of the behavior, assert the sequence: `assert report.facts == [("name", "a"),
("version", "1")]`.

## A proxy instead of the observable

```python
def test_model_reads_the_snapshot(build):
    assert build(snapshot=True).cache_key != build(snapshot=False).cache_key
```

The key changed, but nothing shows the model read the file. Assert the observable the
requirement names: the bytes the model read in both builds. Likewise, `not
path.exists()` is not proof of deletion: it is also false when the lookup fails with a
permission or I/O error. Confirm absence only on "not found".

## A hand-written parser of a standard format

A hand-written TOML or JSON reader needs its own tests, and they prove only that it agrees
with their author. Use the standard parser (`tomllib`, the `toml` crate, `JSON.parse`) and
test the policy on top of it.

## Slow, wasteful, vacuous and unproven tests (C1 to C27)

Don't write these. Each has the same ID in the `quality-test-audit` skill's
`references/challenger.md`, which holds the detection commands, and an idiom per
language in `lang-<language>-testing`'s `references/practice.md`, "Challenger patterns".
Budgets are in [test-budget.md](test-budget.md).

### C1 A resource rebuilt per test

Don't build a binary, migrate a database, parse a corpus, rebuild a record, start a
process or compile a regex in every test or case. One flow test rebuilt its record per
parametrize case: 40 to 60 s a case, 1,341 s for the file. A fresh migrated SQLite per
test set a 1.7 to 2.4 s floor across 11 test binaries. Fix: build once at the widest
scope that keeps tests isolated, and give each test a copy, a transaction or an
immutable value ([test-budget.md](test-budget.md), "Build each resource once"). A shared
mutable resource is a flake source.

### C2 A limit tested at its real size

Don't build 2,000 parts to test a 2,000-part bound: the two cases took 106 s and 59 s.
Fix: inject a small limit (a test-only constant or a constructor parameter) and test at
the limit and one past it.

### C3 A generator re-run per drift test

Don't re-run the generator in each drift test: each took 100 to 164 s, about 19 min in
total. Fix: one CI step runs the generator, then `git diff --exit-code -- <generated
paths>` and requires an empty `git status --porcelain -- <generated paths>`. Keep at most one test per generator for logic the diff can't show, on a
session fixture that generates once.

### C4 A hand-rolled schema or contract checker

Don't write a checker for required keys or a test per config file. Fix: Sourcemeta
`jsonschema validate <schema> <fixtures>` (plus `metaschema` and `lint`) in CI and
`check-jsonschema` in pre-commit ([standard-tools.md](standard-tools.md)).

### C5 Two third-party engines cross-checked

Don't assert that two validators agree on every fixture and mutation (59 s): it tests
the libraries, not your code. Fix: delete it, or keep one smoke case on PRs and run the
full set nightly.

### C6 A wall-clock assertion or in-test ceiling

Don't assert elapsed time or put a deadline in a test. A 150 s build ceiling failed at
150.04 s on a slow runner and blocked a release PR; "still running after 15 s" failed a
full suite. Fix: delete it. Hangs belong to the runner's timeout (nextest
`slow-timeout`, pytest-timeout). Speed belongs to a report-only benchmark: CodSpeed
simulation, or walltime in any repository with no spend guard (a one-line comment on why
a benchmark needs walltime is optional). See also "Elapsed-time assertion" above.

### C7 A binary built inside a test body

Don't run `cargo build`, `go build` or a bundler inside a test: whichever test first
needs the binary on a cold runner pays for the build. Fix: prebuild once per CI job
(`cargo build --examples`, a nextest archive) and pass the path to the tests.

### C8 A parametrize explosion

Don't run every input of a class on every PR. Fix: one case per class on PRs; the rest
in the nightly tier.

### C9 A crash or kill at every boundary

Don't kill the process at each of the N write boundaries on PRs (686 s for one file).
Fix: one case per boundary class on PRs; the full matrix nightly.

### C10 A silent skip on a missing input

Don't `skip` when an input is absent. A contract test skipped without `origin/main`
in a shallow clone, so only a reviewer caught 12 deltas that lost their
citation. Fix: fail, or `xfail(strict=True, reason=...)`, and provide the input in CI
(`fetch-depth: 0`). See also "A skip that hides a missing dependency" above.

### C11 A vacuous assert after a default flip

Don't keep "off, no finding" assertions after the default turns the feature off: they
pass whatever the code does. Fix: start each test from the state that produces the
finding, then break the behaviour and count the failures. One repair recorded "16 of 17
fail with the mapping broken"; the survivor needs a reason.

### C12 A test that copies a version pin

Don't repeat a pinned version in a test: it goes stale on the next bump. Fix: read the
pin from its one source, or call the entry point that uses it. Renovate owns the value.

### C13 Repeated runs, static proofs and tests of tests

Don't run a deterministic function twice and compare, prove a static property at the
OS level, scan source structure a linter covers, or test that a test exists. Fix: delete
it, and name the lint rule or static checker that holds the property
([test-budget.md](test-budget.md), "Tests of tests"). Keep a gate run with planted
objects, a planted violation it must catch and a clean twin it must pass: that is a
control.

### C14 An empty selection that passes

Don't let a marker or filter that selects nothing pass the gate. Fix: treat pytest exit
code 5 as a failure, run nextest with `--no-tests=fail`, and never pass
`--passWithNoTests`.

### C15 A fuzz or property case that never reaches its subject

Don't count a case whose input is rejected before the code under test runs: 23 new fuzz
cells passed without reaching the function. A passing test that never reaches its
subject is worse than none. Fix: generate inputs the subject accepts, and assert on the
subject's result inside each case. A counter checked once after the run passes with one
hit among many misses; Hypothesis `event()` only reports.

### C16 A subprocess per test

Don't start a process per test to call your own code. Five race tests at about 1 s each
dropped to 0.02 to 0.15 s in process. Fix: call the code in process, or share one process
per module.

### C17 Test and production configuration diverge

Don't test a build the product doesn't ship. A corpus suite ran the PCRE2 interpreter
while the binary uses the JIT: 3 to 9 times slower, and not what ships. Fix: build the
system under test with the production configuration (JIT, features, opt level), or name
the reason in the test.

### C18 Two tiers replaying the same goldens

Don't replay the same inputs against the same goldens in two tiers (a Rust golden tier
and a CI script). Fix: when a scoped mutation run shows identical catches, delete one.

### C19 A coverage report written as a test

Don't write a test that reports coverage and kills no mutant: it is a dashboard. Fix:
delete it, or move it to a report job.

### C20 A test optimised before it was profiled

Don't tune the test first. One pathological pattern (variable-length lookbehinds, so no
JIT) cost most of a suite's time; raising the opt level gained only 3 to 10%. Fix:
profile (`py-spy`, `samply`, `go tool pprof`), then fix the hot spot, often in the
product, with byte-identical output.

### C21 A rule no input reaches

Don't count a corpus as covering a rule whose token appears in no document or example:
its mutation survives. Fix: report it as a coverage gap, separate from slowness, and add
one minimal case.

### C22 A test never seen failing

Don't merge a test nobody saw fail: it may pass whatever the code does. Fix: write it
first and watch it fail on its assertion, not on an import error, a typo or a fixture
crash. Record the red output in the pull request or the commit.

### C23 A regression or guard test that passes without its fix or guard

Don't keep a regression test that stays green with the fix reverted, or an optimisation
test that stays green with the optimisation removed: one guard test passed without its
guard and guarded nothing. Fix: reverse only the target fix's hunks once, in a disposable
worktree (the `test-challenger` agent does it), see the test fail on its assertion, and
rewrite it until it does. A test of an optimisation asserts the work it skips.

### C24 A stale xfail or skip

Don't leave an `xfail`, `skip` or `ignore` in place after the fix lands: the red test
never got its green. Fix: remove the marker and keep the test as the regression guard.
Delete it only with a replacement test's failing-revert artifact. For a known bug with
an open bead, use a strict xfail: it fails once the bug is fixed and forces the cleanup.

### C25 An optimisation tested by the clock

Don't time a cache, guard or short-circuit. Fix: count the work at a fixed limit (33
engine calls with the guard, 867 without); each case goes red on its own when its guard
is removed.

### C26 A test that passes under the wrong rule

Don't write a tie-break test that passes under either rule. Fix: flip the rule once; when
the test stays green, choose inputs on which the two rules disagree.

### C27 A derived artefact left stale

Don't change a source without its digest, binding or generated code: one spec edit broke
a digest binding in 3 of 6 CI shards. Fix: regenerate in the same commit, and run the
regenerate-and-diff (`<regenerate> && git diff --exit-code -- <paths>`, then an empty
`git status --porcelain -- <paths>`) as a pre-commit hook.

## Patterns from the transcripts (B-204–B-207)

- Don't pin a count ("number of contracts", "number of files"): it fails on every legitimate addition. Fix: delete it. A test that forces a bad input into a third-party checker tests the checker; record one red run in the pull request instead.
- Don't assert a subprocess result without its evidence: `assert (rc, out) == (0, "0 issues.\n")` threw stderr away and left two ejections without a cause. Fix: put the command, return code, stdout and stderr in the failure message.
- Don't shell out to a tool with global state (a lock file, a shared cache) under `-n`. Fix: give it its own cache and temp dir, or move the tool out of the unit suite into a CI step.
- Don't leave an opt-in marker (`gate_run`, `slow`, `nightly`) that no schedule runs: it is a dead test. Fix: map every excluded marker to a scheduled job, and check it in review.
- Don't keep tests of code that is no longer exposed on pull requests. Fix: delete them with the code, or tier them nightly.
