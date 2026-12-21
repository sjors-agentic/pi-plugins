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

# Rewrite the per-file durations that balance the CI shards (.github/test-timings.json).
test-timings:
    bun test --parallel=4 --update-timings --timings=.github/test-timings.json

# The nightly lane: the suite plus the slow tests and the ones that need the real `pi` (lib/src/test-lane.ts).
test-nightly:
    bun run test:nightly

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


test-executables:
    bun scripts/check-test-executables.ts

# Python unit tests of the shipped scripts.
python-tests:
    set -e; for dir in plugins/beads/py-tests; do python3 -B -m unittest discover -s "$dir" -p 'test_*.py' -v; done

# Everything CI runs: the `lint`, `test` and `repo-checks` jobs (supply-chain, security, secrets-scan and pr-title need no recipe).
verify: typecheck lint test build-check check steering pitfalls descriptions concerns mcp no-kiro test-executables python-tests

# The heavy tier (heavy.yml): `verify` with the nightly lane, a superset of `test`, in its place, so the suite runs once.
verify-heavy: typecheck lint test-nightly build-check check steering pitfalls descriptions concerns mcp no-kiro test-executables python-tests
