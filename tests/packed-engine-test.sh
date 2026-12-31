#!/usr/bin/env bash
# packed-engine-test.sh: the CLI inside the app draws Mermaid diagrams with the packed engine.
#
#   bash tests/packed-engine-test.sh [<built Spacedown.app>]
#
# build-safari.sh leaves pele.lzma in the extension and removes pele.global.js. Without an app,
# the test stages one with that layout.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP="${1:-}"
T="$(mktemp -d "${TMPDIR:-/tmp}/packed-engine-test.XXXXXX")"
trap 'rm -rf "$T"' EXIT
pass=0; fail=0
ok() { echo "  ok   $1"; pass=$((pass + 1)); }
no() { echo "  FAIL $1"; fail=$((fail + 1)); }

if [[ -z "$APP" ]]; then
  APP="$T/Spacedown.app"
  mkdir -p "$APP/Contents/PlugIns/SpacedownQL.appex/Contents"
  "$ROOT/scripts/bundle-cli" "$APP" >/dev/null
  rsync -a "$ROOT/integrations/safari/quick-look/Resources" "$APP/Contents/PlugIns/SpacedownQL.appex/Contents/"
  ENGINE="$APP/Contents/PlugIns/SpacedownQL.appex/Contents/Resources/pele"
  # The same packing as build-safari.sh.
  osascript -l JavaScript -e 'ObjC.import("Foundation"); function run(a) {
    var packed = $.NSData.dataWithContentsOfFile(a[0]).compressedDataUsingAlgorithmError($.NSDataCompressionAlgorithmLZMA, null);
    if (!packed.writeToFileAtomically(a[1], true)) throw new Error("cannot write " + a[1]);
  }' "$ENGINE.global.js" "$ENGINE.lzma" >/dev/null
  rm -f "$ENGINE.global.js"
fi
RES="$APP/Contents/PlugIns/SpacedownQL.appex/Contents/Resources"

echo "[1] the app holds the engine packed only"
if [[ -s "$RES/pele.lzma" && ! -e "$RES/pele.global.js" ]]; then ok "pele.lzma, no pele.global.js"; else no "pele.lzma is missing, or pele.global.js is still there"; fi

echo "[2] the CLI in the app draws the diagrams of the fixture"
"$APP/Contents/Resources/cli/bin/spacedown" "$ROOT/tests/fixture/mermaid.md" --no-open --out "$T/page.html" >/dev/null 2>"$T/err" || cat "$T/err"
n="$(grep -c '<p class="sd-diagram">.*<source .*srcset="data:image/svg+xml,' "$T/page.html" 2>/dev/null)"
if [[ "$n" == "2" ]]; then ok "2 diagrams drawn"; else no "${n:-0} of 2 diagrams drawn"; fi
if grep -q 'Shown as code. Line 2 is not finished yet.' "$T/page.html" 2>/dev/null; then ok "the unfinished diagram stays code and says why"; else no "the unfinished diagram does not say why it stays code"; fi

echo "packed-engine-test: $pass passed, $fail failed"
[[ $fail -eq 0 ]]
