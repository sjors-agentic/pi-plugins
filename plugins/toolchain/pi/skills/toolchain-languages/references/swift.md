# Swift testing and quality tooling

Swift has no language plugin yet. A project researches commands and versions before it adopts a tool here, and follows the install policy in [concerns.md](concerns.md): detect a tool, recommend the install command and ask before you install it. Maintenance cells give a minimum version; use the latest release the manager offers. Shared tools are in [shared-tools.md](shared-tools.md).

Checked 2026-11-16.

## Concerns

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `test-runner` | Built-in: Swift Testing (`import Testing`) run by `swift test --xunit-output` | Built-in | every-pr |
| `assertions` | Built-in: Swift Testing `#expect` and `#require` | Built-in | every-pr |
| `watch` | `watchexec` | `watchexec --version` · `mise use watchexec` | on-demand |
| `property` | No maintained tool: parameterised `@Test(arguments:)` over generated inputs from a seeded generator whose seed is logged on failure | - | every-pr |
| `fuzz` | Built-in: libFuzzer through `swiftc -sanitize=fuzzer` (Linux and open-source toolchains) | Built-in | bounded-pr |
| `mutation` | `Muter` | `muter --version` · `brew install muter-mutation-testing/formulae/muter` | diff-pr + scheduled |
| `snapshot` | `swift-snapshot-testing` | `grep -rl swift-snapshot-testing Package.swift` · `.package(url: "https://github.com/pointfreeco/swift-snapshot-testing", from: "1.19.7") in Package.swift` | every-pr |
| `concurrency` | Built-in: ThreadSanitizer (`swift test --sanitize=thread`) with Swift 6 language mode and complete strict concurrency checking | Built-in | scheduled |
| `coverage` | Built-in: `swift test --enable-code-coverage` with `llvm-cov` export | Built-in | every-pr |
| `benchmark` | `package-benchmark` | `grep -rl package-benchmark Package.swift` · `.package(url: "https://github.com/ordo-one/package-benchmark", from: "1.38.2") in Package.swift` | on-demand |
| `flaky-order` | Built-in: `swift test --parallel` and `--num-workers`, the `.serialized` trait in Swift Testing, and repeated CI runs of the same suite | Built-in | scheduled |
| `integration` | No maintained tool: service containers in CI or a compose file started before `swift test`; no Swift Testcontainers binding in the shared table | - | every-pr |
| `lint` | `SwiftLint` | `swiftlint --version` · `brew install swiftlint` | every-pr |
| `format` | `swift-format` | `swift format --version` · `brew install swift-format` | every-pr |
| `types` | Built-in: Swift compiler in Swift 6 language mode with `-warnings-as-errors` and complete strict concurrency | Built-in | every-pr |
| `memory-safety` | Built-in: AddressSanitizer and UndefinedBehaviorSanitizer (`swift test --sanitize=address,undefined`) | Built-in | every-pr |
| `dep-audit` | No maintained tool: GitHub Dependabot alerts on `Package.resolved` (SwiftPM support unverified) and a manual check of resolved versions against OSV.dev | - | every-pr + scheduled |
| `dead-code` | No maintained tool: compiler unused warnings with `-warnings-as-errors` | - | on-demand |
| `unused-deps` | No maintained tool: compare the target dependencies in `Package.swift` with the `import` lines in each target | - | on-demand |
| `api-break` | Built-in: `swift package diagnose-api-breaking-changes <baseline>` | Built-in | every-pr |
| `docs` | `DocC` | `swift package plugin generate-documentation --help` · `.package(url: "https://github.com/swiftlang/swift-docc-plugin", from: "1.5.0") in Package.swift` | every-pr |
