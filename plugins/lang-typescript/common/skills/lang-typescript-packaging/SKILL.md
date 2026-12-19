---
name: lang-typescript-packaging
description: Use for TypeScript monorepo and package layout (project references, tsc -b, exports maps, barrels, catalogs, --define).
---

# TypeScript Packaging

Module design (functions before classes, unions) is `quality-code-design`'s `typescript.md`. This skill is the package and build mechanics.

## Workspace

- Internal dependencies use `"workspace:*"`. Declare every sibling a package imports: with a hoisted `node_modules` an undeclared import still resolves locally and breaks for anyone installing the package alone.
- A root `tsconfig.json` with `"files": []` and `references` to every package is the solution file. Check it with `tsc -b`; `tsc --noEmit` on it checks nothing.
- Every referenced project sets `composite: true` and `declarationMap: true`. `composite` requires every source file to match `include` or `files`; `declarationMap` makes go-to-definition land in the sibling's source.
- Relative paths in a config (`outDir`, `rootDir`, `include`) resolve against the file that declares them, so a base config shared through `extends` must not set them. Set them in each package.
- Source-only internal packages (`exports` pointing at `./src/index.ts`) suit workspaces where every consumer runs TypeScript directly. They cannot be published.
- Catalogs keep one version per dependency: members write `"zod": "catalog:"`. Bun declares the catalog in the root `package.json` under `workspaces`; pnpm in `pnpm-workspace.yaml`.

## The `exports` map is the public API

- Unlisted paths cannot be imported, which keeps internals private. Add a subpath per supported entry point; never export `"./*"` as a shortcut.
- Conditions match in order: `types` first, `default` last.
- Before publishing, and on every PR for a library, run `publint` and `attw --pack .` (`@arethetypeswrong/cli`). Use the project's dev dependency and ask before adding either. API Extractor gates the public surface: see `lang-typescript-quality`.
- `sideEffects: false` lets bundlers drop unused modules. Omit it when importing a module registers something.

## Barrel files

One barrel at the package entry is the public API. Inside a package, import siblings by path: a barrel loads every module it re-exports and creates import cycles (`ReferenceError: Cannot access 'X' before initialization`). Biome's `noBarrelFile` and `noReExportAll` enforce this.

## Build-time flags

```sh
bun build src/main.ts --define __DEBUG__:false --minify-syntax --outdir dist
```

With `declare const __DEBUG__: boolean` in the source. Without `--minify-syntax` (or `--minify`) `if (false)` stays in the output. esbuild takes `--define:__DEBUG__=false`. Check the output for a debug-only string to confirm the branch is gone.
