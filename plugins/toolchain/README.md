# toolchain

Toolchain, backend, infrastructure and operations defaults, as skills the model
loads when the description matches.

Every skill is listed and triggers on its description. Skills in other plugins (the `lang-*`
skills, `architecture-repositories`, `project-scaffold`, `quality-code-design`) name `toolchain-api`,
`toolchain-languages` and the `ci-*` and `ops-*` skills, so none of them is hidden.
`toolchain-guide` maps each situation to the skill to read.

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

## Changes from omp

On omp these were rules. Three were tool-triggered (TTSR) rules that fired on a
matching shell command or file edit; here every rule is a skill, and the regex
triggers are gone.

- `infrastructure-tfstate-guard` interrupted `terraform state rm/mv/push`, `rm`
  of a `*.tfstate` file, and redirects over `terraform.tfstate`. To keep a hard
  gate, add permission rules (test each pattern before relying on it):

  ```jsonc
  {
    "permissions": [
      { "action": "edit", "resource": "**/*.tfstate", "effect": "deny" },
      { "action": "edit", "resource": "**/*.tfstate.*", "effect": "deny" },
      { "action": "shell", "resource": "terraform state rm *", "effect": "ask" },
      { "action": "shell", "resource": "terraform state mv *", "effect": "ask" },
      { "action": "shell", "resource": "terraform state push *", "effect": "ask" },
      { "action": "shell", "resource": "tofu state rm *", "effect": "ask" },
      { "action": "shell", "resource": "tofu state mv *", "effect": "ask" },
      { "action": "shell", "resource": "tofu state push *", "effect": "ask" }
    ]
  }
  ```

- `ops-no-global-cargo-target` advised on edits that set a global Cargo target
  directory in `.cargo/config.toml`, shell profiles, mise config or CI workflows.
- `toolchain-guide` no longer mentions the omp `prefer-tools-advisory` and
  `dep-manifest-advisory` extensions, which are not ported.
- References to other rules and skills name the skill (`quality-code-design` is in
  the quality plugin; `chezmoi-editor` is not in this repository).

## Install
Install the Pi package from npm:

```sh
pi install npm:@srobroek/pi-toolchain
```

```sh
opencode plugin add 'github:sjors-agentic/harness-plugins::path:plugins/toolchain/opencode'
```

Claude Code install the same skills from this repository's marketplace:

```sh
claude plugin marketplace add sjors-agentic/harness-plugins
claude plugin install toolchain@harness-plugins

```
