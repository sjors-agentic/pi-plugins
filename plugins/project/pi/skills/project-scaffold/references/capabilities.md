# Optional capabilities

Offer, never impose. Ask whether the project has the surface at all; skip silently when
it does not. Each capability adds a pinned tool in `mise.toml`, a `Taskfile.yml` task that
`task check` includes, and a CI job. Pin versions at current stable and tell the user.

## HTTP API contract (OpenAPI)

Ask: does the service expose an HTTP API others consume? Server URL (unknown is normal;
use a visible placeholder), contract version (starts `0.1.0`, version of the contract, not of
OpenAPI), organization for the contact.

- File `openapi.yaml` at the root, `openapi: 3.2.0`, with `info` (title, version,
  description, contact name and repo URL, license when published), `servers`, a `health` tag
  and a worked `/health` `getHealth` example so the gate is green before the first endpoint.
- Tools: Redocly CLI (`@redocly/cli`, mise `npm:@redocly/cli`) and `oasdiff` (mise
  `github:oasdiff/oasdiff`), pinned in the project's lockfile or mise config (tool list: `toolchain-api`'s Contract tooling table).
- Source of truth, tasks and required CI gates: `toolchain-api`. Wire these into `task check`:
  `redocly lint openapi.yaml` with a committed `redocly.yaml`, and the breaking-change check
  against the PR base: `git show origin/main:openapi.yaml > "$base"` then
  `oasdiff breaking --fail-on ERR "$base" openapi.yaml`, skipped when the base has no spec.
  Fetch full history in CI (`fetch-depth: 0`).
- If the spec is generated (for example emitted from TypeSpec), commit the output, never edit
  it by hand, and fail CI on `git status --porcelain` over the generated paths.
- Framework adapters (oRPC, FastAPI, Hono, NestJS) use the framework's schemas as validators;
  a drift check compares the OpenAPI the framework generates with the committed `openapi.yaml`.
- gRPC and ConnectRPC services keep `.proto` as the source: `buf lint` (`STANDARD`) and
  `buf breaking --against ".git#ref=${BASE_SHA}"` with the fetched PR base SHA.

## i18n (Inlang / Paraglide)

Ask: which locales ship? Base locale (default `en`)? Where does the Inlang project live
(`project.inlang` at the root, or `apps/web/project.inlang` in a monorepo)?

- `project.inlang/settings.json`: `baseLocale`, `locales` (must include the base), `modules`
  with the Inlang message-format plugin module URL (pin its version), and
  `"plugin.inlang.messageFormat": { "pathPattern": "./messages/{locale}.json" }`.
- Catalogs in `messages/<locale>.json` next to the project directory, starting with
  `{ "$schema": "https://inlang.com/schema/inlang-message-format", "hello_world": "Hello, world" }`.
- A catalog parity check (node script run by `task i18n`) fails when a shipped locale lacks
  its catalog or keys the base has. Node pinned in mise for it.
- Only the base catalog is written at setup; each other locale fails the check until its
  catalog exists, which is intended.

## Accessibility (axe on named routes)

Ask: which surfaces (name, base URL) and routes should be scanned, and which command starts
the dev server and its URL? With no routes yet, record scanning as a gap rather than faking a
route.

- Isolated `.a11y/` package: `package.json` with `@axe-core/playwright` and
  `@playwright/test`, `playwright.a11y.config.ts` (`testDir ./tests`, `testMatch **/*.pw.ts`,
  `webServer` from `web-servers.json`, `reuseExistingServer: !process.env.CI`), a test that
  visits every surface route and asserts `new AxeBuilder({ page }).analyze()` has no
  violations, `surfaces.json` `[{name, baseURL, routes}]`, `web-servers.json`
  `[{command, url, cwd}]`.
- Tasks: install deps with `cd .a11y && bun install --frozen-lockfile`; browser with
  `bunx playwright install chromium` (add `--with-deps` on Linux and CI); run
  `cd .a11y && bunx playwright test --config playwright.a11y.config.ts --pass-with-no-tests`
  (use the config file name you actually created). Bun pinned in mise.
- Keep `.a11y/node_modules/` ignored, and exclude its JSON data files from the formatter.

## Infrastructure: AWS CDK (TypeScript)

Ask first whether Terraform or OpenTofu is the baseline (`toolchain-guide`); CDK
only when application code and AWS constructs are tightly coupled. If chosen:

- Destination `infrastructure/` (repo-relative, ask if different). Generate with the
  CDK's own init: `bunx aws-cdk@<x.y.z> init app --language typescript` in an empty scratch
  directory, then move the result in and drop what the template adds that this repo does not
  need (its own git repo, duplicate lockfiles). Do not template CDK code by hand.
- Tasks: install (`cd infrastructure && bun install --frozen-lockfile`), `synth`
  (`bun run cdk synth`), `diff` (`bun run cdk diff --fail-on=broadening`, needs a read-only AWS
  role, so CI only). The local gate is synth with `cdk-nag` packs applied to the app, plus
  the template assertions; `cdk diff` and `cfn-lint` on `cdk.out` run beside synth in CI.
  Concern tools: `aws-guidance` (`references/cdk.md`).
- Never bootstrap or deploy unless the user asks in this conversation. Credentials for it
  come from `project-secrets` (AWS section), not from files.
- Keep CDK's tests out of the root TypeScript config (exclude `infrastructure/` in the root
  `tsconfig.json` and Biome includes).
