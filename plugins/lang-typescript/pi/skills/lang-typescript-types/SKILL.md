---
name: lang-typescript-types
description: Use for TypeScript type safety (strict tsconfig flags, exhaustive unions, satisfies, zod at boundaries, OpenAPI codegen).
---

# TypeScript Types

Discriminated unions with `assertNever`, branded types and error causes are in `quality-code-design`'s `typescript.md`. This skill is the compiler settings and the boundary rules. Run the check as in `lang-typescript-quality`.

## Strict compiler flags

```jsonc
{
  "compilerOptions": {
    "strict": true,                          // the default since TS 6.0; keep it explicit
    "noUncheckedIndexedAccess": true,        // arr[i] and record[key] are T | undefined
    "exactOptionalPropertyTypes": true,      // { retries?: number } rejects { retries: undefined }
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "verbatimModuleSyntax": true,            // type-only imports must say `import type`
    "erasableSyntaxOnly": true,              // Node or Bun strips types: no enums, namespaces, parameter properties
    "types": ["node"]                        // TS 6.0+ defaults to []: name the globals you use ("bun", "node")
  }
}
```

- New projects take all of these. On an existing codebase add one flag at a time, fix the errors, and land it apart from feature changes.
- Never loosen a flag to make a check pass. Suppress one line with `// @ts-expect-error <reason>`, which fails once the error is gone, never `// @ts-ignore`.
- Share settings with `"extends"` from a repo base config.

## Patterns

- Derive a string-literal union from the authoritative source rather than keeping a parallel list. Key `Record<Union, ...>` tables off it so a new variant is a compile error until handled.
- `as const satisfies readonly Union[]` rejects a member outside the union but does not catch a missing one. When the list must cover every variant, derive the union from the list: `type Union = (typeof list)[number]`.
- `unknown`, not `any`, for unchecked values; narrow with a type guard or a schema. Every `as` and `!` is an unchecked claim: keep them inside the one function that proves it.

## Validate at trust boundaries with zod

```ts
const Order = z.strictObject({                    // unknown keys are an error
  id: z.string().brand<"OrderId">(),
  email: z.email(),                               // zod 4; zod 3 wrote z.string().email()
  lines: z.array(z.object({ sku: z.string(), quantity: z.int().positive() })).min(1),
})
type Order = z.infer<typeof Order>
const result = Order.safeParse(body)             // z.prettifyError(result.error) for the message
```

Apply a schema only at trust boundaries: external HTTP or IPC responses typed `unknown`, query and form parsing, config from disk, queue or storage messages. Pass the parsed type inward; do not re-parse internal values. Derive the type with `z.infer`, never declare both by hand.

## Types generated from an API schema

```sh
npx openapi-typescript ./openapi.yaml -o ./src/api/schema.d.ts
```

Pair it with `openapi-fetch` (`createClient<paths>()`). Commit the output and regenerate in CI with a `git diff --exit-code` drift check (`quality-code-design`'s `contracts.md`). Generated types are compile-time only: validate responses at runtime when the server is not yours.
