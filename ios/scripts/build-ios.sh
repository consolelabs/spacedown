#!/usr/bin/env bash
# build-ios.sh - build the iOS app and its Safari extension. Uploads nothing, opens no window.
#
#   bash ios/scripts/build-ios.sh --project   write what git leaves out: the icon, the web parts, the Xcode project
#   bash ios/scripts/build-ios.sh --check     --project, then test the file reader and build for the simulator and the device, unsigned
#   bash ios/scripts/build-ios.sh --test-page run the real page in a web view of macOS: in a virtual machine, never on a daily-use Mac
#   bash ios/scripts/build-ios.sh --archive   a signed ios/build/Spacedown.ipa for TestFlight. BUILD_NUMBER=<yyyymmddHHMM>
#   build-ios.sh --embed <safari-extension|reader-web>   the build phases of Xcode call this
#
# Needs node, xcodegen and Xcode. --archive needs the "Apple Distribution" identity of the team and an
# App Store profile for each of the two bundle ids; it looks them up and never asks Apple for one.
set -euo pipefail

IOS="$(cd "$(dirname "$0")/.." && pwd)"
ROOT="$(dirname "$IOS")"
MADE="$IOS/Generated"
OUT="$IOS/build"
TEAM="W777S7V8TN"
APP_ID="dfoundation.spacedown"
EXT_ID="$APP_ID.safari-extension"
ICON="integrations/safari/SpacedownDrop/SpacedownDrop/Assets.xcassets/AppIcon.appiconset/icon_1024.png"
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin" # Xcode starts a build phase with a bare one

die() { echo "build-ios: $*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || die "$1 is not installed"; }

make_extension() { # make_extension <folder>
    node "$ROOT/web/extension/build.js" --safari "$1"
    check_extension "$1"
}
check_extension() { # Safari has no importScripts in a background page and no Chrome version
    local js
    [ -f "$1/manifest.json" ] || die "no manifest.json in $1"
    for js in "$1"/*.js; do
        ! grep -q importScripts "$js" || die "importScripts in $js"
    done
    ! grep -q minimum_chrome_version "$1/manifest.json" || die "minimum_chrome_version in $1/manifest.json"
}
make_reader() { # make_reader <folder>: the page of web/ and its two policies
    node "$ROOT/web/build.js" "$1"
    node -e 'const { PAGE_POLICY: page, WORKER_POLICY: worker } = require(process.argv[1]); console.log(JSON.stringify({ page, worker }))' \
        "$ROOT/web/build.js" >"$1/read/policy.json"
}

project() {
    need node
    need xcodegen
    make_extension "$MADE/safari-extension"
    make_reader "$MADE/reader-web"
    xcrun --sdk macosx swift "$IOS/scripts/app-icon.swift" "$ROOT/$ICON" "$IOS/Spacedown/Assets.xcassets/AppIcon.appiconset/AppIcon.png"
    xcodegen generate --quiet --spec "$IOS/project.yml"
}

embed() { # a build phase of Xcode: fresh parts into the bundle that is being built
    local into="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH" made="$MADE/$PLATFORM_NAME" # two platforms may build at once
    case "$1" in
    safari-extension)
        make_extension "$made/safari-extension"
        rsync -a "$made/safari-extension/" "$into/"
        ;;
    reader-web)
        make_reader "$made/reader-web"
        rsync -a --delete "$made/reader-web/read/" "$into/Reader/"
        ;;
    *) die "nothing to embed is called '$1'" ;;
    esac
}

check_app() { # check_app <Spacedown.app>: both bundles are whole and belong together
    local app="$1" ext="$1/PlugIns/SpacedownSafariExtension.appex" file key
    for file in "$app/Info.plist" "$app/PrivacyInfo.xcprivacy" "$app/Assets.car" "$app/Reader/index.html" "$app/Reader/engine.js" "$app/Reader/policy.json" \
        "$ext/Info.plist" "$ext/PrivacyInfo.xcprivacy" "$ext/background.js" "$ext/SpacedownSafariExtension"; do
        [ -s "$file" ] || die "missing: $file"
    done
    check_extension "$ext"
    [ "$(plutil -extract CFBundleIdentifier raw "$app/Info.plist")" = "$APP_ID" ] || die "wrong bundle id of the app"
    [ "$(plutil -extract CFBundleIdentifier raw "$ext/Info.plist")" = "$EXT_ID" ] || die "wrong bundle id of the extension"
    [ "$(plutil -extract NSExtension.NSExtensionPointIdentifier raw "$ext/Info.plist")" = com.apple.Safari.web-extension ] || die "the extension is no Safari web extension"
    for key in CFBundleShortVersionString CFBundleVersion; do
        [ "$(plutil -extract "$key" raw "$app/Info.plist")" = "$(plutil -extract "$key" raw "$ext/Info.plist")" ] || die "$key of the app and the extension differ"
    done
}

build() { # build <sdk> <destination> <folder of the products>
    local log="$OUT/$1.log"
    if ! xcodebuild build -quiet -project "$IOS/Spacedown.xcodeproj" -scheme Spacedown -configuration Release -sdk "$1" -destination "$2" \
        -derivedDataPath "$OUT/DerivedData-$1" CODE_SIGNING_ALLOWED=NO SWIFT_TREAT_WARNINGS_AS_ERRORS=YES >"$log" 2>&1; then
        grep -E '(error|warning):' "$log" | sort -u | head -n 30 >&2 || true
        die "the $1 build failed, see $log"
    fi
    check_app "$OUT/DerivedData-$1/Build/Products/$3/Spacedown.app"
    echo "ok    $1: Spacedown.app with SpacedownSafariExtension.appex"
}

reader_test() { # reader_test <words>: the reader of the app, compiled for this Mac
    mkdir -p "$OUT"
    xcrun --sdk macosx swiftc -swift-version 6 -parse-as-library -o "$OUT/reader-test" "$IOS/scripts/reader-test.swift" \
        "$IOS"/Spacedown/Reader{File,Assets,Controller}.swift
    "$OUT/reader-test" "$@"
}

profile() { # profile <bundle id>: the name of a valid App Store profile on this Mac
    local file plist="$OUT/profile.plist" day
    day="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    for file in "$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"/*.mobileprovision "$HOME/Library/MobileDevice/Provisioning Profiles"/*.mobileprovision; do
        [ -f "$file" ] || continue
        security cms -D -i "$file" -o "$plist" 2>/dev/null || continue
        [ "$(plutil -extract Entitlements.application-identifier raw "$plist" 2>/dev/null)" = "$TEAM.$1" ] || continue
        # A development or ad hoc profile lists devices; one of the store does not.
        ! plutil -extract ProvisionedDevices json -o /dev/null "$plist" >/dev/null 2>&1 || continue
        [[ "$(plutil -extract ExpirationDate raw "$plist")" > "$day" ]] || continue
        plutil -extract Name raw "$plist"
        return
    done
    return 1
}

archive() {
    local number="${BUILD_NUMBER:-$(date +%Y%m%d%H%M)}" app_profile ext_profile missing=""
    [[ "$number" =~ ^[0-9]+$ ]] || die "BUILD_NUMBER is not a number: $number"
    mkdir -p "$OUT"
    security find-identity -v -p codesigning | grep -q "Apple Distribution: .*($TEAM)" || missing="the Apple Distribution identity of $TEAM"
    app_profile="$(profile "$APP_ID")" || missing="${missing:+$missing, }an App Store profile for $APP_ID"
    ext_profile="$(profile "$EXT_ID")" || missing="${missing:+$missing, }an App Store profile for $EXT_ID"
    [ -z "$missing" ] || die "cannot sign. Missing on this Mac: $missing"
    project
    rm -rf "$OUT/Spacedown.xcarchive" "$OUT/export"
    xcodebuild archive -quiet -project "$IOS/Spacedown.xcodeproj" -scheme Spacedown -destination 'generic/platform=iOS' \
        -archivePath "$OUT/Spacedown.xcarchive" CURRENT_PROJECT_VERSION="$number" CODE_SIGN_STYLE=Manual \
        CODE_SIGN_IDENTITY="Apple Distribution" APP_PROFILE="$app_profile" EXT_PROFILE="$ext_profile"
    check_app "$OUT/Spacedown.xcarchive/Products/Applications/Spacedown.app"
    cat >"$OUT/export.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>method</key><string>app-store-connect</string>
<key>destination</key><string>export</string>
<key>teamID</key><string>$TEAM</string>
<key>signingStyle</key><string>manual</string>
<key>signingCertificate</key><string>Apple Distribution</string>
<key>manageAppVersionAndBuildNumber</key><false/>
<key>provisioningProfiles</key><dict>
<key>$APP_ID</key><string>$app_profile</string>
<key>$EXT_ID</key><string>$ext_profile</string>
</dict></dict></plist>
PLIST
    xcodebuild -exportArchive -quiet -archivePath "$OUT/Spacedown.xcarchive" -exportOptionsPlist "$OUT/export.plist" -exportPath "$OUT/export"
    mv -f "$OUT/export/Spacedown.ipa" "$OUT/Spacedown.ipa"
    echo "ok    $OUT/Spacedown.ipa, build $number. Not uploaded."
}

case "$#:${1-}" in
1:--project) project ;;
1:--check)
    mkdir -p "$OUT"
    project
    reader_test files
    build iphonesimulator 'generic/platform=iOS Simulator' Release-iphonesimulator &
    simulator=$!
    build iphoneos 'generic/platform=iOS' Release-iphoneos &
    device=$!
    failed=0
    wait "$simulator" || failed=1
    wait "$device" || failed=1
    [ "$failed" = 0 ] || die "a build failed"
    echo "build-ios: all checks passed"
    ;;
1:--test-page)
    need node
    make_reader "$MADE/reader-web"
    reader_test page "$MADE/reader-web/read"
    ;;
1:--archive) archive ;;
2:--embed) embed "$2" ;;
*) awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0"; [ "${1-}" = --help ] || exit 2 ;;
esac
