# Ruby testing and quality tooling

Ruby has no language plugin yet. A project researches commands and versions before it adopts a tool here, and follows the install policy in [concerns.md](concerns.md): detect a tool, recommend the install command and ask before you install it. Maintenance cells give a minimum version; use the latest release the manager offers. Shared tools are in [shared-tools.md](shared-tools.md).

Checked 2026-11-16.

## Concerns

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `test-runner` | `RSpec` | `bundle exec rspec --version` · `bundle add rspec --group test` | every-pr |
| `assertions` | Built-in: RSpec expectations (`expect(...).to`) or Minitest assertions | Built-in | every-pr |
| `watch` | `watchexec` | `watchexec --version` · `mise use watchexec` | on-demand |
| `property` | `prop_check` | `bundle info prop_check` · `bundle add prop_check --group test` | every-pr |
| `fuzz` | `Ruzzy` | `gem list ruzzy` · `gem install ruzzy` | bounded-pr |
| `fuzz-continuous` | No maintained tool: a scheduled CI job that runs Ruzzy with a kept corpus | - | scheduled |
| `mutation` | `mutant` | `bundle exec mutant --version` · `bundle add mutant-rspec --group test` | diff-pr + scheduled |
| `snapshot` | `rspec-snapshot` | `bundle info rspec-snapshot` · `bundle add rspec-snapshot --group test` | every-pr |
| `concurrency` | No maintained tool: stress tests that repeat concurrent code in `Thread` or `Ractor` loops on a shuffled schedule | - | scheduled |
| `coverage` | `SimpleCov` | `bundle info simplecov` · `bundle add simplecov --group test` | every-pr |
| `benchmark` | `benchmark-ips` | `bundle info benchmark-ips` · `bundle add benchmark-ips --group development` | on-demand |
| `flaky-order` | Built-in: RSpec `config.order = :random` with `--seed` and `--bisect`, and Minitest's default random order | Built-in | scheduled |
| `lint` | `RuboCop` | `bundle exec rubocop --version` · `bundle add rubocop --group development` | every-pr |
| `format` | `RuboCop` | `bundle exec rubocop --version` · `bundle add rubocop --group development` | every-pr |
| `types` | `Steep` | `bundle exec steep --version` · `bundle add steep --group development` | every-pr |
| `dep-audit` | `bundler-audit` | `bundle exec bundler-audit --version` · `bundle add bundler-audit --group development` | every-pr + scheduled |
| `dead-code` | `debride` | `gem list debride` · `gem install debride` | on-demand |
| `unused-deps` | No maintained tool: remove a gem on a branch and run the test suite, comparing `Gemfile` with the code | - | on-demand |
| `duplication` | `flay` | `gem list flay` · `gem install flay` | on-demand |
| `api-break` | No maintained tool: diff the public RBS or Sorbet RBI signatures between the last release and the branch in review | - | every-pr |
| `docs` | `YARD` | `bundle exec yard --version` · `bundle add yard --group development` | every-pr |
