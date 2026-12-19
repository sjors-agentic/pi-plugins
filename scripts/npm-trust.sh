#!/usr/bin/env bash
# Binds every published @srobroek/pi-* package to this repository's release workflow with npm trusted publishing:
#   npm trust github <package> --file release.yml --repo sjors-agentic/pi-plugins --allow-publish --yes
# The package list comes from plugins/*/pi/package.json (the packages `npm publish ./pi` publishes), never from a list here.
# Run it yourself, once, from a terminal: it needs your npm login and two-factor authentication.
#
#   bash scripts/npm-trust.sh [--dry-run] [--replace] [--repo owner/repo] [--file workflow.yml] [--only name[,name]]
#
#   --dry-run   print what would be done, change nothing (npm's own --dry-run is passed to `npm trust`)
#   --replace   revoke a trusted publisher that points elsewhere (the registry holds one per package) and create ours
#   --repo      default sjors-agentic/pi-plugins
#   --file      default release.yml: the workflow file that calls the release job (the republish job is in it too)
#   --only      limit to these npm package names, comma separated
#
# Idempotent: a package that already trusts this repository and file is skipped. A package that is not on npm yet is
# reported and skipped: npm can attach a trusted publisher only to a package that exists, so publish it once first.
# A package with a trusted publisher for another repository is reported and left alone unless --replace is given.
# Needs npm 11.15 or later. npm asks for 2FA on the first change; choose "skip 2FA for the next 5 minutes" on the
# website, and the loop (2 s apart, as the npm docs advise) runs inside that window. A final listing shows
# `npm trust list` for every package.
set -euo pipefail

repo="sjors-agentic/pi-plugins"
file="release.yml"
dry=0
replace=0
only=""
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) dry=1 ;;
    --replace) replace=1 ;;
    --repo) repo="${2:?--repo needs owner/repo}"; shift ;;
    --file) file="${2:?--file needs a workflow file name}"; shift ;;
    --only) only="${2:?--only needs package names}"; shift ;;
    -h | --help) sed -n '2,22p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "npm-trust: unknown argument: $1" >&2; exit 2 ;;
  esac
  shift
done

cd "$(dirname "$0")/.."

need_npm="11.15.0"
have_npm="$(npm --version)"
if [ "$(printf '%s\n%s\n' "$need_npm" "$have_npm" | sort -V | head -n1)" != "$need_npm" ]; then
  echo "npm-trust: npm $have_npm is too old; npm trust needs $need_npm or later (npm install -g npm@^11.15.0)" >&2
  exit 1
fi

# The published package names: every plugins/*/pi/package.json that is not private.
# shellcheck disable=SC2016
packages="$(node -e '
  const { readdirSync, existsSync, readFileSync } = require("node:fs")
  const only = process.argv[1] ? new Set(process.argv[1].split(",")) : undefined
  const names = []
  for (const dir of readdirSync("plugins")) {
    const file = `plugins/${dir}/pi/package.json`
    if (!existsSync(file)) continue
    const pkg = JSON.parse(readFileSync(file, "utf8"))
    if (pkg.private === true || typeof pkg.name !== "string") continue
    if (only === undefined || only.has(pkg.name)) names.push(pkg.name)
  }
  console.log(names.sort().join("\n"))
' "$only")"
[ -n "$packages" ] || { echo "npm-trust: no packages found (run bun run build first, or check --only)" >&2; exit 1; }

if [ "$dry" = 0 ]; then
  npm whoami >/dev/null 2>&1 || { echo "npm-trust: not logged in; run npm login first" >&2; exit 1; }
fi

# Prints "<trust id> match|other" for each trusted publisher of $1 ("match": it names $repo and $file), or nothing.
# Fails when the listing cannot be read. The registry's JSON shape is not relied on beyond an id and the two strings.
trusts() {
  local out
  out="$(npm trust list "$1" --json 2>/dev/null)" || return 1
  # shellcheck disable=SC2016
  printf '%s' "$out" | node -e '
    const [repo, file] = process.argv.slice(1)
    let text = ""
    process.stdin.on("data", (chunk) => (text += chunk)).on("end", () => {
      if (text.trim() === "") return
      const data = JSON.parse(text)
      const items = Array.isArray(data) ? data : Array.isArray(data.trustedPublishers) ? data.trustedPublishers : [data]
      for (const item of items) {
        if (item === null || typeof item !== "object" || Object.keys(item).length === 0) continue
        const flat = JSON.stringify(item)
        console.log(`${item.id ?? "?"} ${flat.includes(repo) && flat.includes(file) ? "match" : "other"}`)
      }
    })
  ' "$repo" "$file"
}

created=0 kept=0 skipped=0 failed=0
for package in $packages; do
  if ! npm view "$package" version >/dev/null 2>&1; then
    echo "SKIP    $package: not on npm yet; publish it once, then rerun"
    skipped=$((skipped + 1))
    continue
  fi
  if ! current="$(trusts "$package")"; then
    echo "FAIL    $package: could not read its trusted publishers"
    failed=$((failed + 1))
    continue
  fi
  if grep -q " match\$" <<<"$current"; then
    echo "OK      $package: already trusts $repo $file"
    kept=$((kept + 1))
    continue
  fi
  if [ -n "$current" ]; then
    if [ "$replace" = 0 ]; then
      echo "SKIP    $package: trusts another publisher (see the listing below); rerun with --replace to switch it"
      skipped=$((skipped + 1))
      continue
    fi
    while read -r id _; do
      if [ "$dry" = 1 ]; then echo "DRY     npm trust revoke $package --id=$id"; else npm trust revoke "$package" --id="$id"; fi
    done <<<"$current"
  fi
  if [ "$dry" = 1 ]; then
    echo "DRY     npm trust github $package --file $file --repo $repo --allow-publish --yes --dry-run"
    npm trust github "$package" --file "$file" --repo "$repo" --allow-publish --yes --dry-run || failed=$((failed + 1))
  elif npm trust github "$package" --file "$file" --repo "$repo" --allow-publish --yes; then
    echo "CREATED $package"
    created=$((created + 1))
    sleep 2
  else
    echo "FAIL    $package: npm trust github failed"
    failed=$((failed + 1))
  fi
done

echo
echo "created $created, already set $kept, skipped $skipped, failed $failed"
echo
echo "== npm trust list =="
for package in $packages; do
  echo "-- $package"
  npm trust list "$package" 2>&1 || true
done
[ "$failed" = 0 ]
