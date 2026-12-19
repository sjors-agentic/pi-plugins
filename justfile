# Task runner. Each recipe wraps a package.json script, so `bun run <script>` and `just <recipe>` agree.
# `just verify` runs what CI runs.

set shell := ["bash", "-euo", "pipefail", "-c"]

default:
    @just --list

install:
    bun install --frozen-lockfile

build:
    bun run build

build-check:
    bun run build:check

check:
    bun run check

test:
    bun run test

typecheck:
    bun run typecheck

lint:
    bun run lint

# What the shared lint workflow runs: the frozen install, biome, then tsc.
lint-ci: install lint typecheck


steering:
    bun run steering

pitfalls:
    bun run pitfalls


descriptions:
    bun run descriptions

concerns:
    bun run concerns

no-kiro:
    bun run no-kiro

mcp:
    bun run mcp


release:
    bun run release

# Previews the releases the commits on this branch would cut. Tags, publishes and pushes nothing.
release-dry-run:
    bun run release:dry-run

# Make the delivery bundle stale, run its release prepare step, and fail if it stays stale.
release-prepare-check:
    bun scripts/check-release-prepare.ts

test-executables:
    bun scripts/check-test-executables.ts

# Python unit tests of the shipped scripts.
python-tests:
    set -e; for dir in plugins/beads/py-tests; do python3 -B -m unittest discover -s "$dir" -p 'test_*.py' -v; done

# Everything CI runs: the `lint`, `test` and `repo-checks` jobs (supply-chain, security, secrets-scan and pr-title need no recipe).
verify: typecheck lint test build-check check steering pitfalls descriptions concerns mcp no-kiro test-executables release-prepare-check python-tests
