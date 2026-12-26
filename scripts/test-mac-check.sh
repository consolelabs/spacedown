#!/usr/bin/env bash
# test-mac-check.sh - scripts/mac-check.sh with stand-ins for lume, ssh, gh and repokit. No
# machine starts and nothing is posted. The stand-in for repokit does what the real one does with
# the result: exit 0 is posted as success, anything else as failure. bash 3.2 safe.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 2
ROOT="$PWD"
T="$(mktemp -d "${TMPDIR:-/tmp}/mac-check-test.XXXXXX")"
trap 'rm -rf "$T"' EXIT
mkdir -p "$T/bin" "$T/head"
touch "$T/key"
git -C "$T/head" init -q --template=
echo x >"$T/head/a"
git -C "$T/head" add a
git -C "$T/head" -c user.name=t -c user.email=t@example.com commit -q -m seed
SHA="$(git -C "$T/head" rev-parse HEAD)"
git -C "$T/head" update-ref refs/pull/5/head "$SHA"

cat >"$T/bin/lume" <<'EOF'
#!/bin/bash
echo "lume $*" >>"$T/calls"
case "$1" in
get) [ "$2" != "${NO_VM-}" ] || exit 1; echo '[{"ipAddress":"127.0.0.1"}]' ;;
clone) [ "${CLONE_FAILS-}" != 1 ] ;;
esac
EOF
cat >"$T/bin/pgrep" <<'EOF'
#!/bin/bash
i=0; while [ "$i" -lt "${RUNNING:-0}" ]; do echo "$i"; i=$((i + 1)); done
EOF
# The guest: the last call carries "bash -s <sha>" and prints what the checks would.
cat >"$T/bin/ssh" <<'EOF'
#!/bin/bash
[ "$1" = -n ] || cat >/dev/null
all="$*"
case "$all" in
*"bash -s "*)
    case "$GUEST" in
    green) echo "mac-check: green ${all##* }" ;;
    red) echo "FAIL  smoke:cli"; exit 1 ;;
    lost) echo "ok    smoke:cli"; exit 0 ;;
    other) echo "mac-check: green ffffffffffffffffffffffffffffffffffffffff" ;;
    esac
    ;;
esac
EOF
cat >"$T/bin/gh" <<'EOF'
#!/bin/bash
echo "gh $*" >>"$T/calls"
case "$1 $2" in
"pr view") printf '{"state":"%s","isCrossRepository":%s,"headRefOid":"%s","title":"t","body":"b","url":"%s/pull/5"}' "${STATE:-OPEN}" "${FORK:-false}" "${API_SHA:-$SHA}" "$T/head" ;;
"run list") echo "7 completed failure" ;;
esac
EOF
cat >"$T/bin/repokit" <<'EOF'
#!/bin/bash
echo "repokit $*" >>"$T/calls"
dry=0
while [ "$1" != -- ]; do [ "$1" != --dry-run ] || dry=1; shift; done
shift
cd "$T/head" || exit 2
[ -z "${OTHER-}" ] || SHA=0000000000000000000000000000000000000000
if ATTEST_HEAD_SHA="$SHA" "$@"; then state=success; else state=failure; fi
[ "$dry" -eq 1 ] || echo "posted $state" >>"$T/calls"
[ "$state" = success ]
EOF
chmod +x "$T/bin/"*

fails=0
judge() { # judge <label> <exit code> <posted: success|failure|nothing> [NAME=value...] [-- args]
    local label="$1" want="$2" post="$3" rc=0 got clones left
    local -a vars=() args=(5)
    shift 3
    while [ $# -gt 0 ]; do
        if [ "$1" = -- ]; then shift; args=("$@"); break; fi
        vars+=("$1")
        shift
    done
    : >"$T/calls"
    env PATH="$T/bin:$PATH" T="$T" SHA="$SHA" GUEST=green TMPDIR="$T" SPACEDOWN_LOCAL=/nowhere MAC_CHECK_KEY="$T/key" MAC_CHECK_VM=base MAC_CHECK_POLL=0 \
        ${vars[@]+"${vars[@]}"} /bin/bash "$ROOT/scripts/mac-check.sh" "${args[@]}" >"$T/out" 2>&1 || rc=$?
    got="$(sed -n 's/^posted //p' "$T/calls")"
    clones="$(sed -n 's/^lume clone base \([^ ]*\).*/\1/p' "$T/calls")"
    # Every machine that was made is stopped and deleted, and no other one is touched.
    left=""
    [ -z "$clones" ] || { grep -q "^lume stop $clones" "$T/calls" && grep -q "^lume delete $clones" "$T/calls"; } || left="the clone $clones stays; "
    ! grep -E '^lume (stop|delete) ' "$T/calls" | grep -qv -- "${clones:-none}" || left="${left}another machine was stopped; "
    if [ "$rc" -eq "$want" ] && [ "${got:-nothing}" = "$post" ] && [ -z "$left" ]; then echo "PASS  $label"; else
        echo "FAIL  $label: exit $rc (want $want), posted ${got:-nothing} (want $post) $left"
        tail -n 5 "$T/out"
        fails=$((fails + 1))
    fi
}

judge "green checks post green" 0 success
if grep -q "^gh run rerun 7 --failed" "$T/calls"; then echo "PASS  CI summary runs again after green"; else echo "FAIL  CI summary did not run again"; fails=$((fails + 1)); fi
judge "red checks post red" 1 failure GUEST=red
if grep -q "^gh run rerun" "$T/calls"; then echo "FAIL  CI summary ran again after red"; fails=$((fails + 1)); else echo "PASS  CI summary does not run again after red"; fi
judge "a guest that stops without its last line is red" 1 failure GUEST=lost
judge "a guest that names another commit is red" 1 failure GUEST=other
judge "the API still names an older head: nothing starts" 2 nothing API_SHA=0000000000000000000000000000000000000000
judge "a checkout of another commit is red" 1 failure OTHER=1
judge "a dry run posts nothing" 0 nothing -- --dry-run 5
judge "a fork is refused and no machine starts" 2 nothing FORK=true
judge "a closed pull request is refused" 2 nothing STATE=MERGED
judge "both places taken: nothing starts" 3 nothing RUNNING=2
judge "no base machine: nothing starts" 3 nothing NO_VM=base
judge "a clone that fails posts nothing" 3 nothing CLONE_FAILS=1
judge "no key: says so" 2 nothing MAC_CHECK_KEY=/nowhere
judge "not a number" 2 nothing -- main

echo "failures: $fails"
[ "$fails" -eq 0 ]
