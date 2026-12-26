#!/usr/bin/env bash
# space-bar-test.sh: the decision behind "Spacedown opens your documents" (SpaceBarCheck in
# SettingsWindow.swift): every state, every change between states, and the times. Then the real
# model and its hidden sample: when a check starts, when it ends, and what is left behind. The
# test posts the notification of the extension itself. Compiles the app's own two files with a
# small main; shows no window. Needs swiftc.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP="${ROOT}/integrations/safari/SpacedownDrop/SpacedownDrop"
if ! command -v swiftc >/dev/null 2>&1; then echo "skip: swiftc not found (install Xcode)"; exit 0; fi
WORK="$(mktemp -d "${TMPDIR:-/tmp}/space-bar-test.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
cat > "${WORK}/main.swift" <<'SWIFT'
import Cocoa

var passed = 0, failures = 0
func check(_ ok: Bool, _ what: String) {
    if ok { passed += 1; print("  ok: \(what)") } else { failures += 1; print("FAIL: \(what)") }
}
let t0 = Date(timeIntervalSince1970: 1_000_000)
func at(_ s: TimeInterval) -> Date { t0.addingTimeInterval(s) }
/// A check that started at 0, with an answer from before when given.
func started(_ before: SpaceBarCheck.Answer? = nil) -> SpaceBarCheck {
    var c = SpaceBarCheck(answer: before, checkedAt: before == nil ? nil : at(-600))
    _ = c.start(at: t0)
    return c
}
let all: [SpaceBarCheck.Answer] = [.ours, .another, .unknown]

var c = SpaceBarCheck()
check(c.answer == nil && c.phase == .idle && c.checkedAt == nil, "before the first check there is no answer")
c.drawn(at: t0)
check(c.answer == nil, "a preview drawn while no check runs says nothing")
c.pass(to: at(100))
check(c == SpaceBarCheck(), "time alone changes nothing while no check runs")

c = started(); c.drawn(at: at(0.3))
check(c.answer == .ours && c.phase == .idle && c.checkedAt == at(0.3), "an answer after 0.3 s: Spacedown opens your documents")
c = started(); c.pass(to: at(2.9))
check(c.answer == nil && c.phase == .waiting(since: t0), "no answer after 2.9 s: still waiting")
c.drawn(at: at(2.95))
check(c.answer == .ours, "an answer after 2.95 s still counts")
c = started(); c.pass(to: at(3))
check(c.answer == .another && c.phase == .late(since: t0), "no answer within 3 s: another preview opens them")
c = started(); c.failed(at: at(0.1))
check(c.answer == .unknown && c.phase == .idle, "the check could not run: cannot tell yet")

for before in all {
    c = started(before); c.pass(to: at(2))
    check(c.answer == before && c.checkedAt == at(-600), "the last answer stays while a check runs: \(before)")
    c.drawn(at: at(2.1))
    check(c.answer == .ours, "\(before) becomes ours")
    c = started(before); c.pass(to: at(3))
    check(c.answer == .another, "\(before) becomes another")
    c = started(before); c.failed(at: at(0))
    check(c.answer == .unknown, "\(before) becomes unknown")
    c = started(before); c.close()
    check(c.answer == before && c.phase == .idle && c.checkedAt == at(-600), "window closed during the check: \(before) stays")
}

c = started(); c.pass(to: at(3)); c.drawn(at: at(4.2))
check(c.answer == .ours && c.phase == .idle && c.checkedAt == at(4.2), "the answer comes late: another becomes ours")
c = started(); c.pass(to: at(3)); c.drawn(at: at(15))
check(c.answer == .another && c.phase == .idle, "an answer after 15 s is somebody else's preview")
c = started(); c.pass(to: at(3)); c.pass(to: at(14.9))
check(c.phase == .late(since: t0), "it listens until 15 s")
c.pass(to: at(15))
check(c.phase == .idle && c.answer == .another && c.checkedAt == at(3), "then it stops and the answer stays")
c = started(); c.pass(to: at(3)); c.close(); c.drawn(at: at(4))
check(c.answer == .another, "window closed while it listens: a late answer is dropped")

c = started(); c.close(); c.drawn(at: at(0.3)); c.pass(to: at(3))
check(c == SpaceBarCheck(), "window closed during the first check: no answer, not a wrong one")
check(c.start(at: at(5)) && c.phase == .waiting(since: at(5)), "opened again: a new check starts")
c.pass(to: at(6))
check(c.phase == .waiting(since: at(5)), "a timer of the closed check does not end the new one")

c = started()
check(!c.start(at: at(1)) && c.phase == .waiting(since: t0), "a second start while waiting changes nothing")
c.pass(to: at(3))
check(c.start(at: at(4)) && c.answer == .another, "a start while it listens is a new check, the answer stays")
c = started()
check(c.start(at: at(-50)), "the clock went back: the check starts again and cannot hang")
c = started(.ours); c.pass(to: at(4000))
check(c.answer == .unknown && c.phase == .idle, "the Mac slept during the check: cannot tell yet")
c = started(); c.pass(to: at(-50))
check(c.answer == .unknown && c.phase == .idle, "the clock went back during the check: cannot tell yet")
c = started(); c.pass(to: at(3)); c.pass(to: at(-50))
check(c.answer == .another && c.phase == .idle, "the clock went back while it listens: it stops and the answer stays")

c = started()
check(!c.showsProgress(at: at(0.9)) && c.showsProgress(at: at(1)), "a first check shows progress from 1 s on")
check(!started(.ours).showsProgress(at: at(2)), "a later check never shows progress")
check(!SpaceBarCheck().showsProgress(at: t0), "no progress while no check runs")

c = SpaceBarCheck(answer: .ours, checkedAt: t0)
let lines: [(TimeInterval, String)] = [
    (-5, "just now"), (0, "just now"), (59, "just now"), (60, "1 minute ago"), (3599, "59 minutes ago"),
    (3600, "1 hour ago"), (7200, "2 hours ago"),
]
for (s, text) in lines { check(c.checkedLine(at: at(s)) == "Checked \(text).", "after \(Int(s)) s: Checked \(text).") }

// ---- The model and its hidden sample ----
NSApplication.shared.setActivationPolicy(.prohibited)
/// Says it is on the screen, and never is.
final class PretendWindow: NSWindow {
    var shown = true
    override var isVisible: Bool { shown }
}
func pretend() -> PretendWindow {
    let w = PretendWindow(contentRect: NSRect(x: 0, y: 0, width: 10, height: 10), styleMask: [.titled], backing: .buffered, defer: true)
    w.isReleasedWhenClosed = false
    return w
}
let folder = URL(fileURLWithPath: CommandLine.arguments[1])
func samples() -> [String] {
    ((try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []).filter { $0.hasPrefix("spacedown-check-") }
}
func tell(_ name: Notification.Name, _ object: Any? = NSApp) { NotificationCenter.default.post(name: name, object: object) }
let front = NSApplication.didBecomeActiveNotification, closes = NSWindow.willCloseNotification
func waiting(_ m: SpaceBarModel) -> Bool { if case .waiting = m.check.phase { return true } else { return false } }
func extensionDraws(until done: () -> Bool) {
    CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(),
        CFNotificationName(SpacedownSettings.previewDrawnNotification as CFString), nil, nil, true)
    let end = Date().addingTimeInterval(2.5)
    while !done(), Date() < end { RunLoop.main.run(until: Date().addingTimeInterval(0.02)) }
}

check(SpaceBarCheck.samplePrefix == "spacedown-check-", "the name the extension knows the sample by")
let model = SpaceBarModel(folder: folder), settings = pretend(), welcome = pretend()
model.watch(settings)
model.watch(welcome)
welcome.shown = false
check(!waiting(model) && samples().isEmpty, "a window alone starts no check")
tell(front)
check(waiting(model) && samples().count == 1, "the app comes to the front: a check runs with one sample")
extensionDraws { model.check.answer != nil }
check(model.check.answer == .ours && model.check.phase == .idle, "the extension draws it: Spacedown opens your documents")
check(samples().isEmpty, "an answer takes the sample file away")
check(!NSApp.windows.contains { !($0 is PretendWindow) && $0.isVisible }, "the window of the sample is never shown")
tell(front)
check(waiting(model) && model.check.answer == .ours, "to the front again: a new check, the answer stays")
tell(closes, settings)
check(model.check.phase == .idle && samples().isEmpty && model.check.answer == .ours, "the window closes: the check ends, no file stays")

welcome.shown = true
tell(front)
tell(closes, welcome)
check(waiting(model), "one of two windows closes: the check goes on")
welcome.shown = false
tell(closes, settings)
check(model.check.phase == .idle && samples().isEmpty, "the last one closes: it ends")

settings.shown = false
tell(front)
check(!waiting(model), "to the front with the window in the Dock: no check")
settings.shown = true
tell(NSWindow.didDeminiaturizeNotification, settings)
check(waiting(model), "the window comes back from the Dock: a check runs")
tell(closes, settings)

for (name, age) in [("old", 3600.0), ("new", 0)] {
    let file = folder.appendingPathComponent("spacedown-check-\(name).md")
    try! Data().write(to: file)
    try! FileManager.default.setAttributes([.modificationDate: Date().addingTimeInterval(-age)], ofItemAtPath: file.path)
}
tell(front)
check(!samples().contains("spacedown-check-old.md"), "a sample left by an app that quit goes away with the next check")
check(samples().contains("spacedown-check-new.md"), "a sample that may still be in use stays")
tell(closes, settings)

var ahead = SpaceBarCheck()
_ = ahead.start(at: Date().addingTimeInterval(3600))
let turned = SpaceBarModel(check: ahead, folder: folder)
turned.watch(settings)
tell(.NSSystemClockDidChange, nil)
check(turned.check.answer == .unknown && turned.check.phase == .idle, "the clock is set back: the running check ends at once")

print(failures == 0 ? "space-bar-test: all \(passed) passed" : "space-bar-test: \(passed) passed, \(failures) FAILED")
exit(failures == 0 ? 0 : 1)
SWIFT
# -D DEBUG: the test build's own settings group, never the installed app's.
swiftc -Onone -D DEBUG -o "${WORK}/check" "${WORK}/main.swift" "${APP}/SettingsWindow.swift" "${APP}/Onboarding.swift" \
    "${ROOT}/integrations/safari/shared/SpacedownSettings.swift" >"${WORK}/build.log" 2>&1 || {
    grep -E 'error' "${WORK}/build.log" || cat "${WORK}/build.log"
    echo "FAIL: the test does not compile"
    exit 1
}
mkdir "${WORK}/samples"
"${WORK}/check" "${WORK}/samples"
