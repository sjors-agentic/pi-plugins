# TypeScript quality libraries

Choose lint, format, type, audit, API-break and docs tools by capability; `lang-typescript-quality` owns the check commands. Test tools are in [testing.md](testing.md); crypto, secrets, SBOM and image scanning are in [defaults.md](defaults.md).
Follow the install policy in `toolchain-languages` `concerns.md`: detect with the first command, recommend the install command, and ask before you add a dependency. Install commands use `npm i -D`; use the project's package manager equivalent (`bun add -d`, `pnpm add -D`).

Checked 2026-11-16.

## Concerns

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `lint` | `@biomejs/biome` (`biome check`), with import sorting and complexity rules on | `node_modules/.bin/biome --version` · `npm i -D @biomejs/biome` | every-pr |
| `format` | `@biomejs/biome` (`biome format`) for every language it formats in the installed version | `node_modules/.bin/biome --version` · `npm i -D @biomejs/biome` | every-pr |
| `types` | Built-in: `tsc --noEmit`, or `tsc -b` when `tsconfig.json` has `references` | Built-in | every-pr |
| `dep-audit` | Built-in: `bun audit` (Bun 1.4 adds `bun audit fix`) or `npm audit` | Built-in | every-pr + scheduled |
| `dead-code` | `knip` | `node_modules/.bin/knip --version` · `npm i -D knip` | every-pr |
| `unused-deps` | `knip` | `node_modules/.bin/knip --version` · `npm i -D knip` | every-pr |
| `complexity` | `@biomejs/biome` rule `noExcessiveCognitiveComplexity` set to error with `maxAllowedComplexity` 15 | `node_modules/.bin/biome --version` · `npm i -D @biomejs/biome` | every-pr |
| `api-break` | `@microsoft/api-extractor` with a committed `.api.md` report as the public surface gate | `node_modules/.bin/api-extractor --version` · `npm i -D @microsoft/api-extractor` | every-pr |
| `docs` | `typedoc` with validation and `treatWarningsAsErrors` | `node_modules/.bin/typedoc --version` · `npm i -D typedoc` | every-pr |

## Language-specific

| Topic | Default | Use instead when | Avoid (why) |
| --- | --- | --- | --- |
| Import sorting | Biome `organizeImports` assist | `eslint-plugin-import` rules only for a named gap | A sorter plugin beside Biome's: they fight over order |
| Package correctness | `@arethetypeswrong/cli` (>= 0.18.5) and `publint` (>= 0.3.25) before publishing and on every PR for a library | None | Hand-reviewing `exports` maps only; see `lang-typescript-packaging` |
| TypeScript 6 API alias | A `@typescript/typescript6` alias (or `typescript@^6`) beside `typescript` 7 for typescript-eslint, TypeDoc, API Extractor and the Bun Stryker runner | Drop it once each tool supports the TypeScript 7 API | Pinning the whole project to TypeScript 6 for one tool; TypeScript 7.0 has no stable programmatic API |

## Placement

Where each check runs: (a) pre-commit, (b) pull request, (c) nightly or RC, (d) skill or agent only. The places, analysis classes and overlap map are in `toolchain-languages`' `concerns.md`.

| Concern | (a) pre-commit | (b) pull request | (c) nightly or RC | (d) skill only |
| --- | --- | --- | --- | --- |
| `format` | `biome format` | `biome ci` | - | - |
| `lint` | `biome check` (`biome ci` in hooks) | `biome ci` | - | ESLint only for a named gap |
| `types` | - | `tsc --noEmit` or `tsc -b` | - | - |
| `dep-audit` | - | `bun audit` or `npm audit` | Rescan on a schedule | - |
| `dead-code` | - | Knip, whole repository, findings kept in changed files; trusted PRs only (it loads the repository's config and plugins) | Knip whole repository against a baseline | `ts-prune`, `depcheck` and `unimported` are stale or covered by Knip |
| `unused-deps` | - | Knip, as above | - | - |
| `complexity` | - | Biome `noExcessiveCognitiveComplexity` 15 as error | Whole repository against a baseline | ESLint with sonarjs, only for a named gap |
| `duplication` | - | `jscpd`, report only | Whole repository against a baseline | - |
| `api-break` | - | API Extractor report diff | - | - |
| `docs` | - | `typedoc` with `treatWarningsAsErrors` | - | - |

Import cycles: dependency-cruiser (c), only when the repository has a `.dependency-cruiser.*` config. Madge is stale: do not add it.

## Rules

- One tool per gate. Every finding or suppression needs an owner, reason and expiry; scan periodically because advisories change.
- Biome is the default wherever it can be. Add ESLint or Prettier only for a named gap, and report the gap.
- Treat dead-code and duplication results as review evidence, not deletion authority; exclude generated and vendor output.
- Keep the project's configured checker; new modules stay clean under strict mode.

## Sources

- [Biome](https://biomejs.dev/), [Biome complexity rule](https://biomejs.dev/linter/rules/no-excessive-cognitive-complexity/), [ESLint](https://eslint.org/), [typescript-eslint](https://typescript-eslint.io/), [Oxlint](https://oxc.rs/docs/guide/usage/linter.html), [Prettier](https://prettier.io/).
- [Semgrep licensing](https://semgrep.dev/blog/2024/important-updates-to-semgrep-oss), [Opengrep](https://github.com/opengrep/opengrep), [eslint-plugin-security](https://github.com/eslint-community/eslint-plugin-security).
- [bun audit](https://bun.com/docs/pm/cli/audit), [npm audit](https://docs.npmjs.com/cli/commands/npm-audit), [Knip](https://knip.dev/), [unimported status](https://github.com/smeijer/unimported), [jscpd](https://github.com/kucherenko/jscpd).
- [API Extractor](https://api-extractor.com/), [Are the Types Wrong?](https://github.com/arethetypeswrong/arethetypeswrong.github.io), [publint](https://publint.dev/), [TypeDoc](https://typedoc.org/), [typedoc-plugin-markdown](https://typedoc-plugin-markdown.org/), [Registry metadata](https://registry.npmjs.org/).
