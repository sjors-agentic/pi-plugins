# PHP testing and quality tooling

PHP has no language plugin yet. A project researches commands and versions before it adopts a tool here, and follows the install policy in [concerns.md](concerns.md): detect a tool, recommend the install command and ask before you install it. Maintenance cells give a minimum version; use the latest release the manager offers. Shared tools are in [shared-tools.md](shared-tools.md).

Checked 2026-11-16.

## Concerns

| Concern | Default | Detect/install | Run |
|---|---|---|---|
| `test-runner` | `PHPUnit` | `vendor/bin/phpunit --version` · `composer require --dev phpunit/phpunit` | every-pr |
| `assertions` | Built-in: PHPUnit assertions (`assertSame`, `assertEquals`) | Built-in | every-pr |
| `watch` | `watchexec` | `watchexec --version` · `mise use watchexec` | on-demand |
| `property` | `Eris` | `composer show giorgiosironi/eris` · `composer require --dev giorgiosironi/eris` | every-pr |
| `fuzz` | `PHP-Fuzzer` | `composer show nikic/php-fuzzer` · `composer require --dev nikic/php-fuzzer` | bounded-pr |
| `fuzz-continuous` | No maintained tool: a scheduled CI job that runs PHP-Fuzzer with a kept corpus | - | scheduled |
| `mutation` | `Infection` | `vendor/bin/infection --version` · `composer require --dev infection/infection` | diff-pr + scheduled |
| `snapshot` | `spatie/phpunit-snapshot-assertions` | `composer show spatie/phpunit-snapshot-assertions` · `composer require --dev spatie/phpunit-snapshot-assertions` | every-pr |
| `concurrency` | No maintained tool: stress tests that repeat concurrent code (parallel, Swoole or Fibers) on a shuffled schedule | - | scheduled |
| `coverage` | `PCOV` | `php -m` · `pecl install pcov` | every-pr |
| `benchmark` | `PHPBench` | `vendor/bin/phpbench --version` · `composer require --dev phpbench/phpbench` | on-demand |
| `flaky-order` | Built-in: PHPUnit `--order-by=random` with `--random-order-seed` | Built-in | scheduled |
| `lint` | `PHP_CodeSniffer` | `vendor/bin/phpcs --version` · `composer require --dev squizlabs/php_codesniffer` | every-pr |
| `format` | `PHP-CS-Fixer` | `vendor/bin/php-cs-fixer --version` · `composer require --dev friendsofphp/php-cs-fixer` | every-pr |
| `types` | `PHPStan` | `vendor/bin/phpstan --version` · `composer require --dev phpstan/phpstan` | every-pr |
| `dep-audit` | Built-in: `composer audit` | Built-in | every-pr + scheduled |
| `dead-code` | `dead-code-detector` | `composer show shipmonk/dead-code-detector` · `composer require --dev shipmonk/dead-code-detector` | on-demand |
| `unused-deps` | `composer-dependency-analyser` | `vendor/bin/composer-dependency-analyser --version` · `composer require --dev shipmonk/composer-dependency-analyser` | every-pr |
| `api-break` | `Roave BackwardCompatibilityCheck` | `vendor/bin/roave-backward-compatibility-check --version` · `composer require --dev roave/backward-compatibility-check` | every-pr |
| `docs` | `phpDocumentor` | `phpdoc --version` · `curl -fsSL -o phpDocumentor.phar https://github.com/phpDocumentor/phpDocumentor/releases/latest/download/phpDocumentor.phar` | every-pr |

## Language-specific

| Tool | Use | Maintenance | Install |
| --- | --- | --- | --- |
| `Deptrac` | Architecture layer rules: which namespaces may depend on which | >= 4.7.2 · 2026-09-15 · active | `vendor/bin/deptrac --version` · `composer require --dev deptrac/deptrac` |
