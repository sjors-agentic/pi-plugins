# toolchain

Toolchain, backend, infrastructure and operations defaults, as skills the model
loads when the description matches.

Every skill is listed and triggers on its description. `toolchain-guide` maps each situation to
the skill to read.

| Skill | When |
| --- | --- |
| `toolchain-guide` | Stack, package manager, task runner, frontend and infrastructure picks, and the router to the other skills |
| `toolchain-languages` | How to choose a library or tool, defaults that hold in every language, and where the per-language standards live (`lang-<language>-libraries`) |
| `toolchain-api` | API style (REST/OpenAPI, gRPC, Connect, GraphQL, events, webhooks, MCP), spec versions, contract ownership, design rules, security baseline, API test tools |
| `toolchain-quality-observability` | OpenTelemetry by default, and one scanner per gate: secrets, dependency audit, static analysis, dead code, duplication, containers and IaC, CI workflows, SBOM |
| `shell-language` | Shell portability, quoting, command safety, shellcheck |
| `terraform-language` | Terraform, OpenTofu and HCL conventions |
| `infrastructure-tfstate-guard` | Any Terraform or OpenTofu state operation or `*.tfstate` edit |
| `ci-github-actions` | GitHub Actions workflows: one required gate, matrices, concurrency, SHA-pinned actions, attestation, caches |
| `ops-toolchain-cache-policy` | Shared, bounded download and compiler caches; worktree build output |
| `ops-no-global-cargo-target` | Setting `CARGO_TARGET_DIR` or `[build].target-dir` to a global directory |

## No hooks

The plugin ships no extension: `infrastructure-tfstate-guard` and `ops-no-global-cargo-target` are
guidance only. To keep a hard gate on Terraform state, add a `tool_call` gate or a permission rule in
your own pi setup.

## Install

Install the pi package from npm:

```sh
pi install npm:@srobroek/pi-toolchain
```
