#!/usr/bin/env bash
# run-check.sh: run the real check (SpaceBarModel, a QLPreviewView in a window that is never
# shown) three times and print what it says and when. `notifyutil` plays the extension, so
# this shows the listening side only; the real answer needs the installed app (a VM).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd)"
APP="${ROOT}/integrations/safari/SpacedownDrop/SpacedownDrop"
WORK="$(mktemp -d)"
cat > "${WORK}/main.swift" <<'SWIFT'
import Cocoa
import Combine

NSApplication.shared.setActivationPolicy(.prohibited)
func post() {
    let p = Process()
    p.executableURL = URL(fileURLWithPath: "/usr/bin/notifyutil")
    p.arguments = ["-p", SpacedownSettings.previewDrawnNotification]
    try! p.run()
}
func files() -> Int {
    (try? FileManager.default.contentsOfDirectory(atPath: FileManager.default.temporaryDirectory.path))!.filter { $0.hasPrefix("spacedown-check-") }.count
}
func run(_ name: String, seconds: Double, _ steps: [(Double, (SpaceBarModel) -> Void)]) {
    let model = SpaceBarModel(), begin = Date()
    print(name)
    var last: SpaceBarCheck.Answer?
    let watch = model.$check.sink { c in
        if c.answer != last { last = c.answer; print(String(format: "  %.1f s: %@", Date().timeIntervalSince(begin), String(describing: c.answer!))) }
    }
    model.run()
    for (s, step) in steps { DispatchQueue.main.asyncAfter(deadline: .now() + s) { step(model) } }
    RunLoop.main.run(until: Date().addingTimeInterval(seconds))
    print("  end: \(model.check.answer.map { "\($0)" } ?? "no answer"), sample files left: \(files()), windows on screen: \(NSApp.windows.filter { $0.isVisible }.count)")
    withExtendedLifetime(watch) {}
}
run("signal after 0.5 s", seconds: 1.5, [(0.5, { _ in post() })])
run("no signal", seconds: 15.5, [])
run("signal after 5 s", seconds: 6, [(5, { _ in post() })])
SWIFT
swiftc -Onone -D DEBUG -o "${WORK}/run" "${WORK}/main.swift" "${APP}/SettingsWindow.swift" "${APP}/Onboarding.swift" \
    "${SETTINGS_SWIFT:-${ROOT}/integrations/safari/shared/SpacedownSettings.swift}"
"${WORK}/run"
