#!/usr/bin/env bash
# Refuses a publish that would move the npm `latest` dist-tag backward. The shared publish-npm action passes an explicit
# `--tag latest`, which drops the downgrade guard npm applies only to an implicit tag.
# Interim: ci-workflows #67 adds `protect-latest` to publish-npm. Once a release ships it, pass that input and delete this.
#
#   bash scripts/protect-latest.sh <package-dir> <registry-url>
#
# Reads the package name and version from <package-dir>/package.json, then the registry's current `latest` anonymously, with a
# fresh, empty npm cache (a stale cache must not hide a newer version). Exit 0 when npm has no such package, when this version is
# already on npm (the action skips it), or when it is not lower than `latest`. Exit 1 when `latest` is higher, and on any
# registry error other than not found, so a failed read never lets a publish through.
set -euo pipefail

dir="${1:?package directory}"
registry="${2:?registry url}"

name=$(jq -er .name "$dir/package.json")
version=$(jq -er .version "$dir/package.json")
cache=$(mktemp -d)
trap 'rm -rf -- "$cache"' EXIT
err="$cache/stderr"
: >"$cache/npmrc" # an empty user config: the read is anonymous, so setup-node's placeholder token cannot turn it into a 401

# npm view prints nothing and exits 1 with E404 for a missing package or version; any other failure is an error.
view() {
	npm view "$1" "$2" --registry "$registry" --cache "$cache/npm" --userconfig "$cache/npmrc" 2>"$err" || {
		grep -q 'E404' "$err" && return 0
		cat "$err" >&2
		echo "::error::could not read $1 from $registry; not publishing blind" >&2
		return 1
	}
}

published=$(view "$name@$version" version)
if [ -n "$published" ]; then
	echo "$name@$version is already on npm; the publish step skips it"
	exit 0
fi

latest=$(view "$name" dist-tags.latest)
if [ -z "$latest" ]; then
	echo "$name has no latest on npm yet; $version is the first"
	exit 0
fi

# Versions here are release tags (X.Y.Z). A prerelease on latest (X.Y.Z-pre) is below its own X.Y.Z, so compare cores only.
latest_core="${latest%%[-+]*}"
highest=$(printf '%s\n%s\n' "$latest_core" "$version" | sort -V | tail -n 1)
if [ "$latest_core" != "$version" ] && [ "$highest" = "$latest_core" ]; then
	echo "::error::npm latest of $name is $latest, higher than $version; publishing $version with --tag latest would move latest backward. Publish a higher version, or move the tag by hand."
	exit 1
fi
echo "$name@$version is not below latest ($latest)"
