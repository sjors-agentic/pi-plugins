#!/usr/bin/env bash
# Previews the releases the commits of the current branch would cut. Tags, publishes and pushes nothing.
# The branch must exist on origin (semantic-release reads it there). multi-semantic-release wants a GitHub token
# even in a dry run; the one of `gh` is used unless GITHUB_TOKEN is set.
set -euo pipefail
cd "$(dirname "$0")/.."
branch="$(git branch --show-current)"
[ -n "$branch" ] || { echo "release-dry-run: detached HEAD; check out a branch" >&2; exit 1; }
export GITHUB_TOKEN="${GITHUB_TOKEN:-$(gh auth token)}"
exec bunx multi-semantic-release --no-ci --dry-run --branches "$branch"
