#!/usr/bin/env bash
# space-bar-test.sh: the decision behind "Spacedown opens your documents" (SpaceBarCheck in
# SettingsWindow.swift): every state, every change between states, and the times. Compiles
# the app's own two files with a small main; opens no window and asks no preview. Needs swiftc.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP="${ROOT}/integrations/safari/SpacedownDrop/SpacedownDrop"
if ! command -v swiftc >/dev/null 2>&1; then echo "skip: swiftc not found (install Xcode)"; exit 0; fi
WORK="$(mktemp -d "${TMPDIR:-/tmp}/space-bar-test.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
cat > "${WORK}/main.swift" <<'SWIFT'
import Foundation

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

print(failures == 0 ? "space-bar-test: all \(passed) passed" : "space-bar-test: \(passed) passed, \(failures) FAILED")
exit(failures == 0 ? 0 : 1)
SWIFT
# -D DEBUG: the test build's own settings group, never the installed app's.
swiftc -Onone -D DEBUG -o "${WORK}/check" "${WORK}/main.swift" "${APP}/SettingsWindow.swift" "${APP}/Onboarding.swift" \
    "${SETTINGS_SWIFT:-${ROOT}/integrations/safari/shared/SpacedownSettings.swift}" >"${WORK}/build.log" 2>&1 || {
    grep -E 'error' "${WORK}/build.log" || cat "${WORK}/build.log"
    echo "FAIL: the test does not compile"
    exit 1
}
"${WORK}/check"
