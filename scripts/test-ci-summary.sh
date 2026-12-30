#!/usr/bin/env bash
# test-ci-summary.sh - every kind of run against scripts/ci-summary.sh, with a gh that answers
# from two variables. No network. bash 3.2 safe.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 2
T="$(mktemp -d "${TMPDIR:-/tmp}/ci-summary-test.XXXXXX")"
trap 'rm -rf "$T"' EXIT
SHA=0123456789abcdef0123456789abcdef01234567

# The fake gh runs the real --jq program over canned JSON, so the filter is tested too.
cat >"$T/gh" <<'EOF'
#!/bin/bash
path="" filter=""
while [ $# -gt 0 ]; do
    case "$1" in api | --paginate) ;; --jq) filter="$2"; shift ;; *) path="$1" ;; esac
    shift
done
case "$path" in
*"/commits/$WANT_SHA/statuses"*) [ "$STATUSES" != broken ] || exit 1; printf '%s' "$STATUSES" | jq -r "$filter" ;;
*/collaborators/someone/permission) [ "$RIGHT" != broken ] || exit 1; printf '{"permission":"%s"}' "$RIGHT" | jq -r "$filter" ;;
*) echo "unexpected call: $path" >&2; exit 1 ;;
esac
EOF
chmod +x "$T/gh"

status() { # status <state> [context] [type]
    printf '{"context":"%s","state":"%s","creator":{"login":"someone","type":"%s"}}' "${2:-mac-check}" "$1" "${3:-User}"
}
fails=0
judge() { # judge <pass|fail> <label> [NAME=value...]
    local want="$1" label="$2" got=pass out
    shift 2
    out="$(env PATH="$T:$PATH" CHANGES=success ACTIONLINT=success TEST=skipped BUILD=skipped CODE=true OWN_PR=true \
        HEAD_SHA="$SHA" WANT_SHA="$SHA" REPO=o/r RIGHT=write STATUSES="[$(status success)]" "$@" \
        /bin/bash scripts/ci-summary.sh 2>&1)" || got=fail
    if [ "$got" = "$want" ]; then echo "PASS  $label: $got"; else
        echo "FAIL  $label: expected $want, got $got: $out"
        fails=$((fails + 1))
    fi
}

judge pass "own pull request, green status"
judge pass "own pull request, status from an admin" RIGHT=admin
judge fail "own pull request, no status" STATUSES="[]"
judge fail "own pull request, red status" STATUSES="[$(status failure)]"
judge fail "own pull request, pending status" STATUSES="[$(status pending)]"
judge fail "own pull request, green first and red after" STATUSES="[$(status failure),$(status success)]"
judge pass "own pull request, red first and green after" STATUSES="[$(status success),$(status failure)]"
judge fail "own pull request, green under another name" STATUSES="[$(status success other)]"
judge pass "own pull request, a newer status of another name is not ours" STATUSES="[$(status failure other),$(status success)]"
judge fail "own pull request, green only on another commit" WANT_SHA=ffffffffffffffffffffffffffffffffffffffff
judge fail "own pull request, status from a workflow" STATUSES="[$(status success mac-check Bot)]"
judge fail "own pull request, status from a reader" RIGHT=read
judge fail "own pull request, the rights cannot be read" RIGHT=broken
judge fail "own pull request, the statuses cannot be read" STATUSES=broken
judge fail "own pull request, hosted jobs green do not replace the status" STATUSES="[]" TEST=success BUILD=success
judge fail "own pull request, no head commit" HEAD_SHA=
judge pass "own pull request, documentation only" CODE=false STATUSES="[]"
judge pass "fork or main, hosted jobs green" OWN_PR=false TEST=success BUILD=success STATUSES=broken
judge fail "fork, tests red" OWN_PR=false TEST=failure BUILD=success
judge fail "fork, build cancelled" OWN_PR=false TEST=success BUILD=cancelled
judge fail "fork, Mac jobs skipped although code changed, green status or not" OWN_PR=false
judge pass "fork, documentation only" OWN_PR=false CODE=false
judge fail "the changed paths job failed" CHANGES=failure CODE=
judge fail "no answer about the paths" CODE=
judge fail "the workflow lint failed on a documentation change" ACTIONLINT=failure CODE=false

# The docs filter, on real commits: the last commit of a small repo is what changed.
SCRIPT="$PWD/scripts/ci-summary.sh"
R="$T/repo"
git init -q --template= "$R"
g() { git -C "$R" -c user.name=t -c user.email=t@example.com "$@"; }
mkdir -p "$R/bin" "$R/docs/old"
seq 50 >"$R/bin/spacedown"
echo a >"$R/docs/a.md"
echo a >"$R/README.md"
g add -A && g commit -q -m seed
filter() { # filter <code> <hosted_mac> <label> [NAME=value...]: judges the newest commit
    local want="code=$1 hosted_mac=$2" label="$3" got
    shift 3
    got="$(cd "$R" && env EVENT=pull_request OWN_PR=false "$@" /bin/bash "$SCRIPT" --changed 2>/dev/null | xargs)"
    if [ "$got" = "$want" ]; then echo "PASS  filter, $label"; else
        echo "FAIL  filter, $label: want $want, got $got"
        fails=$((fails + 1))
    fi
}
filter true true "a commit with no parent"
echo b >"$R/docs/a.md" && g commit -q -am docs
filter false false "documentation only"
filter true true "documentation only, run by hand" EVENT=workflow_dispatch
echo b >"$R/README.md" && g commit -q -am readme
filter true true "README.md is not documentation: a test reads it"
filter true false "code in a pull request from this repo" OWN_PR=true
mkdir "$R/site" && echo a >"$R/site/pages.js" && g add -A && g commit -q -m site
filter true true "site/ is not documentation: it has a build and a test"
g mv bin/spacedown docs/old/spacedown && g commit -q -m move
filter true true "code moved into docs/"

echo "failures: $fails"
[ "$fails" -eq 0 ]
