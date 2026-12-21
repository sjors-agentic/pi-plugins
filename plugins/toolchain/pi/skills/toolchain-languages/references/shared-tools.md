# Shared tools

Checked 2026-11-16.

Tools that work the same in every language. A language's `## Concerns` table points here
with `Shared: <id>`. The install policy is in [concerns.md](concerns.md). The Maintenance
cell is a minimum version. `Family` marks a tool with one binding per language, listed in its
section; `Service` marks a hosted service without releases.

## Tools

| Id | Tool | Concerns | Maintenance | Run | Use with |
|---|---|---|---|---|---|
| testcontainers | Testcontainers | integration | Family: [Testcontainers](#testcontainers) | every-pr | pact |
| contracts | Contract gate per API style | contract | Family: [Contracts by API style](#contracts-by-api-style) | every-pr + scheduled | pact, oasdiff, schemathesis |
| pact | Pact (required for significant internal service-to-service traffic) | contract | Family: [Pact](#pact) | every-pr | testcontainers, oasdiff |
| buf | Buf CLI | contract | >= 1.75.0 · 2026-10-22 · active | every-pr | pact |
| json-schema-diff | json-schema-diff (Atlassian, draft-07 only) | contract | >= 1.0.0 · 2025-11-21 · maintenance | every-pr | schemathesis |
| graphql-inspector | GraphQL Inspector | contract | >= 7.0.4 · 2026-11-13 · active | every-pr | - |
| asyncapi-cli | AsyncAPI CLI | contract | >= 6.3.1 · 2026-11-16 · active | every-pr | pact |
| schemathesis | Schemathesis | api-schema | >= 4.33.4 · 2026-11-12 · active | bounded-pr + scheduled | oasdiff, hurl |
| hurl | Hurl | integration | >= 8.1.0 · 2026-10-28 · active | every-pr | schemathesis |
| oasdiff | oasdiff | api-break, contract | >= 1.38.0 · 2026-11-14 · active | every-pr | schemathesis |
| k6 | k6 | load | >= 2.4.0 · 2026-11-12 · active | scheduled | - |
| osv-scanner | OSV-Scanner | dep-audit | >= 2.7.1 · 2026-11-09 · active | every-pr + scheduled | - |
| oss-fuzz | OSS-Fuzz | fuzz-continuous | Service: open-source projects only | scheduled | clusterfuzzlite |
| clusterfuzzlite | ClusterFuzzLite | fuzz, fuzz-continuous | >= v1 · 2026-02-12 · maintenance | bounded-pr + scheduled | oss-fuzz |
| semgrep | Semgrep CE | sast | >= 1.185.0 · 2026-11-10 · active | scheduled | codeql |
| opengrep | Opengrep | sast | >= 2.0.0 · 2026-11-13 · active | scheduled | codeql |
| codeql | CodeQL CLI | sast | >= 2.27.4 · 2026-11-02 · active | scheduled | semgrep, opengrep |
| lizard | Lizard | complexity | >= 1.26.0 · 2026-11-10 · active | every-pr | - |
| jscpd | jscpd | duplication | >= 5.4.3 · 2026-11-08 · active | every-pr | - |
| gitleaks | Gitleaks | sast | >= 8.30.1 · 2026-03-21 · active | every-pr | - |

Pick one SAST engine as the default (`semgrep` or `opengrep`) for deep scans, nightly or pre-release; ast-grep rules cover the fast per-PR patterns; `codeql` adds depth in CI for
the languages it supports and runs nightly and on main releases, never on a pull request or in the merge queue (trigger policy: `delivery-git-workflow`,
`references/repo-setup-parallel-agents.md`, section 3a). `gitleaks` covers secrets only, so it
never replaces a language's code scanner.

Detect and install: take the tool from the project's dev dependencies or `mise.toml` first. Where neither has
it: `uv tool install schemathesis semgrep lizard`, `npm install --save-dev json-schema-diff
@graphql-inspector/cli @asyncapi/cli jscpd`, `brew install` for the rest. Opengrep is a release binary
(verify its checksum); CodeQL runs through `github/codeql-action` pinned by SHA in CI. In a TypeSpec project,
take `oasdiff`, `schemathesis` and the other contract-tool pins from `toolchain-api`. Run Schemathesis only
against a disposable environment, k6 only against one sized and approved for the load.

## Tradeoffs

- **sast**: Semgrep CE for fast local runs and custom rules (Semgrep-maintained rules carry a restrictive
  licence since 2024-12-13, so write or vendor your own); Opengrep for the same rule format from a
  community fork without that licence (younger, smaller rule set); CodeQL for data-flow analysis in CI
  (needs a build for compiled languages, slower). Default to Semgrep CE or Opengrep with project-owned
  rules and add CodeQL where the repository is eligible.
- **load**: k6 (JavaScript scenarios, thresholds as gates; AGPL-3.0, running it is fine). Locust when the
  team writes Python. `oha` for a quick HTTP check. Gatling for JVM teams.
- **contract**: schema gates per API style are the default. Pact is required when two or more services you
  own call each other and deploy independently; never for public or third-party consumers. Specmatic fits
  an OpenAPI-first workflow. PactFlow bi-directional is paid SaaS with a weaker guarantee than a verified pact.
- **fuzz-continuous**: OSS-Fuzz for open-source projects. ClusterFuzzLite for private repositories and
  PR-time fuzzing (no JavaScript support; code-change mode on pull requests is the `fuzz` concern, batch
  mode on a schedule is `fuzz-continuous`).
- **dep-audit**: OSV-Scanner across lockfiles and ecosystems. Grype (with Syft) for container images and
  SBOMs. Trivy only from verified artifacts pinned by digest (see `toolchain-quality-observability`).

## Contracts by API style

A schema gate per API style on every PR; add Pact where the condition below holds. Database migrations are
persistence, not contracts: gate them with squawk, Atlas or pgroll.

| Style | Default gate | Required add-on | Run |
|---|---|---|---|
| HTTP/OpenAPI | `oasdiff` against the base branch (TypeSpec projects: severity file in `toolchain-api`); Schemathesis, never against production | Pact with Broker and `can-i-deploy` when internal services call each other | oasdiff every-pr; Schemathesis bounded-pr + scheduled |
| gRPC, protobuf, Connect | `buf breaking --against '.git#branch=main'` and `buf lint` | Pact with `pact-protobuf-plugin` for internal gRPC | every-pr |
| GraphQL | `graphql-inspector diff` | - | every-pr |
| Events | Registry compatibility mode `BACKWARD` or `FULL` (transitive when consumers lag) plus `asyncapi validate`; Apicurio Registry is the open default; SNS, SQS and EventBridge have no registry, so diff the JSON Schema | Pact V4 message pacts for internal pairs | every-pr |
| Webhooks | Payload in OpenAPI `webhooks` or AsyncAPI, same diff; Standard Webhooks tests for signature, stale timestamp, key rotation, deduplication | - | every-pr |
| Plain JSON Schema | Additive-only and sealed-property gates in `toolchain-api` | Shared-contract gate in `toolchain-api` when two languages consume it | every-pr |
| JSON-RPC over stdio, MCP servers | Scripted peer with a frame corpus; committed `tools/list` snapshot diff (`toolchain-api`) | - | every-pr |

## Pact

Required when two or more services you own call each other over HTTP, gRPC or messages and deploy
independently:

1. Run a self-hosted Pact Broker (Postgres plus `pactfoundation/pact-broker` pinned by digest, with
   `PACT_BROKER_DATABASE_CLEAN_ENABLED=true`).
2. Consumer tests use the library's in-process mock server; clear `./pacts` first and run stateful consumer
   tests serially. Publish with the git SHA as version and the branch. Pass the broker token through
   `fnox exec`, never on the command line.
3. Provider verification starts the provider image with Testcontainers, waits on its health check, and
   handles provider states over an HTTP callback. Select consumer versions with `mainBranch`,
   `matchingBranch` and `deployedOrReleased`; enable pending and work-in-progress pacts so a new consumer
   test never breaks the provider build; publish results from CI only. Broker webhooks trigger verification.
4. Run `pact-broker can-i-deploy` before each deploy and `record-deployment` after it.
5. `@pact-foundation/pact` needs Node 22+ on glibc; Alpine is unsupported.

## Testcontainers

Real dependencies in disposable containers for integration tests. Each language's `integration` row names
it as `Shared: testcontainers`. Packages: `testcontainers` (npm, PyPI, crates.io), `testcontainers-go`.

- Any Docker-API daemon works (Docker, Podman, Colima, OrbStack); point the library at it with `DOCKER_HOST`.
  Detect with `docker info`.
- Keep Ryuk, the reaper, on; disable it only in a sandbox that forbids the mount, and then clean up in teardown.
- Container reuse is opt-in per developer machine, never in CI: it hides ordering bugs.
- Wait on a readiness check and read the mapped port; never hard-code a host port.
- Use compose or CI service containers when the stack is long-lived or shared by many test processes.
- A run without Docker reports "not run", never a pass.
