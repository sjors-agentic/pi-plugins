---
name: lang-typescript-quality
description: Use to run TypeScript/JavaScript install, lint, format, tsc or tsc -b, and test checks with the project toolchain.
---

# TypeScript Quality

Run the checks from the package or workspace root (the directory with `package.json`), in this order. Stop at the first failing step, fix it, rerun that step, then continue. Prefer the project's own scripts (`bun run check`, `npm run lint`) when it defines them; otherwise:

| Step | Command |
| --- | --- |
| Install | `bun install --frozen-lockfile`, `pnpm install --frozen-lockfile`, `npm ci` or `yarn install --immutable`, as the lockfile says |
| Lint and format check | The project's configured tools; Biome (`biome check .`) for an unconfigured project. ESLint or Prettier only for a named gap, such as type-aware rules |
| Type check | `tsc -b` when `tsconfig.json` has `references`, otherwise `tsc --noEmit` |
| Test | The project's test script (`bun test`, `vitest run`, `npm test`) |
| Coverage | `vitest run --coverage`, or `bun test --coverage --coverage-reporter=lcov` (lines and functions only) |
| Fix | `biome check --write PATHS`; `eslint --fix` and `prettier --write` for the gap |

- After an edit that spans files or changes an exported signature, run the type check once before handing back: the project's `typecheck` script, else `tsc --noEmit -p .`, or `tsc -b` for project references.
- Run tools through the project's package manager (`bunx`, `pnpm exec`, `npx`) and never let it download a tool the project does not have.
- `tsc --noEmit` on a root `tsconfig.json` with `"files": []` and `references` checks nothing and passes; use `tsc -b`. `tsc -b --verbose` says why a project rebuilt.
- `strict` is on by default since TypeScript 6. Do not loosen options to make a check pass; flags worth adding are in `lang-typescript-types`.
- TypeScript 7 has no stable programmatic API. API Extractor, TypeDoc, typescript-eslint and the Bun Stryker runner need the TypeScript 6 API: keep a `@typescript/typescript6` alias (or `typescript@^6`) beside it. Run the framework-aware checker, not only `tsc`.
- Run configured `knip` for unused files, exports and dependencies.
- Complexity: Biome `noExcessiveCognitiveComplexity` set to error with `maxAllowedComplexity` 15. Its default severity is information, so it never fails until you raise it. Add no second complexity gate.
- Dependency audit: `bun audit` or `npm audit` on every PR and on a schedule; review before `bun audit fix`.
- Mutation: `stryker run --mutate <changed files>` with incremental mode on pull requests (report-only, with the covered source of changed or deleted tests included), the full run in the release-candidate gate only (`lang-typescript-testing` covers the Bun runner).
- Published libraries: `api-extractor run` against the committed `.api.md`, plus `attw --pack .` and `publint` on every PR.
- Install policy: detect a tool with the first command in its row of `references/testing.md` or `references/quality.md` in `lang-typescript-libraries`, recommend the install command and ask before adding a dependency. A missing, unapproved tool means that step did not run.
- A test runner that finds no tests did not test anything; report it, not a pass.
- Fix mode on `.` rewrites files outside the task. Pass the touched paths and revert incidental rewrites.
- A missing `package.json`, `tsconfig.json` or tool means that step did not run. Report it as not run.

## Workspaces

Narrow to the touched package, then run the whole workspace before handing off a change to shared code:

```sh
bun run --filter '@shop/api' test
tsc -b packages/api            # type-checks api and the projects it references
```

CI structure, the `ci-gate` job and action pinning: `ci-github-actions`.
