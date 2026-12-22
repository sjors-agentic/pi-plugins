# aws

AWS working guidance as the `aws-guidance` skill, plus two optional MCP servers
for projects doing AWS work.

| Skill | When |
| --- | --- |
| `aws-guidance` | AWS tasks: use AWS MCP when configured and suitable, verify API details against AWS documentation, price with `aws-pricing` or another approved source, and route secrets through the `project-secrets` skill (AWS Secrets Manager through the `aws-secrets-manager` skill from AWS MCP when available). Three references: `cdk.md` (testing and quality concerns for CDK apps and construct libraries: assertions, cdk-nag, diff, drift, cost), `lambda.md` (thin handlers, one middleware model per surface, Powertools for AWS Lambda, OpenTelemetry through the ADOT layer, runtime defaults) and `service-clients.md` (when a library beats the raw SDK for DynamoDB, Valkey, S3, SQS, secrets, Cognito, RDS, OpenSearch, Kinesis, MSK and Bedrock) |

## MCP servers

The plugin adds the servers in [`common/.mcp.json`](https://github.com/sjors-agentic/pi-plugins/blob/main/plugins/aws/common/.mcp.json), with pinned versions.
harness-kit generates the pi MCP declaration (`pi/mcp-servers.ts`) from it, and the package
registers the servers through that generated extension. It skips a name that another extension or
`~/.pi/agent/mcp.json` already provides, so a server of that name in your own `mcp.json` wins.

| Server | Command | Scope |
| --- | --- | --- |
| `aws-mcp` | `uvx mcp-proxy-for-aws-cli@2.0.1 https://aws-mcp.us-east-1.api.aws/mcp --read-only --skip-auth` | AWS documentation search, guided AWS skills, regions and regional availability. `--read-only` hides every tool that can change AWS resources; `--skip-auth` lets the documentation and skill tools work without credentials. Queries go to the AWS-hosted endpoint, and authenticated calls appear in CloudTrail for the signing account |
| `aws-pricing` | `uvx --with botocore[crt] awslabs.aws-pricing-mcp-server@1.1.3`, with `AWS_REGION=us-east-1` by default | AWS Price List queries in `us-east-1` by default and Terraform or CDK cost analysis. Set `AWS_REGION` to use another supported pricing region. The `botocore[crt]` extra loads credentials created by `aws login` |

Both servers start in every session that loads the package, with no check for AWS work. The AWS MCP
Server works without AWS credentials for documentation and guided skills, while AWS Pricing uses the
default AWS credential chain for authenticated pricing queries.

Prerequisites: `uv` on `PATH`, and AWS credentials in the default chain for authenticated calls
(set `AWS_PROFILE` before starting pi to pick a profile).

## Attribution

The guidance adapts the rules file from
[Agent Toolkit for AWS](https://github.com/aws/agent-toolkit-for-aws/blob/main/rules/aws-agent-rules.md)
(Apache-2.0).

## Install

Install the pi package from npm:

```sh
pi install npm:@srobroek/pi-aws-guidance
```
