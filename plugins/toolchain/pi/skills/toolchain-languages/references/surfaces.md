# Surface concerns

Checked 2026-11-16.

End-to-end, visual, accessibility and journey checks depend on the product surface, not the
language. Each section below covers one surface and lists the four surface concerns from
[concerns.md](concerns.md) in order. Format rules are in "Surface file format" there.

Journeys stay the agent-validated source of truth; a passing journey's stable steps may become
a deterministic `e2e` spec tagged with the journey id (see the `journeys-guide` skill).

## web

Playwright downloads browsers once per Playwright version into a shared cache that every
project reuses: `~/Library/Caches/ms-playwright` on macOS, `~/.cache/ms-playwright` on Linux
and `%USERPROFILE%\AppData\Local\ms-playwright` on Windows; `PLAYWRIGHT_BROWSERS_PATH`
overrides it. Run `npx playwright install` again only after a Playwright upgrade.
`playwright install --dry-run` downloads nothing and prints each browser's install location;
the browsers are present when that directory exists. In CI, cache that directory keyed on the
Playwright version, or run in the official image `mcr.microsoft.com/playwright:v<version>`,
which ships the browsers.

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `e2e` | `@playwright/test` | `node_modules/.bin/playwright install --dry-run` · `npm i -D @playwright/test && npx playwright install --with-deps` | every-pr + scheduled |
| `visual` | `@playwright/test` `toHaveScreenshot` | `node_modules/.bin/playwright install --dry-run` · `npm i -D @playwright/test && npx playwright install --with-deps` | diff-pr |
| `a11y` | `@axe-core/playwright` with `toMatchAriaSnapshot` | `npm ls @axe-core/playwright --depth=0` · `npm i -D @axe-core/playwright` | every-pr |
| `journey` | Built-in: journeys plugin (`journeys-guide` skill: `journey-verify`, `journey-verify-changed`) driving the running app with `@playwright/mcp` (0.0.85) or `chrome-devtools-mcp` (1.13.0) | Built-in | release + on-demand |

## mobile

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `e2e` | `maestro` | `maestro --version` · `brew install mobile-dev-inc/tap/maestro` | every-pr + scheduled |
| `visual` | Built-in: the platform's snapshot tests (iOS swift-snapshot-testing, Android Paparazzi), both unverified | Built-in | diff-pr |
| `a11y` | Built-in: XCUITest `performAccessibilityAudit` on iOS and the Android Accessibility Test Framework through Espresso (both unverified) | Built-in | every-pr |
| `journey` | Built-in: journeys plugin (`journeys-guide` skill: `journey-verify`, `journey-verify-changed`) driving the simulator or device through a mobile MCP server (none verified) | Built-in | release + on-demand |

## desktop

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `e2e` | `@playwright/test` with `_electron` (experimental) for Electron | `node_modules/.bin/playwright install --dry-run` · `npm i -D @playwright/test && npx playwright install --with-deps` | every-pr + scheduled |
| `visual` | `@playwright/test` `toHaveScreenshot` on the Electron window | `node_modules/.bin/playwright install --dry-run` · `npm i -D @playwright/test && npx playwright install --with-deps` | diff-pr |
| `a11y` | `@axe-core/playwright` on the Electron window | `npm ls @axe-core/playwright --depth=0` · `npm i -D @axe-core/playwright` | every-pr |
| `journey` | Built-in: journeys plugin (`journeys-guide` skill: `journey-verify`, `journey-verify-changed`) driving the app through the surface's driver MCP (none verified) | Built-in | release + on-demand |

## http-api

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `e2e` | `hurl` | `hurl --version` · `brew install hurl` | every-pr + scheduled |
| `journey` | Built-in: journeys plugin (`journeys-guide` skill: `journey-verify`, `journey-verify-changed`) driving the API through an HTTP driver such as `hurl` or `curl` in a shell | Built-in | release + on-demand |

## cli

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `e2e` | `bats-core` | `bats --version` · `brew install bats-core` | every-pr + scheduled |
| `journey` | Built-in: journeys plugin (`journeys-guide` skill: `journey-verify`, `journey-verify-changed`) driving the tool through a shell driver in a disposable directory | Built-in | release + on-demand |
