# CI for business rules

Read when you set up or change the CI jobs that check rules: environment drift, the
reference checker, bundle verification, the per-engine suites and engine pins. The cases
are in [testing.md](testing.md). Workflow structure, pinning and the single required gate
follow the `ci-github-actions` skill.

## The jobs

| Job | Runs | Fails when |
| --- | --- | --- |
| `environment` | Regenerate the descriptor set, the profile manifests and the environment files from the published JSON Schemas | `git status --porcelain -- <generated dirs>` is not empty, or the generator refuses a scope |
| `check` | The reference checker over every rule file; bundle build and verification | Any issue (printed as `file:line:col: message`), a descriptor set that does not match its manifest, or a wrong slot type |
| `engines` | The case suite and the canonical-JSON vector on each selected engine, one matrix cell each, with the bundle from `check` | A case of the engine's role fails, the vector differs, or the checkers of record disagree on a standalone expression |
| `conformance` | cel-spec's simple tests on every engine, against the committed failure baseline | An engine has no results, or its failure set changed |
| `authoring-tests` | `cel-expr eval -tests` over the typed test cases, with a verified `cel-expr` release | A case fails. Coverage is report-only |
| `ci-gate` | The one required check, over every job above | Any job failed |

- **environment:** the drift check covers new untracked files too, which
  `git diff --exit-code` misses.
- **check:** the checker prints every issue in every file and exits non-zero if it found
  any. The host adds the rule's path in its file (`flow.yaml#/gates/review/requires/0`).
- **bundle verification:** a re-check writes new bytes for the same rule, so never compare
  a bundle's bytes with a rebuilt one. Verify that the profile digest equals the
  canonical-JSON digest of the current manifest, that the checker is a checker of record,
  that each payload's and each source's SHA-256 match, and that every rule file has an
  entry. A stale entry fails, and the error names the command that rebuilds it.
- **engines:** each engine reads the same case files and bundle, in its own cell, so a
  missing engine is a failed job.
- **conformance:** fails only on a missing engine or a changed failure set. Update the
  baseline on purpose, in its own commit, with the reason.
- Rule jobs follow the repository's test tiers (the `ci-github-actions` skill's
  `references/tests-in-ci.md`): to skip them on unrelated changes, use a
  `dorny/paths-filter` job and list the skipped jobs in the gate's allowed skips, never
  a `paths:` filter on the trigger.

## Locally and in CI

The same Task tasks run on a laptop and in CI. A laptop runs the fast steps for the
work at hand; CI runs every step whose inputs the pull request changes (see the tiers
above), and the nightly runs them all.

| Step | On a laptop | In CI |
| --- | --- | --- |
| Regenerate the environment | `task rules-gen` after a schema change; commit the output with it | `rules-drift` fails on any difference |
| Check the rules | `task rules-check` before each commit that touches a rule | `check` |
| Bundle build and verification | `task rules-bundle`, if the project commits the bundle | `check`, which uploads it |
| The case suite | The host engine's runner, such as `task rules-suite -- python` | Every selected engine |
| Conformance | After an engine bump, before the pull request | Every pull request that changes an engine, the case files, the bundle or the baseline; the nightly runs it in full |

```yaml
version: '3'

tasks:
  rules-gen:
    desc: Regenerate the rules environment from the schemas.
    cmds:
      - uv run python tools/rules_gen.py schemas/ rules/scopes.yaml --out rules/generated
      - buf build rules/generated/proto --exclude-source-info -o rules/generated/types.binpb

  rules-drift:
    desc: Fail when regenerating changes the committed output.
    cmds:
      - task: rules-gen
      - |
        test -z "$(git status --porcelain -- rules/generated)" || { git status --porcelain -- rules/generated; exit 1; }

  rules-check:
    desc: Check the rules against the generated environment.
    cmds:
      - go run ./tools/celcheck check --generated rules/generated rules/

  rules-bundle:
    desc: Build and verify the rules bundle.
    cmds:
      - go run ./tools/celcheck bundle --generated rules/generated --out rules/generated/bundle rules/
      - go run ./tools/celcheck verify --generated rules/generated --sources rules/ rules/generated/bundle
```

The generated directory is written literally in each command, not in `vars:`: a `GENERATED=other` argument on the command line overrides a global variable, and would send both generation and the `git status` drift check away from the committed directory, so stale committed output could pass.

`tools/rules_gen.py` and `tools/celcheck` stand for the project's own generator and
reference checker.

## Pinning and engine bumps

- Pin every engine exactly: `go.mod` (cel-go and its policy module), `uv.lock`
  (`cel-expr-python`), `Cargo.lock` with `=` requirements (`cel-core`), the JS lockfile
  (`@bufbuild/cel`). Pin the tools in `mise.toml`.
- The manifest's `checkers_of_record` names the checker versions. A bump of a checker of
  record changes the manifest, so the profile digest changes and every bundle entry goes
  stale: the bump's pull request regenerates the environment and rebuilds the bundle.
- A bump of any engine reruns `engines` and `conformance`. A changed failure set fails
  `conformance` until a reviewed baseline update lands with the bump.
- One updater owns the pins (Renovate or Dependabot), with a cooldown.
- Install `cel-expr` only from a release whose checksum, cosign signature and SLSA
  provenance you verified (`cosign verify-blob` on `checksums.txt`, `sha256sum -c`,
  `slsa-verifier verify-artifact`). Never `go install …@latest` in CI.
