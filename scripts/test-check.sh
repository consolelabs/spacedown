#!/usr/bin/env bash
# test-check.sh - keep scripts/check.sh and AGENTS.md saying the same thing.
#
#   1. check.sh and tests.sh refuse a bad option
#   2. check.sh runs tests.sh, and every test file has a line there or in the smoke suite
#   3. no test opens a browser on a real Mac: each one that can asks tests/browser-ok.sh
#   4. AGENTS.md and docs/dev/testing.md point at scripts/check.sh
#   5. the settings file wires both guards and the lesson index
#   6. the lesson index is short and links every note, and every note has its frontmatter
# Runs no check itself, so it is fast. bash 3.2 safe.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 2

fails=0
ok() { echo "PASS  $1"; }
bad() { echo "FAIL  $1"; fails=$((fails + 1)); }

rc=0
bash scripts/check.sh --nope >/dev/null 2>&1 || rc=$?
if [ "$rc" -eq 2 ]; then ok "a bad option exits 2"; else bad "a bad option exited $rc, expected 2"; fi

rc=0
bash scripts/tests.sh --nope >/dev/null 2>&1 || rc=$?
if [ "$rc" -eq 2 ]; then ok "tests.sh: a bad option exits 2"; else bad "tests.sh: a bad option exited $rc, expected 2"; fi
if grep -Fq "scripts/tests.sh --static" scripts/check.sh && grep -Eq '^step "tests" .*scripts/tests.sh$' scripts/check.sh; then
    ok "check.sh runs tests.sh"
else
    bad "check.sh does not run scripts/tests.sh (repokit sync may have replaced it)"
fi

# Every test file has a line in tests.sh, so a new one cannot be forgotten.
for f in tests/*-test.sh tests/*-test.js scripts/test-*.sh integrations/safari/quick-look/test-*.js web/test/*-test.js web/extension/test/*-test.js site/test/*-test.js; do
    case "$f" in
    tests/mcp-test.js) where=tests/smoke.sh ;;           # a section of the smoke suite
    tests/intel-slice-test.sh) where=.github/workflows/ci.yml ;; # needs an Intel Mac and a built app
    integrations/*/test-panel-network.js) where=tests/smoke.sh ;; # starts a browser
    *) where=scripts/tests.sh ;;
    esac
    case "$f" in web/* | site/*) name="${f%.*}" ;; *) name="$(basename "${f%.*}")" ;; esac # three folders, the same names
    if grep -Eq -- "$name(\.| |\")" "$where"; then ok "$where runs $f"; else bad "$where does not run $f"; fi
done

# A hidden browser still shows on the desktop of the person who works on that Mac.
for f in $(grep -lE -- '--headless|Helium\.app|--shot|"shot"|headless Chrome|"\./browser\.js"' tests/*.sh tests/*.js scripts/test-*.sh integrations/safari/quick-look/test-*.js web/test/*-test.js web/extension/test/*-test.js); do
    [ "$f" != scripts/test-check.sh ] || continue
    if grep -Fq "browser-ok.sh" "$f"; then ok "$f asks before it opens a browser"; else bad "$f can open a browser and does not ask tests/browser-ok.sh"; fi
done
stub="$(mktemp -d "${TMPDIR:-/tmp}/test-check.XXXXXX")" || exit 1
trap 'rm -rf "$stub"' EXIT
printf '#!/bin/sh\necho "$FAKE_VMM"\n' >"$stub/sysctl" && chmod +x "$stub/sysctl"
asks() { # asks <0 real Mac, 1 guest> <CI> <SPACEDOWN_TEST_BROWSER>
    FAKE_VMM="$1" CI="$2" SPACEDOWN_TEST_BROWSER="$3" PATH="$stub:$PATH" /bin/bash tests/browser-ok.sh
}
if line="$(asks 0 "" "")"; then bad "browser-ok.sh lets a test open a browser on a real Mac"; else
    case "$line" in "skip: "*) ok "a real Mac opens no browser, and says so" ;; *) bad "browser-ok.sh prints no skip line" ;; esac
fi
if asks 1 "" "" && asks 0 true "" && asks 0 "" /some/browser; then
    ok "a test machine, CI and SPACEDOWN_TEST_BROWSER open one"
else
    bad "browser-ok.sh refuses a test machine, CI or SPACEDOWN_TEST_BROWSER"
fi

for cmd in "tests/smoke.sh" "tests/katex-one-test.sh" "tests/size-budget-test.sh" "tests/safari-agent-test.sh" "tests/hljs-bundle-test.js" "actionlint"; do
    if grep -Fq -- "$cmd" AGENTS.md; then ok "AGENTS.md lists $cmd"; else bad "AGENTS.md does not list $cmd"; fi
done

for doc in AGENTS.md docs/dev/testing.md; do
    if grep -Fq -- "scripts/check.sh" "$doc"; then ok "$doc points at scripts/check.sh"; else bad "$doc does not mention scripts/check.sh"; fi
done

if grep -Fq "scripts/agent-guard.sh" .claude/settings.json && grep -Fq "scripts/repo-guard.sh" .claude/settings.json && grep -Fq "scripts/agent-lessons.sh" .claude/settings.json; then
    ok "settings.json wires both guards and the lesson index"
else
    bad "settings.json does not wire scripts/agent-guard.sh, scripts/repo-guard.sh and scripts/agent-lessons.sh"
fi

# Claude Code shows only a short preview of a longer index.
dir=.claude/memory
before=$fails
size="$(wc -c <"$dir/MEMORY.md" | tr -d ' ')"
[ "$size" -lt 10000 ] || bad "MEMORY.md is $size characters; keep it under 10,000"
links="$(grep -o '([a-z0-9][a-z0-9-]*\.md)' "$dir/MEMORY.md" | tr -d '()')"
for n in $links; do [ -f "$dir/$n" ] || bad "MEMORY.md links $n, which does not exist"; done
for f in "$dir"/*.md; do
    n="$(basename "$f")"
    [ "$n" != MEMORY.md ] || continue
    printf '%s\n' "$links" | grep -qx "$n" || bad "$n is not linked from MEMORY.md"
    [ "$(head -n 1 "$f")" = --- ] && grep -q '^name: ' "$f" && grep -q '^description: ' "$f" || bad "$n has no frontmatter with name and description"
    [ "$(wc -c <"$f")" -le 1500 ] || bad "$n is too long; keep a note short (fact, why, how to apply)"
done
[ "$fails" -ne "$before" ] || ok "the lesson index is in order"

echo "failures: $fails"
[ "$fails" -eq 0 ]
