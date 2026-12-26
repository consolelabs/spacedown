#!/bin/bash
# safari-agent-test.sh: run the real integrations/build-safari.sh --with-safari against
# a temporary HOME, with fake build tools and a fake launchctl, and check what it does
# to the LaunchAgent. Nothing outside the temporary directory is touched.
#
#   bash tests/safari-agent-test.sh
#   SRC_ROOT=<tree> bash tests/safari-agent-test.sh   # test another copy of integrations/
#
# macOS only (plutil). bash 3.2 safe.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SRC_ROOT="${SRC_ROOT:-$ROOT}"
if [ "$(uname -s)" != "Darwin" ]; then
    echo "safari-agent-test: skipped (needs macOS plutil)"
    exit 0
fi

TMP="$(mktemp -d "${TMPDIR:-/tmp}/safari-agent.XXXXXX")" || exit 1
TMP="$(cd "$TMP" && pwd -P)"
trap 'rm -rf "$TMP"' EXIT

pass=0
fails=0
check() { # check <label> <command...>
    local label="$1"
    shift
    if "$@" >/dev/null 2>&1; then
        pass=$((pass + 1))
    else
        echo "FAIL  $label"
        fails=$((fails + 1))
    fi
}

# A throwaway copy of the tree: the installer writes into its own build directories.
TREE="$TMP/tree"
mkdir -p "$TREE/integrations/safari/SpacedownDrop/SpacedownDrop.xcodeproj" \
    "$TREE/integrations/safari/quick-look/Resources" "$TREE/assets" "$TREE/scripts"
cp "$SRC_ROOT/integrations/notary-auth.sh" "$TREE/integrations/"
cp -R "$SRC_ROOT/integrations/safari/helper" "$SRC_ROOT/integrations/safari/entitlements" "$TREE/integrations/safari/"
cp "$SRC_ROOT/integrations/safari/quick-look/SpacedownQL.entitlements" "$TREE/integrations/safari/quick-look/"
: >"$TREE/integrations/spacedown-open"
: >"$TREE/assets/vscode-preview-head.html"
# lsregister is called by absolute path, so it is stubbed in the copy.
sed 's|^LSREGISTER=.*|LSREGISTER=/usr/bin/true|' "$SRC_ROOT/integrations/build-safari.sh" \
    >"$TREE/integrations/build-safari.sh"
grep -q '^LSREGISTER=/usr/bin/true$' "$TREE/integrations/build-safari.sh" || {
    echo "safari-agent-test: could not stub lsregister"
    exit 1
}

STUBS="$TMP/stubs"
mkdir -p "$STUBS"
stub() { # stub <path>: the script body comes on stdin
    cat >"$1"
    chmod +x "$1"
}
for name in codesign xcodegen pluginkit open node; do
    printf '#!/bin/bash\nexit 0\n' | stub "$STUBS/$name"
done
for name in build-ql-skin build-ql-katex; do
    printf '#!/bin/bash\nf="$(mktemp "${TMPDIR}/skin.XXXXXX")"\necho "$f"\n' | stub "$TREE/scripts/$name"
done
stub "$STUBS/xcodebuild" <<'EOF'
#!/bin/bash
while [ $# -gt 0 ]; do
    case "$1" in
    -scheme) scheme="$2" ;;
    -configuration) config="$2" ;;
    -derivedDataPath) data="$2" ;;
    esac
    shift
done
out="$data/Build/Products/$config"
if [ "$scheme" = SpacedownQL ]; then
    mkdir -p "$out/SpacedownQL.appex/Contents/Resources"
    echo "var pele = {};" > "$out/SpacedownQL.appex/Contents/Resources/pele.global.js" # the build packs it
else
    mkdir -p "$out/Spacedown.app/Contents/PlugIns/SpacedownDrop Extension.appex"
fi
EOF
stub "$STUBS/swiftc" <<'EOF'
#!/bin/bash
while [ $# -gt 0 ]; do
    [ "$1" = -o ] && out="$2"
    shift
done
printf '#!/bin/bash\necho "helper args=$#"\n' >"$out"
chmod +x "$out"
EOF
# Loaded jobs live in $LC_STATE/<label>, holding the Mach service each one claims.
# Like launchd, it refuses a second claim. FAIL_LABEL makes one bootstrap fail.
stub "$STUBS/launchctl" <<'EOF'
#!/bin/bash
echo "$*" >>"$LC_STATE.log"
case "$1" in
bootout) rm "$LC_STATE/${2##*/}" 2>/dev/null || exit 3 ;;
bootstrap)
    label="$(/usr/bin/plutil -extract Label raw -o - "$3")" || exit 5
    [ "$label" = "${FAIL_LABEL:-}" ] && exit 5
    service="$(/usr/bin/plutil -extract MachServices xml1 -o - "$3" | sed -n 's|.*<key>\(.*\)</key>.*|\1|p')"
    grep -qx "$service" "$LC_STATE"/* 2>/dev/null && exit 5
    echo "$service" >"$LC_STATE/$label"
    ;;
esac
EOF

# new_home <name>: a fresh HOME and launchd state for one case.
new_home() {
    H="$TMP/$1/home"
    LC="$TMP/$1/launchd"
    AGENTS="$H/Library/LaunchAgents"
    JOBS="$H/.local/libexec/jobs"
    mkdir -p "$AGENTS" "$LC" "$TMP/$1/tmp"
}
install_app() { # install_app <CONFIG> [FAIL_LABEL]; sets RC and OUT
    RC=0
    OUT="$(env -i HOME="$H" PATH="$STUBS:/usr/bin:/bin" TMPDIR="$TMP" LC_STATE="$LC" \
        FAIL_LABEL="${2:-}" CONFIG="$1" BUNDLE_CLI=0 \
        /bin/bash "$TREE/integrations/build-safari.sh" --with-safari 2>&1)" || RC=$?
}
# seed_agent <label> <program> <mach service>: an agent already installed and loaded.
seed_agent() {
    cat >"$AGENTS/$1.plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>$1</string>
<key>ProgramArguments</key><array><string>$2</string></array>
<key>MachServices</key><dict><key>$3</key><true/></dict>
</dict></plist>
EOF
    echo "$3" >"$LC/$1"
}
value() { /usr/bin/plutil -extract "$2" raw -o - "$1" 2>/dev/null; }
is() { [ "$(value "$1" "$2")" = "$3" ]; }
loaded() { [ "$(ls "$LC" | tr '\n' ' ')" = "$1" ]; }
args_count() { is "$1" ProgramArguments "$2"; }
# Run the plist's program the way launchd would.
runs_as() { # runs_as <plist> <expected output>
    local prog arg
    prog="$(value "$1" ProgramArguments.0)"
    if arg="$(value "$1" ProgramArguments.1)"; then
        [ "$("$prog" "$arg")" = "$2" ]
    else
        [ "$("$prog")" = "$2" ]
    fi
}

NEW=so.console.spacedown

# BUNDLE_CLI=0 after a build with the CLI, in the same build folder: the store build after a direct one.
new_home leftover
LEFT="$TREE/integrations/safari/SpacedownDrop/build/Build/Products/Release/Spacedown.app/Contents/Resources/cli"
mkdir -p "$LEFT/bin"
: >"$LEFT/bin/spacedown"
install_app Release
check "leftover: the build runs" [ "$RC" -eq 0 ]
check "leftover: BUNDLE_CLI=0 leaves no CLI of an earlier build in the app" [ ! -e "$LEFT" ]
check "leftover: nor in the installed app" [ ! -e "$H/Applications/Spacedown.app/Contents/Resources/cli" ]
OLD=dfoundation.spacedown.render

for config in Release Debug; do
    if [ "$config" = Debug ]; then
        s=.dev h=-dev
    else
        s="" h=""
    fi
    new="$NEW$s" old="$OLD$s" app="dfoundation.spacedown$s"

    new_home "fresh$s"
    install_app "$config"
    plist="$AGENTS/$new.plist" helper="$H/.local/libexec/spacedown-render$h"
    check "$config fresh: exit 0 ($OUT)" [ "$RC" -eq 0 ]
    check "$config fresh: label" is "$plist" Label "$new"
    check "$config fresh: mach service" grep -qx "$old" "$LC/$new"
    check "$config fresh: app id" is "$plist" AssociatedBundleIdentifiers.0 "$app"
    check "$config fresh: job link" [ "$(readlink "$JOBS/$new")" = "$helper" ]
    check "$config fresh: program is the job link" is "$plist" ProgramArguments.0 "$JOBS/$new"
    check "$config fresh: no extra argument" args_count "$plist" 1
    check "$config fresh: link runs without an argument" runs_as "$plist" "helper args=0"

    new_home "upgrade$s"
    seed_agent "$old" "$H/.local/libexec/spacedown-render$h" "$old"
    cp "$AGENTS/$old.plist" "$TMP/old.plist"
    install_app "$config"
    check "$config upgrade: exit 0" [ "$RC" -eq 0 ]
    check "$config upgrade: only the new agent is loaded" loaded "$new "
    check "$config upgrade: old plist left LaunchAgents" [ ! -e "$AGENTS/$old.plist" ]
    check "$config upgrade: a copy is kept" cmp -s "$TMP/old.plist" "$H/.local/state/spacedown/replaced-agents/$old.plist"
    check "$config upgrade: the output names the copy" grep -q "replaced-agents/$old.plist" <<<"$OUT"

    new_home "failure$s"
    seed_agent "$old" "$H/.local/libexec/spacedown-render$h" "$old"
    cp "$AGENTS/$old.plist" "$TMP/old.plist"
    install_app "$config" "$new"
    check "$config load failure: exit is not 0" [ "$RC" -ne 0 ]
    check "$config load failure: old plist is back" cmp -s "$TMP/old.plist" "$AGENTS/$old.plist"
    check "$config load failure: old agent is loaded" loaded "$old "
    check "$config load failure: new plist is not left to load at login" [ ! -e "$AGENTS/$new.plist" ]
done

# A plist under the old name that is not ours: another program, or another Label.
new_home foreign-program
seed_agent "$OLD" /usr/local/bin/other other.service
cp "$AGENTS/$OLD.plist" "$TMP/old.plist"
install_app Release
check "foreign program: exit 0" [ "$RC" -eq 0 ]
check "foreign program: plist untouched" cmp -s "$TMP/old.plist" "$AGENTS/$OLD.plist"
check "foreign program: still loaded" [ -e "$LC/$OLD" ]

new_home foreign-label
seed_agent "$OLD" "$H/.local/libexec/spacedown-render" other.service
/usr/bin/plutil -replace Label -string com.example.other "$AGENTS/$OLD.plist"
cp "$AGENTS/$OLD.plist" "$TMP/old.plist"
install_app Release
check "foreign label: plist untouched" cmp -s "$TMP/old.plist" "$AGENTS/$OLD.plist"
check "foreign label: still loaded" [ -e "$LC/$OLD" ]

# A regular file at the job path is a starter: keep it, hand it the helper.
new_home starter
mkdir -p "$JOBS"
printf '#!/bin/bash\necho "starter $1"\nexec "$@"\n' | stub "$JOBS/$NEW"
cp "$JOBS/$NEW" "$TMP/starter.orig"
install_app Release
helper="$H/.local/libexec/spacedown-render"
check "starter: exit 0" [ "$RC" -eq 0 ]
check "starter: still a regular file" [ ! -L "$JOBS/$NEW" ]
check "starter: unchanged" cmp -s "$TMP/starter.orig" "$JOBS/$NEW"
check "starter: program is the starter" is "$AGENTS/$NEW.plist" ProgramArguments.0 "$JOBS/$NEW"
check "starter: helper is the first argument" is "$AGENTS/$NEW.plist" ProgramArguments.1 "$helper"
check "starter: starts the helper" runs_as "$AGENTS/$NEW.plist" "starter $helper
helper args=0"

echo "safari-agent-test: $pass passed, $fails failed"
[ "$fails" -eq 0 ]
