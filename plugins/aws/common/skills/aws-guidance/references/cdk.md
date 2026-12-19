# AWS CDK testing and quality concerns

Checked 2026-11-16.

Rows follow the spec in
[concerns.md](https://github.com/sjors-agentic/harness-plugins/blob/main/plugins/toolchain/common/skills/toolchain-languages/references/concerns.md). Shared
tools are in
[shared-tools.md](https://github.com/sjors-agentic/harness-plugins/blob/main/plugins/toolchain/common/skills/toolchain-languages/references/shared-tools.md).
Rows below assume a TypeScript CDK app, which most projects use; `Inherits: typescript` takes
that language's tool for the row, and a concern not listed (fuzz, load, coverage and the like) does not apply to an IaC app or follows the language. In a Python app use pytest with `aws_cdk.assertions`, and in
a Go app `awscdk/v2/assertions` with `go test`.

Versions: `aws-cdk-lib` 2.277.0 (2026-11-13) and CLI `aws-cdk` 2.1148.1 (2026-11-11). The CLI
is decoupled from the library: keep the CLI at or above the library release and update it
freely. Pin `aws-cdk-lib` and every `-alpha` package to one version in the project lockfile.

## Concerns

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `test-runner` | `vitest` with `aws-cdk-lib/assertions` (`Template.fromStack`, `hasResourceProperties`, `Match`, `Capture`, `resourceCountIs`, `Annotations.fromStack`) | `node_modules/.bin/vitest --version` · `npm install --save-dev vitest` | every-pr |
| `assertions` | Built-in: `aws-cdk-lib/assertions` (`Template`, `Match`, `Capture`) with the runner's `expect` | Built-in | every-pr |
| `property` | Inherits: typescript | Inherits | - |
| `mutation` | Inherits: typescript | Inherits | diff-pr + scheduled |
| `snapshot` | Built-in: the test runner's snapshot of `Template.fromStack(stack).toJSON()` for stable L3 constructs, with asset hashes normalised | Built-in | every-pr |
| `integration` | `@aws-cdk/integ-runner` with `@aws-cdk/integ-tests-alpha` (`integ.*.ts` apps with `IntegTest`, committed `*.snapshot` directories) for construct libraries; apps run a deploy-and-assert pipeline stage | `node_modules/.bin/integ-runner --version` · `npm install --save-dev @aws-cdk/integ-runner @aws-cdk/integ-tests-alpha` | scheduled |
| `lint` | Inherits: typescript | Inherits | every-pr |
| `format` | Inherits: typescript | Inherits | every-pr |
| `types` | Inherits: typescript | Inherits | every-pr |
| `sast` | `cdk-nag` v3 packs on the app (AwsSolutions, HIPAA, NIST 800-53 r4 and r5, PCI DSS 3.2.1, Serverless) | `npm ls cdk-nag --depth=0` · `npm install --save-dev cdk-nag` | every-pr |
| `dead-code` | Inherits: typescript | Inherits | - |
| `unused-deps` | Inherits: typescript | Inherits | - |
| `api-break` | `jsii-diff` against the last published version, for construct libraries | `node_modules/.bin/jsii-diff --version` · `npm install --save-dev jsii-diff` | every-pr |
| `docs` | `jsii-docgen` for construct libraries; `projen` scaffolds the library | `node_modules/.bin/jsii-docgen --version` · `npm install --save-dev jsii-docgen` | every-pr |
| `iac-plan` | Built-in: `cdk diff --method=change-set --fail-on=broadening` through a read-only role, plus `--fail-on=destructive` for stateful stacks | Built-in | every-pr |
| `iac-drift` | Built-in: a scheduled `cdk drift --fail` | Built-in | scheduled |
| `iac-cost` | `infracost` on `cdk.out` after `cdk synth` (needs an API key; opt-in) | `infracost --version` · `brew install infracost` | on-demand |

## Language-specific

| Topic | Tool | Note |
| --- | --- | --- |
| CloudFormation lint | `cfn-lint` (>= 1.60.1 · 2026-11-12, MIT-0) | Run on `cdk.out/*.template.json` after `cdk synth`; install with `pip install cfn-lint` or `mise use pipx:cfn-lint` |
| Version pinning | `package.json` and lockfile | Pin `aws-cdk-lib` and each `-alpha` package to one version; the CLI is at or above it |

### Assertions test

Assert resources by name and property, not by the whole template:

```ts
import { App } from "aws-cdk-lib"
import { Match, Template } from "aws-cdk-lib/assertions"
import { test } from "vitest"
import { BucketStack } from "../lib/bucket-stack"

const app = new App({ outdir: "cdk.out.test" })
const template = Template.fromStack(new BucketStack(app, "Test"))

test("bucket is encrypted and blocks public access", () => {
  template.hasResourceProperties("AWS::S3::Bucket", {
    BucketEncryption: Match.objectLike({}),
    PublicAccessBlockConfiguration: Match.objectLike({ BlockPublicAcls: true }),
  })
  template.resourceCountIs("AWS::S3::Bucket", 1)
})
```

With Vitest set an explicit `outdir` as above, git-ignore it, or call
`CloudAssembly.cleanupTemporaryDirectories()` in `afterAll`.

### cdk-nag v3 wiring

```ts
import { App, Validations } from "aws-cdk-lib"
import { AwsSolutionsChecks } from "cdk-nag"

const app = new App()
Validations.of(app).addPlugins(new AwsSolutionsChecks(app))
// Per construct, with a reason:
Validations.of(bucket).acknowledge({ id: "AwsSolutions-S1", reason: "Access logs go to the central log bucket" })
```

v3 replaces `NagSuppressions`. Below `aws-cdk-lib` 2.257 stay on cdk-nag 2.x.

### Snapshot normalisation

Replace asset hashes before the comparison, so a rebuilt asset does not change the golden file:

```ts
const json = JSON.stringify(template.toJSON()).replace(/[0-9a-f]{64}/g, "HASH")
expect(JSON.parse(json)).toMatchSnapshot()
```

Also normalise `AssetParameters` keys. Snapshot only stable L3 constructs.
