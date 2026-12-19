# Test budget

Read when a behavior collects many tests, when an agent or a generator wrote the tests,
or when the suite grows faster than the code.

## A budget per behavior

- Each behavior gets one canonical test, plus one test per boundary or error class that
  can fail in a different way. There is no numeric cap: each extra test names the risk
  that it protects and the other tests do not.
- Before you add a test, search the existing tests for the behavior. Extend a
  parametrized case list, update the test that is there, or add nothing.
- Parametrize cases that share setup, action and assertion shape. Keep tests separate
  when the setup or the assertion differs. A case list with mode flags and conditional
  assertions is several tests in one.
- Delete a test when another test already gives its protection. Two tests that run the
  same code are not always redundant: a library's contract test and a consumer's test
  can cover the same lines for different reasons.

## Signs of sprawl

- Many tests make the same claim, copied with different literals.
- Tests break on refactors that keep behavior.
- Large snapshots of incidental output.
- Mock setup longer than the test, or mocks of the module's own collaborators.
- The same scenario at the unit, integration and end-to-end level.
- Tests that run code but would not fail if it returned a wrong value. A mutation run
  finds them ([signals.md](signals.md)).
- Hooks, flags or exports in production code that only tests use.

## Tests from agents and generators

Generated tests recur with the same defects: no assertions, tests of trivial getters,
duplicated assertions, and a failing test discarded when it reveals a real bug.
Coverage-driven generators add tests until coverage rises and never prune the suite.

Rules for every test author, human or agent:

1. Write the behavior list first. Each test maps to one item.
2. Watch every new test fail for the expected reason. For a test of code that already
   works, introduce a controlled fault and confirm that the test fails. Then restore the
   code and check the restore with a diff (the `quality-code-design` skill's
   `test-first.md`).
3. Keep a test only when it protects a named behavior, passes on repeated runs and
   fails for a plausible wrong implementation. The best evidence is a mutant that the
   test kills and no other test kills. Added coverage supports a test; it is not the
   reason to keep it.
4. A failing generated test is a question about the requirement. Check it against the
   requirement before you discard it or weaken it.
5. Remove duplicates before hand-off. Report what each test protects, not how many tests
   you added.
