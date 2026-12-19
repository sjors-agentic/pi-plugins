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
# Listing trusted publishers needs 2FA too, also with --dry-run (which only reads). When npm answers EOTP the script
# prints the steps once and exits 3 without touching anything; authenticate in the browser and rerun.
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
    -h | --help) sed -n '2,24p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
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
# Fails when the listing cannot be read: status 75 when npm wants a one-time password (EOTP), 1 otherwise. npm's own
# message goes to stderr, never away. The registry's JSON shape is not relied on beyond an id and the two strings.
trusts() {
  local out errf rc=0
  errf="$(mktemp)"
  out="$(npm trust list "$1" --json 2>"$errf")" || rc=$?
  if [ "$rc" != 0 ]; then
    if grep -q EOTP <<<"$out" || grep -q EOTP "$errf"; then
      local url
      # npm puts the URL in the JSON ("authUrl") and in its stderr; the JSON detail string also holds it, so stop at a backslash.
      url="$({ printf '%s\n' "$out"; cat "$errf"; } | grep -o 'https\?://www\.npmjs\.com/auth/[^[:space:]"\\]*' | head -n1 || true)"
      {
        echo "npm-trust: npm wants two-factor authentication (EOTP) before it lists trusted publishers."
        echo "  1. Open ${url:-the authentication URL npm printed above} in a browser and authenticate."
        echo '  2. Choose "skip 2FA for the next 5 minutes".'
        echo "  3. Rerun this script within those 5 minutes."
      } >&2
      rm -f "$errf"
      return 75
    fi
    {
      echo "        npm exited $rc"
      sed 's/^/        npm stderr: /' "$errf"
      printf '%s' "$out" | head -c 600 | sed 's/^/        npm stdout: /'
      echo
    } >&2
    rm -f "$errf"
    return 1
  fi
  rm -f "$errf"
  # Reads the listing on stdin. Accepts an array, an object with a list under trustedPublishers / publishers / items / data /
  # results, or one bare entry; an empty list or empty output means "none"; text before the first [ or { is skipped. An entry
  # may carry any extra fields (permissions, type, ...): only id, repository and file are read, and the repository and file
  # must equal ours when the entry has them (otherwise the whole entry text must contain both). Anything else is reported on
  # stderr with the raw start of the output, and the exit status is 4.
  # shellcheck disable=SC2016
  printf '%s' "$out" | node -e '
    const [repo, file] = process.argv.slice(1)
    let text = ""
    process.stdin.on("data", (chunk) => (text += chunk)).on("end", () => {
      const fail = (why) => {
        console.error(`        parse error: ${why}`)
        console.error(`        npm stdout: ${text.slice(0, 600)}`)
        process.exit(4)
      }
      const start = text.search(/[\[{]/)
      if (start < 0) return text.trim() === "" ? undefined : fail("no JSON in the output")
      let data
      try {
        data = JSON.parse(text.slice(start))
      } catch (error) {
        return fail(error.message)
      }
      if (data === null || typeof data !== "object") return fail("unexpected JSON value")
      if (!Array.isArray(data) && data.error) return fail(`npm reported ${JSON.stringify(data.error).slice(0, 300)}`)
      const listKey = ["trustedPublishers", "publishers", "items", "data", "results"].find((key) => Array.isArray(data[key]))
      const items = Array.isArray(data) ? data : listKey ? data[listKey] : [data]
      for (const item of items) {
        if (item === null || typeof item !== "object" || Object.keys(item).length === 0) continue
        const flat = JSON.stringify(item)
        const named = typeof item.repository === "string" && typeof item.file === "string"
        const match = named ? item.repository === repo && item.file === file : flat.includes(repo) && flat.includes(file)
        console.log(`${item.id ?? "?"} ${match ? "match" : "other"} ${flat}`)
      }
    })
  ' "$repo" "$file"
}

# Set while a package has lost its trusted publisher and not yet got ours; the trap names it on Ctrl-C or termination.
switching=""
on_interrupt() {
  echo >&2
  if [ -n "$switching" ]; then
    echo "HALF-SWITCHED $switching: its old trusted publisher was revoked and ours was not confirmed. Run: npm trust list $switching" >&2
    echo "  then rerun this script with --replace --only $switching" >&2
  else
    echo "npm-trust: interrupted; no package was half-switched" >&2
  fi
  exit 130
}
trap on_interrupt INT TERM

created=0 kept=0 skipped=0 failed=0
for package in $packages; do
  if ! npm view "$package" version >/dev/null 2>&1; then
    echo "SKIP    $package: not on npm yet; publish it once, then rerun"
    skipped=$((skipped + 1))
    continue
  fi
  rc=0
  current="$(trusts "$package")" || rc=$?
  if [ "$rc" = 75 ]; then
    echo "STOP    $package: two-factor authentication needed; nothing was changed" >&2
    exit 3
  fi
  if [ "$rc" != 0 ]; then
    echo "FAIL    $package: could not read its trusted publishers (npm's reason is above)"
    failed=$((failed + 1))
    continue
  fi
  if grep -q '^[^ ]* match ' <<<"$current"; then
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
    # The registry holds one trusted publisher per package, so ours cannot be created first. Record what is revoked.
    revoked_ok=1
    while read -r id state old; do
      if [ "$dry" = 1 ]; then
        echo "DRY     npm trust revoke $package --id=$id   (was: $old)"
      else
        echo "REVOKE  $package id=$id was: $old"
        switching="$package"
        npm trust revoke "$package" --id="$id" || { revoked_ok=0; break; }
      fi
    done <<<"$current"
    if [ "$revoked_ok" = 0 ]; then
      echo "FAIL    $package: npm trust revoke failed; check: npm trust list $package"
      failed=$((failed + 1))
      switching=""
      continue
    fi
  fi
  if [ "$dry" = 1 ]; then
    echo "DRY     npm trust github $package --file $file --repo $repo --allow-publish --yes --dry-run"
    npm trust github "$package" --file "$file" --repo "$repo" --allow-publish --yes --dry-run || failed=$((failed + 1))
  elif npm trust github "$package" --file "$file" --repo "$repo" --allow-publish --yes; then
    echo "CREATED $package"
    created=$((created + 1))
    switching=""
    sleep 2
  else
    if [ -n "$switching" ]; then
      echo "HALF-SWITCHED $package: revoked, but creating ours failed. Run: npm trust list $package; then rerun with --replace --only $package"
    fi
    echo "FAIL    $package: npm trust github failed"
    failed=$((failed + 1))
    switching=""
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
