# Test-first loop

Read when the user asks for test-first work, red-green-refactor, or TDD. What makes a
test worth keeping (public behavior, independent expected values, fidelity, mocks only at
boundaries) is in [verification.md](verification.md) and the `quality-testing` skill; this
guide covers the loop.

## Vertical slices

**Do:** work in tracer bullets: one test, one minimal implementation, repeat. Each test
answers to what the previous cycle taught you.
**Do not:** write all the tests first and then all the implementation. Bulk tests verify
imagined behavior: they test the shape of things, commit to a test structure before the
implementation is understood, and stay green through real changes.

## Tools for the loop

Take the tools from the language's table in the `toolchain-languages` skill's
[concerns.md](https://github.com/sjors-agentic/harness-plugins/blob/main/plugins/toolchain/common/skills/toolchain-languages/references/concerns.md) registry:
the `watch` row for the red-green loop and affected-test selection, and the `assertions` row for
the matcher and diff helpers. Keep the project's existing tool unless the task is a migration.

## Pick the seams

Before the first test, name the seams the tests will use: the public interfaces that the
behavior passes through. For each, state in one line what a test there catches and what
it misses, such as "the `checkout` function: catches pricing and discount rules; misses
the HTTP mapping and the SQL". Prefer existing seams and few of them. When the interface
itself is unsettled or the scope is large, agree the seams with the user or the lead
first; otherwise proceed and report them.

## Red, green, refactor

1. **Red:** write the failing test first and watch it fail for the right reason: the
   assertion fails, not an import error, a typo or a fixture crash. Record the red
   failure message in the pull request or the commit. A test that passes before the
   change proves nothing about it. Each cycle tests one behavior,
   with one logical assertion, through the public interface: check a write through the
   code's own read operation, not by querying the store behind it. One red test per
   behavior: never write many red tests, then one big green step.
2. **Green:** write only the smallest code that makes that same test pass. No
   anticipated future tests, no speculative features. Never edit the test to pass; when
   it changes between red and green, the pull request says why.
3. **Refactor:** only on green, simplify the code this cycle touched, within the
   change's scope. The test set stays unchanged, or is only renamed. Re-run the tests
   after each step.

Commit so a reviewer can check the cycle: the test red at its own commit and green at the
fix commit, or the red output in the pull request. A test never seen failing is unproven.
A bug fix starts red: a regression test that reproduces the bug, or a named earlier check
(type, lint rule, schema) recorded failing on the unfixed code that keeps exercising the
reproducing input after merge; otherwise keep the test. The rules are in the
`quality-testing` skill's `references/maintenance.md`, "Bug fixes and regression tests".

When the behavior already exists and the test passes at once, force the red: break the
code or the fixture on purpose, watch the test fail, then restore it. Diff the file
against a pristine copy (`git diff`, or a copy taken before the edit) to prove that the
break landed and that the restore removed it.

## Make boundaries mockable

At a system boundary, inject the client and give each external operation its own
function, rather than one generic fetcher the mock must branch inside.

Bad:

```ts
const api = { fetch: (endpoint: string, options?: RequestInit) => fetch(endpoint, options) };
// Each test's mock switches on endpoint and method to fake the right response.
```

Good:

```ts
const api = {
  getUser: (id: string) => fetch(`/users/${id}`),
  getOrders: (userId: string) => fetch(`/users/${userId}/orders`),
  createOrder: (data: NewOrder) => fetch("/orders", { method: "POST", body: JSON.stringify(data) }),
};
function processPayment(order: Order, paymentClient: PaymentClient) {
  return paymentClient.charge(order.total);
}
```

Why: each mock returns one shape with no conditional logic, a test shows which endpoints
it exercises, and each endpoint keeps its own types. Whether the boundary deserves a port
at all follows the seam rule in [deep-modules.md](deep-modules.md).

**Exception:** a one-off script calling one endpoint needs no client object; call it
directly and test the script's observable result.
