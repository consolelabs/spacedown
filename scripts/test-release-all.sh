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
"api repos/"*) echo "$GREEN" ;;
"release view") [ -f "$T/released" ] || exit 1; echo "sha256:$ZIP_SHA" ;;
"repo clone") git clone -q "file://$T/tapseed.git" "$4" ;;
"pr create") echo https://example.com/pull/1 ;;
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

run() { # run [NAME=value...] -- [args]: sets rc and out
    local -a set_vars=()
    while [ "$1" != -- ]; do set_vars+=("$1"); shift; done
    shift
    : >"$T/calls"
    rc=0
    out="$(env PATH="$T/bin:$PATH" T="$T" ZIP_SHA="$SHA" GREEN=yes CHECKS=0 CHECKS_START=0 SPACEDOWN_LOCAL=/nowhere RELEASE_SH="$T/release.sh" \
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

run GREEN=no -- --dry-run
if [ "$rc" -eq 1 ] && [[ "$out" == *"not green"* ]] && ! called "op "; then ok "red main: stops before the key is read"; else bad "red main: rc $rc: $out"; fi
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

run CHECKS=1 --
if [ "$rc" -eq 1 ] && called "PUBLISH=1" && ! called "pr merge" && tap_branch | grep -Fq "sha256 \"$SHA\""; then ok "red checks in the tap: released, cask not merged"; else bad "red tap: rc $rc: $out"; fi
git -C "$T/tapseed.git" branch -q -D spacedown-9.8.7
run --
if [ "$rc" -eq 0 ] && ! called "release.sh" && ! called "op " && called "pr merge" && tap_branch | grep -Fq 'version "9.8.7"'; then ok "second run: keeps the release, finishes the cask"; else bad "second run: rc $rc: $out"; fi

echo "failures: $fails"
[ "$fails" -eq 0 ]
