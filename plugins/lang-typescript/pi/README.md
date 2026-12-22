# lang-typescript

TypeScript and JavaScript skills: the install, lint, type-check and test commands to run
through the shell tool and in CI, test-runner idioms, monorepo and package layout, the
type-safety rules, and the Bun and Node profiler and benchmark tooling. The type-safety rules are
in `lang-typescript-types`. Formatter config per language is in the `project-scaffold` skill's `formatters.md`.

## Install

Install the pi package from npm:

```sh
pi install npm:@srobroek/pi-lang-typescript
```

## Skills

Each skill is listed to the model and loads from its own description; there is no router skill.
The profiling skill is also reached through the `quality` plugin's `quality-profiling` skill.

The plugin ships these skills:

- `lang-typescript-libraries`: compare Node and Bun library defaults before writing
  code; web, data, messaging, AWS, telemetry, AI, CLI, testing and security references.
- `lang-typescript-quality`: frozen-lockfile install, the configured formatter/linter
  (Biome default for unconfigured projects; ESLint for a named gap), `tsc -b` or
  `tsc --noEmit`, and the configured test script, in that order; workspace filters and CI.
- `lang-typescript-testing`: use the project's configured test runner (Bun test for
  Bun projects; Vitest is an alternative), module mocks, snapshots, msw, fake timers,
  fast-check; `references/practice.md` has tool choices, bad tests with fixes, and defaults by use case.
- `lang-typescript-packaging`: project references and `tsc -b`, `exports` maps, barrel
  files, catalogs, `--define` dead-code removal.
- `lang-typescript-types`: strict tsconfig flags, union and `satisfies` patterns, zod at
  trust boundaries, openapi-typescript.
- `lang-typescript-profiling`: Bun and Node `--cpu-prof`, `--heap-prof`, heap snapshots,
  mitata, tinybench. The method is the `quality` plugin's `quality-profiling` skill.
