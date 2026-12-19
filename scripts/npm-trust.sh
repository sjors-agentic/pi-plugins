#!/usr/bin/env bash
# Binds every published @srobroek/pi-* package to this repository's release workflow with npm trusted publishing:
#   npm trust github <package> --file release.yml --repo sjors-agentic/pi-plugins --allow-publish --yes
# The package list comes from plugins/*/pi/package.json (the packages `npm publish ./pi` publishes), never from a list here.
# Run it yourself, once, from a terminal: it needs your npm login and two-factor authentication.
#
#   bash scripts/npm-trust.sh [--dry-run] [--replace] [--verify] [--repo owner/repo] [--file workflow.yml] [--only name[,name]]
#
#   --dry-run   print the planned commands and make no npm call that needs auth (only `npm view`, which needs none)
#   --replace   when npm refuses because another publisher exists: list that package, revoke the other entry, create ours
#   --verify    after the run, `npm trust list` every package (each listing can ask for its own approval)
#   --repo      default sjors-agentic/pi-plugins
#   --file      default release.yml: the workflow file that calls the release job (the republish job is in it too)
#   --only      limit to these npm package names, comma separated
#
# The default run never reads trusted publishers first. For each package on npm it runs `npm trust github` with your
# terminal attached (under script(1), which records the session so a refusal can be classified; nothing is hidden),
# so you approve 2FA in npm's own flow; choose "skip 2FA for the next 5 minutes" and the loop (2 s apart, as the npm docs
# advise) runs inside that window. Outcomes per package:
#   CREATED  npm created the trusted publisher
#   OK       npm said it already exists or has the same config
#   SKIP     the package is not on npm yet (publish it once first), or another publisher exists and --replace is not given
#   FAIL     any other npm failure (npm's own output is above it)
# With --replace and another publisher in the way, only that package is listed (interactively, stdout to a file), each
# other entry is revoked and printed (REVOKE), then ours is created. A package whose old entry is gone and whose new one is
# not confirmed is named HALF-SWITCHED, also on Ctrl-C or termination. Needs npm 11.15 or later.
set -euo pipefail

repo="sjors-agentic/pi-plugins"
file="release.yml"
dry=0
replace=0
verify=0
only=""
while [ $# -gt 0 ]; do
  case "$1" in
    --dry-run) dry=1 ;;
    --replace) replace=1 ;;
    --verify) verify=1 ;;
    --repo) repo="${2:?--repo needs owner/repo}"; shift ;;
    --file) file="${2:?--file needs a workflow file name}"; shift ;;
    --only) only="${2:?--only needs package names}"; shift ;;
    -h | --help) sed -n '2,26p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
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

scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT

# Prints "<trust id> match|other <entry json>" for each trusted publisher in the listing file $1, or nothing. Exit 4, with
# the parse error on stderr, when the file cannot be read as a listing. Accepts an array, an object with a list under
# trustedPublishers / publishers / items / data / results, or one bare entry; an empty list or empty file means "none";
# text before the first [ or { is skipped. An entry may carry any extra fields: only id, repository and file are read, and
# the repository and file must equal ours when the entry has them (otherwise the entry text must contain both).
parse_list() {
  # shellcheck disable=SC2016
  node -e '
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
  ' "$repo" "$file" <"$1"
}

# Runs "${@:2}" with the terminal attached and records what it printed in $1, so npm's refusal can be classified.
# On a terminal it runs under script(1): npm gets a real pty on stdin, stdout and stderr, so its 2FA flow works as usual.
# Without a terminal (CI, tests) stdout passes through and stderr is copied to $1 with tee. Returns the command's status.
run_logged() {
  local log="$1" rc=0
  shift
  : >"$log"
  if [ -t 0 ] && [ -t 1 ] && command -v script >/dev/null 2>&1; then
    if script --version >/dev/null 2>&1; then
      script -q -e -c "$(printf '%q ' "$@")" "$log" || rc=$? # util-linux
    else
      script -q "$log" "$@" || rc=$? # BSD and macOS: exits with the command's status
    fi
  else
    { "$@" 2>&1 1>&3 3>&- | tee "$log" >&2; rc=${PIPESTATUS[0]}; } 3>&1 || true
  fi
  return "$rc"
}

# Set while a package has lost a trusted publisher and not yet got ours; the trap names it on Ctrl-C or termination.
switching=""
on_interrupt() {
  echo >&2
  if [ -n "$switching" ]; then
    echo "HALF-SWITCHED $switching: an old trusted publisher was revoked and ours was not confirmed. Run: npm trust list $switching" >&2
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
  if [ "$dry" = 1 ]; then
    echo "DRY     npm trust github $package --file $file --repo $repo --allow-publish --yes"
    [ "$replace" = 0 ] || echo "DRY     (if npm refuses because another publisher exists: npm trust list $package --json, npm trust revoke $package --id=<id>, then the command above)"
    continue
  fi

  rc=0
  run_logged "$scratch/err" npm trust github "$package" --file "$file" --repo "$repo" --allow-publish --yes || rc=$?
  if [ "$rc" = 0 ]; then
    echo "CREATED $package"
    created=$((created + 1))
    sleep 2
    continue
  fi
  # npm's refusal text is not documented: "same config" is OK, a mention of another or different publisher is a conflict,
  # and a bare "already exists" (neither) is read as OK. Anything else is a failure.
  if grep -qiE 'same (config|configuration)|identical|already (configured|trusted)' "$scratch/err" ||
    { grep -qiE 'already exists' "$scratch/err" && ! grep -qiE 'another|different|other|only one|one trusted' "$scratch/err"; }; then
    echo "OK      $package: already trusts $repo $file"
    kept=$((kept + 1))
    continue
  fi
  if ! grep -qiE 'E409|conflict|another|different|other|only one|one trusted' "$scratch/err"; then
    echo "FAIL    $package: npm trust github failed (npm's reason is above)"
    failed=$((failed + 1))
    continue
  fi
  if [ "$replace" = 0 ]; then
    echo "SKIP    $package: another publisher exists; rerun with --replace --only $package to switch it"
    skipped=$((skipped + 1))
    continue
  fi

  # Another publisher is in the way. The registry holds one per package, so ours cannot be created first.
  # Listing: stdin and stderr stay on the terminal for npm's approval prompt, stdout goes to a file for parsing.
  lrc=0
  npm trust list "$package" --json >"$scratch/list" || lrc=$?
  current=""
  prc=0
  if [ "$lrc" = 0 ]; then current="$(parse_list "$scratch/list")" || prc=$?; fi
  if [ "$lrc" != 0 ] || [ "$prc" != 0 ]; then
    echo "FAIL    $package: could not read its trusted publishers to replace them (npm's reason is above)"
    failed=$((failed + 1))
    continue
  fi
  if grep -q '^[^ ]* match ' <<<"$current"; then
    echo "OK      $package: already trusts $repo $file"
    kept=$((kept + 1))
    continue
  fi
  revoked_ok=1 revoked_n=0
  while read -r id _ old; do
    [ -n "$id" ] || continue
    echo "REVOKE  $package id=$id was: $old"
    switching="$package"
    npm trust revoke "$package" --id="$id" || { revoked_ok=0; break; }
    revoked_n=$((revoked_n + 1))
  done <<<"$current"
  if [ "$revoked_ok" = 0 ]; then
    if [ "$revoked_n" -gt 0 ]; then
      echo "HALF-SWITCHED $package: a revoke failed after an earlier one may have succeeded. Run: npm trust list $package; then rerun with --replace --only $package"
    fi
    echo "FAIL    $package: npm trust revoke failed"
    failed=$((failed + 1))
    switching=""
    continue
  fi
  if npm trust github "$package" --file "$file" --repo "$repo" --allow-publish --yes; then
    echo "CREATED $package (replaced)"
    created=$((created + 1))
    switching=""
    sleep 2
  else
    echo "HALF-SWITCHED $package: revoked, but creating ours failed. Run: npm trust list $package; then rerun with --replace --only $package"
    echo "FAIL    $package: npm trust github failed"
    failed=$((failed + 1))
    switching=""
  fi
done

echo
echo "created $created, already set $kept, skipped $skipped, failed $failed"

if [ "$verify" = 1 ] && [ "$dry" = 0 ]; then
  echo
  echo "== npm trust list =="
  for package in $packages; do
    echo "-- $package"
    npm trust list "$package" || true
  done
fi
[ "$failed" = 0 ]
