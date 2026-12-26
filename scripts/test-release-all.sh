#!/usr/bin/env bash
# test-release-all.sh - scripts/release-all.sh with a stand-in for gh, op and release.sh, on two
# local git repos. It signs, uploads and reads nothing real. bash 3.2 safe.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 2
T="$(mktemp -d "${TMPDIR:-/tmp}/release-all-test.XXXXXX")"
trap 'rm -rf "$T"' EXIT
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.com GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.com
SHA="$(printf 'a%.0s' $(seq 64))"
fails=0
ok() { echo "PASS  $1"; }
bad() { echo "FAIL  $1"; fails=$((fails + 1)); }

# The repo: only what the script reads.
mkdir -p "$T/seed/scripts" "$T/seed/integrations/safari/quick-look" "$T/tapseed/Casks" "$T/bin"
cp scripts/release-all.sh "$T/seed/scripts/"
echo '    MARKETING_VERSION: "9.8.7"' >"$T/seed/integrations/safari/quick-look/project.yml"
printf 'cask "spacedown" do\n  version "1.0.0"\n  sha256 "0000"\n\n  name "Spacedown"\nend\n' >"$T/tapseed/Casks/spacedown.rb"
for r in seed tapseed; do
    git -C "$T/$r" init -q -b main --template=
    git -C "$T/$r" add -A
    git -C "$T/$r" commit -q -m seed
    git clone -q --bare "$T/$r" "$T/$r.git" 2>/dev/null
done
git clone -q "$T/seed.git" "$T/repo" 2>/dev/null

cat >"$T/bin/gh" <<'EOF'
#!/bin/bash
echo "gh $*" >>"$T/calls"
case "$1 $2" in
"api repos/"*)
    # As the API: a name in the path keeps only the runs of that name.
    case "$2" in *check_name=CI%20summary*) RUNS="$(jq '.check_runs |= map(select(.name == "CI summary"))' <<<"$RUNS")" ;; esac
    while [ "$1" != --jq ]; do shift; done; printf '%s' "$RUNS" | jq -r "$2" ;;
"release view") [ -f "$T/released" ] || exit 1; echo "sha256:$ZIP_SHA" ;;
"repo clone") git clone -q "file://$T/tapseed.git" "$4" ;;
"pr list") [ ! -f "$T/pr" ] || echo https://example.com/pull/1 ;;
"pr create") [ ! -f "$T/pr" ] || exit 1; touch "$T/pr"; echo https://example.com/pull/1 ;;
"pr checks") exit "$CHECKS" ;;
"pr merge") ;;
*) exit 1 ;;
esac
EOF
cat >"$T/bin/op" <<'EOF'
#!/bin/bash
echo "op $1 $2" >>"$T/calls"
case "$2" in
list) echo '[{"id":"i1","title":"The API key"},{"id":"i2","title":"other"}]' ;;
get) echo '{"fields":[{"label":"Key ID","value":"KID"},{"label":"Issuer ID","value":"ISS"},{"label":"Private Key (.p8 PEM)","value":"FAKE-PEM"}]}' ;;
esac
EOF
cat >"$T/release.sh" <<'EOF'
#!/bin/bash
echo "release.sh $* PUBLISH=${PUBLISH-}" >>"$T/calls"
printf '%s\n' "$NOTARY_KEY" >"$T/keypath"
[ "$(cat "$NOTARY_KEY")" = FAKE-PEM ] && [ "$NOTARY_KEY_ID$NOTARY_ISSUER" = KIDISS ] || { echo "no key"; exit 1; }
[ "$(stat -f %Lp "$NOTARY_KEY")" = 600 ] || { echo "key can be read by others"; exit 1; }
[ "$1" = --dry-run ] || touch "$T/released"
EOF
chmod +x "$T/bin/gh" "$T/bin/op"

T_NAME="Tests (smoke suite and unit tests)" B_NAME="Build the app (unsigned, not installed)"
checks() { # checks <tests> <build> <summary>: the check runs of a commit; "running" has no conclusion yet
    jq -n --arg t "$T_NAME" --arg b "$B_NAME" '[[$t, $ARGS.positional[0]], [$b, $ARGS.positional[1]], ["CI summary", $ARGS.positional[2]]]
        | map({name: .[0], conclusion: (if .[1] == "running" then null else .[1] end)}) | {check_runs: .}' --args "$@"
}
both() { jq -n --argjson a "$1" --argjson b "$2" '{check_runs: ($a.check_runs + $b.check_runs)}'; }
GREEN="$(checks success success success)"
DOCS="$(checks skipped skipped success)"
run() { # run [NAME=value...] -- [args]: sets rc and out
    local -a set_vars=()
    while [ "$1" != -- ]; do set_vars+=("$1"); shift; done
    shift
    : >"$T/calls"
    rc=0
    out="$(env PATH="$T/bin:$PATH" T="$T" ZIP_SHA="$SHA" RUNS="$GREEN" CHECKS=0 CHECKS_START=0 SPACEDOWN_LOCAL=/nowhere RELEASE_SH="$T/release.sh" \
        OP_VAULT=v ASC_OP_ITEM="API key" NOTARY_KEY="" NOTARY_PROFILE="" ${set_vars[@]+"${set_vars[@]}"} \
        /bin/bash "$T/repo/scripts/release-all.sh" "$@" 2>&1)" || rc=$?
}
called() { grep -Fq -- "$1" "$T/calls"; }
tap_branch() { git -C "$T/tapseed.git" show "spacedown-9.8.7:Casks/spacedown.rb" 2>/dev/null; }

run -- --dry-run
if [ "$rc" -eq 0 ] && called "release.sh --dry-run" && ! called "pr create" && [ -z "$(tap_branch)" ]; then ok "dry run: checks, publishes nothing"; else bad "dry run: rc $rc: $out"; fi
if [[ "$out" == *'+  version "9.8.7"'* ]]; then ok "dry run: shows the change of the cask"; else bad "dry run: no cask change: $out"; fi
if [[ "$out" != *FAKE-PEM* && "$out" != *KID* ]]; then ok "the key is not printed"; else bad "the key is in the output"; fi
if [ -s "$T/keypath" ] && [ ! -e "$(cat "$T/keypath")" ]; then ok "the key file is gone after the run"; else bad "the key file is still there"; fi

gate() { # gate <label> <go|stop> <check runs>
    run RUNS="$3" -- --dry-run
    if [ "$2" = go ] && [ "$rc" -eq 0 ]; then ok "$1: goes on"; return; fi
    if [ "$2" = stop ] && [ "$rc" -eq 1 ] && [[ "$out" == *"not green"* ]] && ! called "op " && ! called "release.sh"; then ok "$1: stops before the key is read"; return; fi
    bad "$1: want $2, rc $rc: $out"
}
gate "red summary" stop "$(checks success success failure)"
gate "red tests" stop "$(checks failure success failure)"
gate "red build under a green summary" stop "$(checks success failure success)"
gate "a documentation commit whose tests and build did not run" stop "$DOCS"
if [[ "$out" == *"gh workflow run ci.yml"* ]]; then ok "a documentation commit: says how to run everything"; else bad "a documentation commit: no way out named: $out"; fi
gate "a documentation commit, then a full run by hand" go "$(both "$DOCS" "$GREEN")"
gate "a documentation commit, the run by hand still going" stop "$(both "$DOCS" "$(checks running success running)")"
gate "a red run and a green one" stop "$(both "$GREEN" "$(checks failure success failure)")"
gate "no check runs" stop '{"check_runs":[]}'
run OP_VAULT= -- --dry-run
if [ "$rc" -eq 1 ] && [[ "$out" == *"set OP_VAULT and ASC_OP_ITEM"* ]]; then ok "no settings: says which"; else bad "no settings: rc $rc: $out"; fi
git -C "$T/repo" switch -q -c feat/x
run -- --dry-run
if [ "$rc" -eq 1 ] && [[ "$out" == *"not on main"* ]]; then ok "another branch: stops"; else bad "another branch: rc $rc: $out"; fi
git -C "$T/repo" switch -q main
echo x >"$T/repo/new"
run -- --dry-run
if [ "$rc" -eq 1 ] && [[ "$out" == *"dirty tree"* ]]; then ok "dirty tree: stops"; else bad "dirty tree: rc $rc: $out"; fi
rm "$T/repo/new"
echo later >"$T/seed/later"
git -C "$T/seed" add later
git -C "$T/seed" commit -q -m later
git -C "$T/seed" push -q "$T/seed.git" main 2>/dev/null
run -- --dry-run
if [ "$rc" -eq 1 ] && [[ "$out" == *"not at origin/main"* ]] && ! called "op "; then ok "main behind origin/main: stops"; else bad "behind origin/main: rc $rc: $out"; fi
git -C "$T/repo" pull -q --ff-only 2>/dev/null

run CHECKS=1 --
if [ "$rc" -eq 1 ] && called "PUBLISH=1" && ! called "pr merge" && tap_branch | grep -Fq "sha256 \"$SHA\""; then ok "red checks in the tap: released, cask not merged"; else bad "red tap: rc $rc: $out"; fi
run --
if [ "$rc" -eq 0 ] && ! called "release.sh" && ! called "op " && called "pr merge" && tap_branch | grep -Fq 'version "9.8.7"'; then ok "second run: keeps the release and the open pull request, finishes the cask"; else bad "second run: rc $rc: $out"; fi

echo "failures: $fails"
[ "$fails" -eq 0 ]
