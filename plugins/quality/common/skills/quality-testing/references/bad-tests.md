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
