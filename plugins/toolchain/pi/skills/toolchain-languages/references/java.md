# Java testing and quality tooling

Java has no language plugin yet. A project researches commands and versions before it adopts a tool here, and follows the install policy in [concerns.md](concerns.md): detect a tool, recommend the install command and ask before you install it. Maintenance cells give a minimum version; use the latest release the manager offers. Shared tools are in [shared-tools.md](shared-tools.md).

Checked 2026-11-16.

## Concerns

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `test-runner` | `JUnit Jupiter` | `grep -rl junit-jupiter build.gradle.kts pom.xml` · `testImplementation org.junit.jupiter:junit-jupiter (Maven test scope)` | every-pr |
| `assertions` | `AssertJ` | `grep -rl assertj build.gradle.kts pom.xml` · `testImplementation org.assertj:assertj-core` | every-pr |
| `watch` | Built-in: Gradle continuous build (`gradle test --continuous`) | Built-in | on-demand |
| `property` | `jqwik` | `grep -rl jqwik build.gradle.kts pom.xml` · `testImplementation net.jqwik:jqwik` | every-pr |
| `fuzz` | `Jazzer` | `grep -rl jazzer build.gradle.kts pom.xml` · `testImplementation com.code-intelligence:jazzer-junit` | bounded-pr |
| `mutation` | `PIT` | `grep -rl pitest build.gradle.kts pom.xml` · `Gradle plugin info.solidsoft.pitest or Maven org.pitest:pitest-maven` | diff-pr + scheduled |
| `snapshot` | `ApprovalTests.Java` | `grep -rl approvaltests build.gradle.kts pom.xml` · `testImplementation com.approvaltests:approvaltests` | every-pr |
| `concurrency` | `Lincheck` | `grep -rl lincheck build.gradle.kts pom.xml` · `testImplementation org.jetbrains.lincheck:lincheck` | scheduled |
| `coverage` | `JaCoCo` | `grep -rl jacoco build.gradle.kts pom.xml` · `Gradle jacoco plugin or Maven org.jacoco:jacoco-maven-plugin` | every-pr |
| `benchmark` | `JMH` | `grep -rl jmh build.gradle.kts pom.xml` · `implementation org.openjdk.jmh:jmh-core` | on-demand |
| `flaky-order` | Built-in: JUnit random orderers (`MethodOrderer.Random` with a logged seed) and Surefire `runOrder=random` | Built-in | scheduled |
| `lint` | `PMD` | `grep -rl pmd build.gradle.kts pom.xml` · `Gradle pmd plugin or Maven org.apache.maven.plugins:maven-pmd-plugin` | every-pr |
| `format` | `Spotless` | `grep -rl spotless build.gradle.kts pom.xml` · `Gradle com.diffplug.spotless or Maven com.diffplug.spotless:spotless-maven-plugin` | every-pr |
| `types` | `Error Prone` | `grep -rl errorprone build.gradle.kts pom.xml` · `Gradle net.ltgt.errorprone plugin or Maven com.google.errorprone:error_prone_core` | every-pr |
| `dead-code` | No maintained tool: PMD unused-private rules (`UnusedPrivateField`, `UnusedPrivateMethod`, `UnusedLocalVariable`) and IDE inspections | - | on-demand |
| `unused-deps` | `dependency-analysis-gradle-plugin` | `grep -rl dependency-analysis build.gradle.kts` · `Gradle com.autonomousapps.dependency-analysis plugin` | on-demand |
| `api-break` | `japicmp` | `grep -rl japicmp build.gradle.kts pom.xml` · `Gradle me.champeau.gradle.japicmp or Maven com.github.siom79.japicmp:japicmp-maven-plugin` | every-pr |
| `docs` | Built-in: Javadoc (`javadoc -Xdoclint:all`) | Built-in | every-pr |
