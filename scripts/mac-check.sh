#!/usr/bin/env bash
# mac-check.sh - run the Mac checks of a pull request in a throwaway macOS machine of ours and
# post the result on its exact head as the commit status "mac-check". The "CI summary" job asks
# for that status, so a pull request from this repo does not wait for a hosted Mac.
#
#   bash scripts/mac-check.sh <number>             run the checks, post green or red
#   bash scripts/mac-check.sh --dry-run <number>   run the checks, post nothing
#   bash scripts/mac-check.sh --setup <machine>    make the base machine, once: a copy of a lume
#                                                  machine that has Xcode, plus scripts/ci-tools.sh
#
#   this copy ──► repokit pr run-check ──► clean checkout of the head ──► a clone of the base machine
#                 (posts on the head it checked out, never on a newer one)     check.sh + the app build
#
# Only for a branch of this repo. A fork never runs on our machines: the hosted Mac jobs take it.
# The code of the head runs in the clone alone; this Mac only copies files. The clone is stopped
# and deleted at the end; no other machine is ever stopped. Green needs both checks to pass and
# the last line of the guest, so a lost connection is red. Nothing is posted when no machine
# starts, or when the head moves on while the checks run.
#
# Settings, from the environment or ~/.config/spacedown/local.sh (docs/dev/testing.md):
#   MAC_CHECK_KEY             ssh key file of the guest user (required)
#   MAC_CHECK_USER            guest user (default lume)
#   MAC_CHECK_VM              name of the base machine (default spacedown-check)
#   MAC_CHECK_STORAGE         lume storage that holds it on this Mac (default: lume's own)
#   MAC_CHECK_HOSTS           where to look for a free place, in this order: "here" and ssh names of
#                             other Macs that have the base machine too (default here)
#   MAC_CHECK_REMOTE_STORAGE  lume storage on those other Macs (default: lume's own)
#   MAC_CHECK_SSH_CONFIG      ssh config file for those names (default: your own)
# Exit 0 green, 1 red, 2 bad usage or settings, 3 no machine. Needs lume, gh, jq and repokit.
set -uo pipefail

SELF="$(cd "$(dirname "$0")" && pwd)/mac-check.sh"
CONTEXT="mac-check"
MAX_MACHINES=2 # macOS runs two macOS guests at once
say() { printf 'mac-check: %s\n' "$*" >&2; }
die() { local rc="$1"; shift; say "$*"; exit "$rc"; }

# ---- the inner half: repokit starts it in its clean checkout of the head, with a bare environment
if [ "${1-}" = --in-checkout ]; then
    work="$2"
    head="$(git rev-parse HEAD)"
    [ "$head" = "${ATTEST_HEAD_SHA-}" ] || die 1 "the checkout is $head, not the head ${ATTEST_HEAD_SHA-}"
    [ -z "$(git status --porcelain)" ] || die 1 "the checkout is not clean"
    in_guest() { ssh -F "$work/ssh.conf" guest "$@"; }
    COPYFILE_DISABLE=1 tar -cf - . | in_guest 'mkdir check && tar -xf - -C check' || die 1 "could not copy the checkout"
    COPYFILE_DISABLE=1 tar -cf - -C "$work" title body | in_guest 'tar -xf -' || die 1 "could not copy the title and body"
    in_guest "/bin/bash -s $head" >"$work/log" 2>&1 <<'GUEST'
tools="$HOME/spacedown-tools/bin"
export PATH="$tools:/usr/bin:/bin:/usr/sbin:/sbin" BROWSER="$tools/chrome" SPACEDOWN_TEST_BROWSER="$tools/chrome"
export TEST_NO_SKIP=1
cd "$HOME/check" || exit 1
[ "$(git rev-parse HEAD)" = "$1" ] && [ -z "$(git status --porcelain)" ] || { echo "FAIL  the copy is not the clean head"; exit 1; }
CHECK_PR_TITLE="$(cat ../title)" CHECK_PR_BODY="$(cat ../body)" /bin/bash scripts/check.sh </dev/null >../check.log 2>&1 &
check=$!
/bin/bash scripts/tests.sh --app </dev/null >../app.log 2>&1 &
app=$!
wait "$check"; check=$?
wait "$app"; app=$?
cat ../check.log ../app.log
echo "scripts/check.sh exit $check, app build and size exit $app"
[ "$check" -eq 0 ] && [ "$app" -eq 0 ] && echo "mac-check: green $1"
GUEST
    cat "$work/log"
    [ "$(tail -n 1 "$work/log")" = "mac-check: green $head" ]
    exit
fi

# ---- the outer half
settings="${SPACEDOWN_LOCAL:-$HOME/.config/spacedown/local.sh}"
# shellcheck source=/dev/null
[ ! -f "$settings" ] || . "$settings"
VM="${MAC_CHECK_VM:-spacedown-check}"
USER_IN="${MAC_CHECK_USER:-lume}"

dry=() mode=run
case "$#:${1-}" in
1:-h | 1:--help) awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$SELF"; exit 0 ;;
2:--dry-run) dry=(--dry-run); shift ;;
2:--setup) mode=setup; shift ;;
1:*) ;;
*) die 2 "usage: mac-check.sh [--dry-run] <number> | --setup <machine> (see --help)" ;;
esac
[ "$mode" = setup ] || [[ "$1" =~ ^[1-9][0-9]*$ ]] || die 2 "'$1' is not the number of a pull request"
[ -f "${MAC_CHECK_KEY-}" ] || die 2 "MAC_CHECK_KEY names no file: set it in $settings"
need="lume jq"
[ "$mode" = setup ] || need="lume jq gh repokit"
for tool in $need; do
    command -v "$tool" >/dev/null 2>&1 || die 2 "$tool is not installed"
done

HOST=here STORAGE=()
outer_ssh() { ssh ${MAC_CHECK_SSH_CONFIG:+-F "$MAC_CHECK_SSH_CONFIG"} -o BatchMode=yes -o ConnectTimeout=8 "$@"; }
use_host() { # use_host <here|ssh name>
    local storage="${MAC_CHECK_STORAGE-}"
    HOST="$1"
    [ "$HOST" = here ] || storage="${MAC_CHECK_REMOTE_STORAGE-}"
    STORAGE=()
    [ -z "$storage" ] || STORAGE=(--storage "$storage")
}
on_host() { # on_host <words>: run them on the chosen Mac
    if [ "$HOST" = here ]; then "$@"; else outer_ssh "$HOST" "PATH=/opt/homebrew/bin:\$PATH $(printf '%q ' "$@")"; fi
}
lume_vm() { # lume_vm <verb> <name> [more]: lume, in the storage of the chosen Mac
    local verb="$1"
    shift
    on_host lume "$verb" "$@" ${STORAGE[@]+"${STORAGE[@]}"}
}
clone_vm() { # clone_vm <from> <to>: a copy on write, so it takes a second and no space
    local s=()
    [ "${#STORAGE[@]}" -eq 0 ] || s=(--source-storage "${STORAGE[1]}" --dest-storage "${STORAGE[1]}")
    on_host lume clone "$1" "$2" ${s[@]+"${s[@]}"} >/dev/null 2>&1
}
address() { lume_vm get "$1" --format json 2>/dev/null | jq -r '(if type == "array" then .[0] else . end).ipAddress // empty' 2>/dev/null; }

WORK="$(mktemp -d "${TMPDIR:-/tmp}/mac-check.XXXXXX")" || exit 2
CLONE=""
finish() {
    local rc=$?
    trap - EXIT INT TERM HUP
    if [ -n "$CLONE" ]; then
        lume_vm stop "$CLONE" >/dev/null 2>&1
        if [ "$mode" = run ]; then lume_vm delete "$CLONE" --force >/dev/null 2>&1 || say "could not delete the machine $CLONE on $HOST"; fi
    fi
    rm -rf "$WORK"
    exit "$rc"
}
trap finish EXIT
trap 'exit 130' INT
trap 'exit 143' TERM HUP

start() { # start <name>: boot it with no window, write the ssh config, wait for its ssh server
    local ip="" i
    if [ "$HOST" = here ]; then
        nohup lume run "$1" --display none --vnc disabled ${STORAGE[@]+"${STORAGE[@]}"} </dev/null >/dev/null 2>&1 &
    else
        outer_ssh "$HOST" "PATH=/opt/homebrew/bin:\$PATH nohup lume run $(printf '%q ' "$1" --display none --vnc disabled ${STORAGE[@]+"${STORAGE[@]}"}) </dev/null >/dev/null 2>&1 &"
    fi
    for ((i = 0; i < 60; i++)); do
        ip="$(address "$1")"
        if [[ "$ip" =~ ^[0-9.]+$ ]]; then
            # A clone lives for one run on a private network, so there is no host key to remember.
            {
                printf 'Host guest\n  HostName %s\n  User %s\n  IdentityFile "%s"\n' "$ip" "$USER_IN" "$MAC_CHECK_KEY"
                printf '  %s\n' 'IdentitiesOnly yes' 'BatchMode yes' 'ConnectTimeout 5' 'StrictHostKeyChecking no' \
                    'UserKnownHostsFile /dev/null' 'LogLevel ERROR' 'ServerAliveInterval 15' 'ServerAliveCountMax 4'
                [ "$HOST" = here ] || printf '  ProxyCommand ssh %s -o BatchMode=yes -W %%h:%%p %s\n' \
                    "${MAC_CHECK_SSH_CONFIG:+-F \"$MAC_CHECK_SSH_CONFIG\"}" "$HOST"
            } >"$WORK/ssh.conf"
            ssh -n -F "$WORK/ssh.conf" guest true 2>/dev/null && return 0
        fi
        sleep 1
    done
    return 1
}

if [ "$mode" = setup ]; then
    use_host here
    lume_vm get "$VM" >/dev/null 2>&1 && die 2 "a machine named $VM exists already; delete it first, or name another in MAC_CHECK_VM"
    clone_vm "$1" "$VM" || die 3 "could not clone $1 (is it stopped, and in the same storage?)"
    CLONE="$VM"
    lume_vm set "$VM" --cpu 8 >/dev/null 2>&1
    start "$VM" || die 3 "$VM did not start"
    ssh -F "$WORK/ssh.conf" guest 'xcodebuild -version && cat >ci-tools.sh && /bin/bash ci-tools.sh spacedown-tools --all && sync' \
        <"$(dirname "$SELF")/ci-tools.sh" || die 1 "the tools did not install; delete $VM and try again"
    ssh -F "$WORK/ssh.conf" guest 'osascript -e "tell application \"System Events\" to shut down"' >/dev/null 2>&1
    say "$VM is ready"
    exit 0
fi

number="$1"
began=$SECONDS
cd "$(dirname "$SELF")/.." || exit 2
get() { jq -r "$1" <<<"$pr"; }
# For some seconds after a push the API still names the old head. Git knows the new one at once.
for ((i = 0; i < 12; i++)); do
    pr="$(gh pr view "$number" --json state,isCrossRepository,headRefOid,title,body,url)" || die 2 "could not read pull request $number"
    pushed="$(git ls-remote "$(get '.url | sub("/pull/[0-9]+$"; "")')" "refs/pull/$number/head" | cut -f1)"
    [ "$pushed" != "$(get .headRefOid)" ] || break
    [ "$(get .state)" = OPEN ] || break
    sleep "${MAC_CHECK_POLL:-5}"
done
[ "$(get .state)" = OPEN ] || die 2 "pull request $number is not open"
[ "$(get .isCrossRepository)" = false ] || die 2 "pull request $number is from a fork: its code never runs on our machines, the hosted Mac jobs check it"
head="$(get .headRefOid)"
[ "$pushed" = "$head" ] || die 2 "GitHub names the head $head, but $pushed was pushed; try again in a minute"
behind="$(gh api "repos/{owner}/{repo}/compare/main...$head" --jq .behind_by)" || die 2 "could not compare $head with main"
[ "$behind" = 0 ] || die 2 "main has $behind commit(s) that this branch lacks: merge main into it first, so that the check sees what will be merged"
get .title >"$WORK/title"
get .body >"$WORK/body"

for name in ${MAC_CHECK_HOSTS:-here}; do
    use_host "$name"
    running="$(on_host pgrep -f '[l]ume run' 2>/dev/null | wc -l | tr -d ' ')"
    [ "$running" -lt "$MAX_MACHINES" ] || { say "$name: both places are taken"; continue; }
    lume_vm get "$VM" >/dev/null 2>&1 || { say "$name: no machine named $VM"; continue; }
    CLONE="$VM-$number-$$"
    if clone_vm "$VM" "$CLONE" && start "$CLONE"; then break; fi
    say "$name: the machine did not start"
    lume_vm stop "$CLONE" >/dev/null 2>&1
    lume_vm delete "$CLONE" --force >/dev/null 2>&1
    CLONE=""
done
[ -n "$CLONE" ] || die 3 "no machine is free; nothing was posted"
say "$head: the machine is up after $((SECONDS - began))s"

rc=0
repokit pr run-check "$number" --context "$CONTEXT" --post-failure --timeout 15m ${dry[@]+"${dry[@]}"} \
    -- /bin/bash "$SELF" --in-checkout "$WORK" >"$WORK/repokit.log" 2>&1 || rc=$?
log="${TMPDIR:-/tmp}/mac-check-$number-${head:0:8}.log"
[ ! -f "$WORK/log" ] || { cp "$WORK/log" "$log"; grep -E '^(ok|FAIL|fix:|tests:|check:|== .*FAILED|size-budget:|scripts/)' "$WORK/log"; say "the whole log: $log"; }
grep -E '(posted|would post|error|moved|refused|aborted)' "$WORK/repokit.log" | head -n 5
say "exit $rc after $((SECONDS - began))s"
[ "$rc" -eq 0 ] || exit 1
[ "${#dry[@]}" -eq 0 ] || exit 0

# "CI summary" looked for the status when the push started it, so it has to look again.
for ((i = 0; i < 30; i++)); do
    run="$(gh run list --workflow ci.yml --commit "$head" --event pull_request --limit 1 --json databaseId,status,conclusion \
        --jq '.[0] // empty | "\(.databaseId) \(.status) \(.conclusion)"')" || break
    case "$run" in
    *" completed success") exit 0 ;;
    *" completed "*)
        gh run rerun "${run%% *}" --failed && say "CI summary runs again"
        exit 0
        ;;
    esac
    sleep 10
done
say "run the CI summary job again by hand: gh run rerun <run> --failed"
