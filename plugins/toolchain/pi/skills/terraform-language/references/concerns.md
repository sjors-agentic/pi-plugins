# Terraform and OpenTofu testing and quality concerns

Checked 2026-11-16.

Rows follow the spec in
[concerns.md](../../toolchain-languages/references/concerns.md). Shared tools are in
[shared-tools.md](../../toolchain-languages/references/shared-tools.md). Terraform
is 1.17.2 (BSL); OpenTofu is 1.13.9 (MPL-2.0). Commands below use `terraform`; replace
it with `tofu` unless a row says otherwise.

## Concerns

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `test-runner` | Built-in: `terraform test` (1.6 or newer) or `tofu test`; plan runs with `mock_provider`, `override_resource`, `override_data` and `override_module` for unit tests | Built-in | every-pr |
| `assertions` | Built-in: `assert` blocks in `run` blocks and `expect_failures` | Built-in | every-pr |
| `snapshot` | Built-in: `terraform show -json` of a saved plan, compared with a committed golden file | Built-in | on-demand |
| `integration` | Built-in: `terraform test` apply runs in a sandbox account | Built-in | scheduled |
| `lint` | `tflint` with the bundled terraform ruleset and the provider ruleset (aws, azurerm or google) | `tflint --version` · `mise use tflint` | every-pr |
| `format` | Built-in: `terraform fmt -check -recursive` | Built-in | every-pr |
| `types` | Built-in: `terraform validate` | Built-in | every-pr |
| `sast` | `checkov` on code and on plan JSON from `terraform show -json` | `checkov --version` · `mise use pipx:checkov` | every-pr |
| `dep-audit` | Built-in: a committed `.terraform.lock.hcl` made with `terraform providers lock -platform=...` for every CI and developer platform | Built-in | every-pr + scheduled |
| `dead-code` | `tflint` with `terraform_unused_declarations` | `tflint --version` · `mise use tflint` | every-pr |
| `unused-deps` | `tflint` with `terraform_unused_required_providers` | `tflint --version` · `mise use tflint` | every-pr |
| `duplication` | No maintained tool: review repeated resource blocks and extract a module | - | - |
| `api-break` | No maintained tool: a native test that pins the old module outputs and input names, semver for releases, and `moved` blocks for renames | - | every-pr |
| `docs` | `terraform-docs` through pre-commit-terraform | `terraform-docs --version` · `mise use terraform-docs` | every-pr |
| `iac-plan` | Built-in: `terraform plan -out=tfplan` and `terraform show`, rendered on the PR | Built-in | every-pr |
| `iac-drift` | Built-in: a scheduled `terraform plan -detailed-exitcode -lock=false` (exit 0 no change, 1 error, 2 drift) | Built-in | scheduled |
| `iac-cost` | `infracost` (needs `infracost auth login`; opt-in) | `infracost --version` · `brew install infracost` | on-demand |

## Language-specific

| Topic | Tool | Note |
| --- | --- | --- |
| Test layout | `tests/*.tftest.hcl` | One file per behavior group; `command = plan` for unit runs |
| Negative tests | `expect_failures` | List the variable, check or resource that must fail |
| Module registry | Terraform Registry and OpenTofu Registry | Evaluate official, community and custom modules before you write one |
