# C# and .NET testing and quality tooling

C# and .NET have no language plugin yet. A project researches commands and versions before it adopts a tool here, and follows the install policy in [concerns.md](concerns.md): detect a tool, recommend the install command and ask before you install it. Maintenance cells give a minimum version; use the latest release the manager offers. Shared tools are in [shared-tools.md](shared-tools.md).

Checked 2026-11-16.

## Concerns

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `test-runner` | `xUnit v3` | `dotnet list package` · `dotnet add package xunit.v3` | every-pr |
| `assertions` | `AwesomeAssertions` | `dotnet list package` · `dotnet add package AwesomeAssertions` | every-pr |
| `watch` | Built-in: `dotnet watch test` | Built-in | on-demand |
| `property` | `CsCheck` | `dotnet list package` · `dotnet add package CsCheck` | every-pr |
| `fuzz` | `SharpFuzz` | `sharpfuzz --version` · `dotnet tool install --global SharpFuzz.CommandLine` | bounded-pr |
| `fuzz-continuous` | No maintained tool: a scheduled CI job that runs SharpFuzz with AFL++ or libFuzzer and keeps the corpus | - | scheduled |
| `mutation` | `Stryker.NET` | `dotnet stryker --version` · `dotnet tool install dotnet-stryker` | diff-pr + scheduled |
| `snapshot` | `Verify` | `dotnet list package` · `dotnet add package Verify.XunitV3` | every-pr |
| `concurrency` | `Coyote` | `coyote --version` · `dotnet tool install --global Microsoft.Coyote.CLI` | scheduled |
| `coverage` | `coverlet` | `dotnet list package` · `dotnet add package coverlet.collector` | every-pr |
| `benchmark` | `BenchmarkDotNet` | `dotnet list package` · `dotnet add package BenchmarkDotNet` | on-demand |
| `flaky-order` | Built-in: xUnit test-collection parallelism controls (`xunit.runner.json`, `CollectionDefinition(DisableParallelization = true)`) and a seeded custom test-case orderer | Built-in | scheduled |
| `lint` | Built-in: .NET SDK analyzers (Microsoft.CodeAnalysis.NetAnalyzers) with an `.editorconfig` rule set | Built-in | every-pr |
| `format` | `CSharpier` | `dotnet csharpier --version` · `dotnet tool install csharpier` | every-pr |
| `types` | Built-in: nullable reference types with `TreatWarningsAsErrors` | Built-in | every-pr |
| `dep-audit` | Built-in: NuGet Audit (`NuGetAudit` with `NuGetAuditMode=all`) and `dotnet list package --vulnerable --include-transitive` | Built-in | every-pr + scheduled |
| `dead-code` | Built-in: IDE0051, IDE0052 and IDE0060 (unused private members, unread values and unused parameters) enforced in the build | Built-in | every-pr |
| `unused-deps` | No maintained tool: remove a package on a branch and build, comparing `dotnet list package` with the code | - | on-demand |
| `api-break` | Built-in: SDK package validation (`EnablePackageValidation` with `PackageValidationBaselineVersion`) | Built-in | every-pr |
| `docs` | `DocFX` | `docfx --version` · `dotnet tool install --global docfx` | every-pr |
