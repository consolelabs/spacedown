#!/usr/bin/env bash
# tests.sh - every test of this repo, the parts at the same time. scripts/check.sh runs it after
# Repokit's own checks; CI and scripts/mac-check.sh run it too, so there is one list of tests.
# Needs no plugin. Exit 0: all clear. Exit 1: a part failed. Exit 2: bad usage.
#
#   bash scripts/tests.sh            the smoke suite (one part for each section) and the unit tests
#   bash scripts/tests.sh --quick    without the smoke suite, for the
#                                    inner loop; run the full one before the PR
#   bash scripts/tests.sh --static   syntax, the agent guard and CI script tests, actionlint: seconds
#   bash scripts/tests.sh --app      build the app (never installed) and check its size budget
#   bash scripts/tests.sh --part <name>   one part alone, with its output on the terminal
#   bash scripts/tests.sh --list     the parts of a full run
#
# TEST_JOBS=<n> parts run at once (default: half the processors, at least 2).
# TEST_NO_SKIP=1 fails a part that skipped a check for a missing tool: CI and the check machine
# have every tool. bash 3.2 safe, and every part runs under /bin/bash.
# The live Quick Look panel is not run here (AGENTS.md, "Commands").
set -uo pipefail
cd "$(dirname "$0")/.." || exit 2

SELF="$PWD/scripts/tests.sh"
RENDER_CORE="test-render test-contract test-sanitize test-boxdraw test-xray test-present test-reading-off test-outline test-changes test-look test-reading test-opening test-abbr test-bars test-speed test-marks test-mdx test-diagrams test-place"

# The slow ones first, so that the last part to finish is a short one.
full_parts() {
    local s first="shot quicklook reading cli mcp"
    printf 'smoke:%s\n' $first
    echo settings
    for s in $(/bin/bash tests/smoke.sh --list); do
        case " $first " in *" $s "*) ;; *) echo "smoke:$s" ;; esac
    done
    unit_parts
}
unit_parts() { printf '%s\n' render-core katex packed-engine safari-agent size-budget release-notes hljs place-lines place-service app-menu web extension site; }
static_parts() { printf '%s\n' repo-guard syntax ci-summary mac-check release-all kit-hook check-list actionlint; }

run_smoke() { # run_smoke <section>: the section must reach its last line, not only exit 0
    local log rc=0
    log="$(mktemp "${TMPDIR:-/tmp}/tests-smoke.XXXXXX")" || return 1
    /bin/bash tests/smoke.sh --only "$1" >"$log" 2>&1 || rc=$?
    cat "$log"
    grep -Eq '^smoke: all [0-9]+ passed$' "$log" || rc=1
    rm -f "$log"
    return "$rc"
}

syntax() { # bash 3.2 parses every shell script that a test, a hook or CI runs
    local f bad=0 n=0
    for f in tests/*.sh scripts/*.sh .githooks/*; do
        n=$((n + 1))
        /bin/bash -n "$f" || bad=1
    done
    [ "$bad" -eq 0 ] && echo "$n scripts parse under /bin/bash"
}

lint_workflows() {
    if command -v actionlint >/dev/null 2>&1; then actionlint && echo "actionlint: clean"; else
        echo "skip: actionlint is not installed (brew install actionlint); CI runs it"
    fi
}

app() { # built with every target; measured as a release has it, without the opt-in Safari extension
    local log app stage rc=0
    stage="$(mktemp -d "${TMPDIR:-/tmp}/tests-app.XXXXXX")" || return 1
    log="$stage/build.log"
    NO_INSTALL=1 /bin/bash integrations/build-safari.sh --with-safari >"$log" 2>&1 || rc=1
    cat "$log"
    app="$(tail -n 1 "$log")"
    [ "$rc" -eq 0 ] && [ -d "$app/Contents" ] || { echo "the app did not build"; rm -rf "$stage"; return 1; }
    mkdir "$stage/dmg"
    ditto "$app" "$stage/dmg/Spacedown.app" &&
        rm -rf "$stage/dmg/Spacedown.app/Contents/PlugIns/SpacedownDrop Extension.appex" &&
        ln -s /Applications "$stage/dmg/Applications" &&
        hdiutil create -volname Spacedown -srcfolder "$stage/dmg" -fs HFS+ -format UDZO -ov "$stage/app.dmg" >/dev/null 2>&1 &&
        /bin/bash scripts/size-budget --unsigned "$stage/dmg/Spacedown.app" "$stage/app.dmg" || rc=1
    rm -rf "$stage"
    return "$rc"
}

part() {
    local t rc=0
    case "$1" in
    smoke:*) run_smoke "${1#smoke:}" ;;
    # One part: both use the settings store of the test build.
    settings) /bin/bash tests/space-bar-test.sh && /bin/bash tests/reading-tab-test.sh ;;
    katex) /bin/bash tests/katex-one-test.sh ;;
    packed-engine) /bin/bash tests/packed-engine-test.sh ;;
    safari-agent) /bin/bash tests/safari-agent-test.sh ;;
    size-budget) /bin/bash tests/size-budget-test.sh ;;
    release-notes) /bin/bash tests/release-notes-test.sh ;;
    hljs) node tests/hljs-bundle-test.js ;;
    place-lines) node tests/place-lines-test.js ;;
    place-service) /bin/bash tests/place-service-test.sh ;;
    app-menu) /bin/bash tests/app-menu-test.sh ;;
    web) node web/test/build-test.js && node web/test/browser-test.js ;;
    extension) node web/extension/test/build-test.js && node web/extension/test/browser-test.js ;;
    site) node site/test/build-test.js ;;
    render-core)
        for t in $RENDER_CORE; do node "integrations/safari/quick-look/$t.js" || { echo "$t failed"; rc=1; }; done
        return "$rc"
        ;;
    syntax) syntax ;;
    repo-guard) /bin/bash scripts/test-repo-guard.sh ;;
    kit-hook) /bin/bash scripts/test-agent-kit-hook.sh ;;
    check-list) /bin/bash scripts/test-check.sh ;;
    ci-summary) /bin/bash scripts/test-ci-summary.sh ;;
    mac-check) /bin/bash scripts/test-mac-check.sh ;;
    release-all) /bin/bash scripts/test-release-all.sh ;;
    actionlint) lint_workflows ;;
    app) app ;;
    *) echo "tests: no part named $1 (see --list)" >&2; return 2 ;;
    esac
}

# worker <name>: what xargs starts. One line for each part, and its log kept for a failure.
worker() {
    local log="$TESTS_DIR/$1.log" from=$SECONDS rc=0 skips last
    part "$1" >"$log" 2>&1 || rc=$?
    skips="$(grep -Ei '(^|[^a-z])skip(ped)?:|\] skipped:' "$log" || true)"
    if [ "$rc" -eq 0 ] && [ -n "$skips" ] && [ "${TEST_NO_SKIP:-0}" = 1 ]; then
        echo "a check was skipped, and TEST_NO_SKIP=1 wants every tool" >>"$log"
        rc=1
    fi
    if [ "$rc" -eq 0 ]; then
        last="$(tail -n 1 "$log")"
        printf 'ok    %s (%ss) %s\n' "$1" "$((SECONDS - from))" "$last"
        [ -z "$skips" ] || printf 'note  %s: %s\n' "$1" "$(printf '%s\n' "$skips" | head -n 1)"
    else
        : >"$TESTS_DIR/$1.failed"
        printf 'FAIL  %s (%ss)\n' "$1" "$((SECONDS - from))"
    fi
}

run_parts() { # the names on stdin
    local jobs names f n fails=0
    jobs="${TEST_JOBS:-$(($(sysctl -n hw.ncpu 2>/dev/null || echo 4) / 2))}"
    [ "$jobs" -ge 2 ] || jobs=2
    names="$(cat)"
    TESTS_DIR="$(mktemp -d "${TMPDIR:-/tmp}/tests.XXXXXX")" || exit 1
    export TESTS_DIR
    trap 'rm -rf "$TESTS_DIR"' EXIT
    printf '%s\n' "$names" | xargs -P "$jobs" -n 1 /bin/bash "$SELF" --worker
    n="$(printf '%s\n' "$names" | wc -l | tr -d ' ')"
    [ "$(find "$TESTS_DIR" -name '*.log' | wc -l | tr -d ' ')" -eq "$n" ] || { echo "tests: a part did not start"; exit 1; }
    for f in "$TESTS_DIR"/*.failed; do
        [ -e "$f" ] || continue
        fails=$((fails + 1))
        f="${f%.failed}"
        printf '\n---- %s\n' "${f##*/}"
        { grep -E '^ *(FAIL|smoke:)' "$f.log"; echo ...; tail -n 12 "$f.log"; } | head -n 40
        printf 'fix: bash scripts/tests.sh --part %s   (docs/dev/testing.md)\n' "${f##*/}"
    done
    echo "tests: $n parts, $fails failed"
    [ "$fails" -eq 0 ]
}

case "$#:${1-}" in
0:) full_parts | run_parts ;;
1:--quick) unit_parts | run_parts ;;
1:--static) static_parts | run_parts ;;
1:--app) echo app | run_parts ;;
1:--list) full_parts ;;
2:--part) part "$2" ;;
2:--worker) worker "$2" ;;
1:-h | 1:--help) awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0" ;;
*)
    echo "tests: unknown option ${1-} (see --help)" >&2
    exit 2
    ;;
esac
