#!/usr/bin/env bash
# shots.sh <out dir> [<extension Resources dir>]: draw the Reading tab off screen, light and
# dark, with all seven rows on and with all seven off. No window is shown. Needs swiftc.
# The second argument is the Resources folder of a built SpacedownQL.appex (it carries the
# fonts); without it the readable sources of the repo are used.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
APP="${ROOT}/integrations/safari/SpacedownDrop/SpacedownDrop"
OUT="${1:?usage: shots.sh <out dir> [<extension Resources dir>]}"
CORE="${2:-${ROOT}/integrations/safari/quick-look/Resources}"
WORK="$(mktemp -d)"
mkdir -p "$OUT"
cat > "${WORK}/main.swift" <<'SWIFT'
import Cocoa
import SwiftUI
import WebKit

let out = URL(fileURLWithPath: CommandLine.arguments[1])
let sample = ReadingSample(resources: URL(fileURLWithPath: CommandLine.arguments[2]))
NSApplication.shared.setActivationPolicy(.prohibited)

func wait(_ s: TimeInterval) { RunLoop.main.run(until: Date().addingTimeInterval(s)) }
func find(_ v: NSView) -> WKWebView? { (v as? WKWebView) ?? v.subviews.lazy.compactMap(find).first }

func draw(_ model: SettingsModel, _ name: String) {
    for (mode, appearance) in [("light", NSAppearance.Name.aqua), ("dark", .darkAqua)] {
        let host = NSHostingView(rootView: ReadingSettingsView(model: model, sample: sample).environment(\.controlActiveState, .key))
        let window = NSWindow(contentRect: .zero, styleMask: [.borderless], backing: .buffered, defer: false)
        window.appearance = NSAppearance(named: appearance)
        let box = NSBox()
        box.boxType = .custom
        box.borderWidth = 0
        box.contentViewMargins = .zero
        box.fillColor = .windowBackgroundColor
        box.addSubview(host)
        window.contentView = box
        // A tab's view is a little taller than the window and sits centered in it.
        let seen = SettingsTab.reading.contentSize, full = host.fittingSize
        window.setContentSize(seen)
        host.frame = NSRect(x: 0, y: (seen.height - full.height) / 2, width: full.width, height: full.height)
        wait(1.5)
        let b = box.bounds
        let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: Int(b.width * 2), pixelsHigh: Int(b.height * 2), bitsPerSample: 8,
                                   samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        rep.size = b.size
        box.cacheDisplay(in: b, to: rep)
        // A web view draws in its own process: ask it for its picture and put that in place.
        if let web = find(host) {
            var picture: NSImage?, done = false
            web.takeSnapshot(with: nil) { image, _ in picture = image; done = true }
            for _ in 0..<50 where !done { wait(0.1) }
            NSGraphicsContext.saveGraphicsState()
            NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
            let place = box.convert(web.bounds, from: web)
            NSBezierPath(roundedRect: place.insetBy(dx: 0.5, dy: 0.5), xRadius: 6, yRadius: 6).addClip()
            picture?.draw(in: place)
            NSGraphicsContext.restoreGraphicsState()
        }
        try! rep.representation(using: .png, properties: [:])!.write(to: out.appendingPathComponent("\(name)-\(mode).png"))
        print("\(name)-\(mode).png \(Int(b.width))x\(Int(b.height)), content \(Int(full.height))")
    }
}

let found = SpacedownSettings.stored()
for name in SpacedownSettings.defaults.keys { SpacedownSettings.store.removeObject(forKey: name) }
let model = SettingsModel()
draw(model, "reading-on")
for name in SpacedownSettings.readingKeys { model.setReading(name, false) }
draw(model, "reading-off")
for name in SpacedownSettings.readingKeys { SpacedownSettings.store.removeObject(forKey: name) }
for (name, value) in found { SpacedownSettings.store.set(value, forKey: name) }
SWIFT
# -D DEBUG: the test build's own settings group, never the installed app's.
swiftc -Onone -D DEBUG -o "${WORK}/shots" "${WORK}/main.swift" "${APP}/SettingsWindow.swift" "${APP}/Onboarding.swift" \
    "${ROOT}/integrations/safari/shared/SpacedownSettings.swift"
"${WORK}/shots" "$OUT" "$CORE"
