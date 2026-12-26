#!/usr/bin/env bash
# shots.sh <out dir>: draw General and the welcome window off screen (NSHostingView to a
# bitmap), every state, light and dark. No window is shown. Needs swiftc.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
APP="${ROOT}/integrations/safari/SpacedownDrop/SpacedownDrop"
OUT="${1:?usage: shots.sh <out dir>}"
WORK="$(mktemp -d)"
mkdir -p "$OUT"
cat > "${WORK}/main.swift" <<'SWIFT'
import Cocoa
import SwiftUI

let out = URL(fileURLWithPath: CommandLine.arguments[1])
let assets = URL(fileURLWithPath: CommandLine.arguments[2])
for f in ["iAWriterQuattroV.ttf", "iAWriterMonoV.ttf"] {
    CTFontManagerRegisterFontsForURL(assets.appendingPathComponent(f) as CFURL, .process, nil)
}
NSApplication.shared.setActivationPolicy(.prohibited)
NSApp.applicationIconImage = NSImage(contentsOf: URL(fileURLWithPath: CommandLine.arguments[3]))

func draw<V: View>(_ view: V, _ size: NSSize?, _ name: String) {
    for (mode, appearance) in [("light", NSAppearance.Name.aqua), ("dark", .darkAqua)] {
        // Controls look as they do in the front window.
        let host = NSHostingView(rootView: view.environment(\.controlActiveState, .key))
        let window = NSWindow(contentRect: .zero, styleMask: [.borderless], backing: .buffered, defer: false)
        window.appearance = NSAppearance(named: appearance)
        // A tab's view is a little taller than the window and sits centered in it.
        let box = NSBox()
        box.boxType = .custom
        box.borderWidth = 0
        box.contentViewMargins = .zero
        box.fillColor = .windowBackgroundColor
        box.addSubview(host)
        window.contentView = box
        func fit() {
            let full = host.fittingSize, seen = size ?? full
            window.setContentSize(seen)
            host.frame = NSRect(x: 0, y: (seen.height - full.height) / 2, width: full.width, height: full.height)
            RunLoop.main.run(until: Date().addingTimeInterval(0.2))
        }
        fit()
        fit()
        let b = box.bounds
        let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(b.width * 2), pixelsHigh: Int(b.height * 2), bitsPerSample: 8,
                                   samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        rep.size = b.size
        box.cacheDisplay(in: b, to: rep)
        try! rep.representation(using: .png, properties: [:])!.write(to: out.appendingPathComponent("\(name)-\(mode).png"))
        print("\(name)-\(mode).png \(Int(b.width))x\(Int(b.height))")
    }
}

let answers: [(String, SpaceBarCheck.Answer)] = [("ours", .ours), ("another", .another), ("unknown", .unknown)]
let settings = SettingsModel()
for (name, answer) in answers {
    let bar = SpaceBarModel(check: SpaceBarCheck(answer: answer, checkedAt: Date()))
    draw(GeneralSettingsView(model: settings, spaceBar: bar), SettingsTab.general.contentSize, "general-\(name)")
    let welcome = OnboardingModel()
    welcome.spaceBar = bar
    welcome.maxContentHeight = 900
    draw(OnboardingView(model: welcome), nil, "welcome-\(name)")
}
// The tallest case: two lines of small text and the Light and Dark choice.
settings.appearance = "light"
draw(GeneralSettingsView(model: settings, spaceBar: SpaceBarModel(check: SpaceBarCheck(answer: .another))),
     SettingsTab.general.contentSize, "general-tallest")
settings.restoreDefaults(keys: ["appearance"])
SWIFT
# -D DEBUG: the test build's own settings group, never the installed app's.
swiftc -Onone -D DEBUG -o "${WORK}/shots" "${WORK}/main.swift" "${APP}/SettingsWindow.swift" "${APP}/Onboarding.swift" \
    "${SETTINGS_SWIFT:-${ROOT}/integrations/safari/shared/SpacedownSettings.swift}"
"${WORK}/shots" "$OUT" "${ROOT}/assets/fonts/ia" "${APP}/Assets.xcassets/AppIcon.appiconset/icon_256.png"
