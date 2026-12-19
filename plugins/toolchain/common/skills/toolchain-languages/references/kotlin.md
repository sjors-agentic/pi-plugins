# Kotlin testing and quality tooling

Kotlin has no language plugin yet. A project researches commands and versions before it adopts a tool here, and follows the install policy in [concerns.md](concerns.md): detect a tool, recommend the install command and ask before you install it. Maintenance cells give a minimum version; use the latest release the manager offers. JVM tools shared with Java are in [java.md](java.md); shared tools are in [shared-tools.md](shared-tools.md).

Checked 2026-11-16.

## Concerns

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `test-runner` | `Kotest` | `grep -rl kotest build.gradle.kts` · `testImplementation io.kotest:kotest-runner-junit5` | every-pr |
| `assertions` | `Kotest assertions` | `grep -rl kotest-assertions build.gradle.kts` · `testImplementation io.kotest:kotest-assertions-core` | every-pr |
| `watch` | Built-in: Gradle continuous build (`gradle test --continuous`) | Built-in | on-demand |
| `property` | `Kotest property` | `grep -rl kotest-property build.gradle.kts` · `testImplementation io.kotest:kotest-property` | every-pr |
| `fuzz` | Inherits: java | Inherits | bounded-pr |
| `mutation` | `PIT` | `grep -rl pitest build.gradle.kts` · `Gradle plugin info.solidsoft.pitest` | diff-pr + scheduled |
| `snapshot` | Inherits: java | Inherits | every-pr |
| `concurrency` | Inherits: java | Inherits | scheduled |
| `coverage` | `Kover` | `grep -rl kover build.gradle.kts` · `Gradle org.jetbrains.kotlinx.kover plugin` | every-pr |
| `benchmark` | Inherits: java | Inherits | on-demand |
| `flaky-order` | Built-in: Kotest `specExecutionOrder = Random` and JUnit random orderers | Built-in | scheduled |
| `lint` | `detekt` | `grep -rl detekt build.gradle.kts` · `Gradle io.gitlab.arturbosch.detekt plugin` | every-pr |
| `format` | `ktlint` | `ktlint --version` · `brew install ktlint` | every-pr |
| `types` | Built-in: Kotlin compiler with `allWarningsAsErrors` and `explicitApi()` for libraries | Built-in | every-pr |
| `dead-code` | No maintained tool: Kotlin compiler unused warnings, IntelliJ inspections and detekt `UnusedPrivateMember` | - | on-demand |
| `unused-deps` | `dependency-analysis-gradle-plugin` | `grep -rl dependency-analysis build.gradle.kts` · `Gradle com.autonomousapps.dependency-analysis plugin` | on-demand |
| `api-break` | `binary-compatibility-validator` | `grep -rl binary-compatibility-validator build.gradle.kts` · `Gradle org.jetbrains.kotlinx.binary-compatibility-validator plugin` | every-pr |
| `docs` | `Dokka` | `grep -rl dokka build.gradle.kts` · `Gradle org.jetbrains.dokka plugin` | every-pr |
