#!/usr/bin/env bash
# reading-tab-test.sh: the Reading tab of Settings: its rows, what they store, Restore
# defaults, and the small sample page the render core draws. Compiles the app's own two
# files with a small main; opens no window. It uses the settings group of the test build
# (.dev) and puts back what it found there. Needs swiftc.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP="${ROOT}/integrations/safari/SpacedownDrop/SpacedownDrop"
if ! command -v swiftc >/dev/null 2>&1; then echo "skip: swiftc not found (install Xcode)"; exit 0; fi
WORK="$(mktemp -d "${TMPDIR:-/tmp}/reading-tab-test.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
cat > "${WORK}/main.swift" <<'SWIFT'
import Cocoa
import SwiftUI
import WebKit

var passed = 0, failures = 0
func check(_ ok: Bool, _ what: String) {
    if ok { passed += 1; print("  ok: \(what)") } else { failures += 1; print("FAIL: \(what)") }
}
let store = SpacedownSettings.store
let found = SpacedownSettings.stored()
for k in SpacedownSettings.defaults.keys { store.removeObject(forKey: k) }

let options = ReadingOption.groups.flatMap { $0.options }
let names = options.map { $0.id }
check(SettingsTab.shown == [.general, .reading, .xray], "Reading stands between General and X-ray")
check(ReadingOption.groups.map { $0.label } == ["Page", "Tables and code", "Opening"], "three groups: Page, Tables and code, Opening")
check(names == SpacedownSettings.readingKeys, "seven rows, one for each contract key, in its order")
let without = ReadingOption.shown(withTool: false).flatMap { $0.options }.map { $0.id }
check(ReadingOption.shown(withTool: true).flatMap { $0.options }.count == 7 && without == names.filter { $0 != "resumeReading" },
      "without the command line tool there is no page in the browser, and no row about it")
let bundle = FileManager.default.temporaryDirectory.appendingPathComponent("reading-tab-\(getpid())")
try! FileManager.default.createDirectory(at: bundle.appendingPathComponent("cli/bin"), withIntermediateDirectories: true)
check(!CommandLineTool.isBundled(in: bundle) && !CommandLineTool.isBundled(in: nil), "an app without the tool: the App Store version")
FileManager.default.createFile(atPath: bundle.appendingPathComponent("cli/bin/spacedown").path, contents: nil)
check(CommandLineTool.isBundled(in: bundle), "an app with the tool: the direct version")
try? FileManager.default.removeItem(at: bundle)

let model = SettingsModel()
check(names.allSatisfy { model.reading[$0] == true }, "all seven are on at first")
check(SpacedownSettings.stored().isEmpty, "looking at them stores nothing")
for name in names {
    model.setReading(name, false)
    check(SpacedownSettings.stored()[name] as? Bool == false && model.reading[name] == false, "\(name) off is stored as false")
}
check(SettingsModel().reading.values.allSatisfy { !$0 }, "a new window reads all seven back")
model.theme = "paper"
model.xrayEnabled = true
model.restoreDefaults(keys: SpacedownSettings.readingKeys)
check(Set(SpacedownSettings.stored().keys) == ["theme", "xrayEnabled"], "Restore defaults removes the seven keys and nothing else")
check(names.allSatisfy { model.reading[$0] == true }, "and all seven are on again")
model.setReading("topLine", false)
model.restoreDefaults(keys: SettingsModel.generalKeys + SettingsModel.xrayKeys)
check(SpacedownSettings.stored()["topLine"] as? Bool == false, "Restore defaults on the other tabs leaves Reading alone")

let sample = ReadingSample(resources: URL(fileURLWithPath: CommandLine.arguments[1]))
let off = Dictionary(uniqueKeysWithValues: names.map { ($0, false) })
let page = sample.html(settings: [:]) ?? "", plain = sample.html(settings: off) ?? ""
check(page.contains("Arrel coast") && page.contains("<table") && page.contains("exiftool"), "the render core draws the sample")
check(!plain.isEmpty && !plain.contains("sd-h-"), "all seven off: a page as in 1.2")
check(page.contains("default-src 'none'"), "the content policy of the sample allows no script and no address")
check((sample.html(settings: ["theme": "paper"]) ?? "").contains("data-sd-theme=\"paper\""), "the sample has the look of the person's theme")
check(ReadingSample(resources: URL(fileURLWithPath: "/nowhere")).html(settings: [:]) == nil, "no core: no page, no crash")

// The sample as it stands in the tab, measured in a web view that is never on the screen.
NSApplication.shared.setActivationPolicy(.prohibited)
let zoom = 0.58, seen = NSSize(width: 492, height: 260)
let web = WKWebView(frame: NSRect(origin: .zero, size: seen))
web.pageZoom = zoom
func measure(_ html: String, _ script: String) -> Double {
    var value = -1.0, done = false
    web.loadHTMLString(html, baseURL: nil)
    let end = Date().addingTimeInterval(15)
    while web.isLoading, Date() < end { RunLoop.main.run(until: Date().addingTimeInterval(0.02)) }
    web.evaluateJavaScript(script) { result, _ in value = (result as? NSNumber)?.doubleValue ?? -1; done = true }
    while !done, Date() < end { RunLoop.main.run(until: Date().addingTimeInterval(0.02)) }
    return value
}
for theme in ThemeOption.all {
    var settings: [String: Any] = off
    settings["theme"] = theme.id
    // With each cell on one line: more than the text column, and no more than the window less 29 points on each side.
    let html = sample.html(settings: settings) ?? "", text = measure(html, "document.querySelector('p').clientWidth")
    let table = measure(html, """
    var t = document.querySelector('table');
    t.style.cssText = 'display: table; width: max-content; max-width: none';
    t.querySelectorAll('th, td').forEach(function (c) { c.style.cssText = 'min-width: 0 !important; white-space: nowrap'; });
    t.getBoundingClientRect().width
    """)
    check(text > 0 && table > text && table <= Double(seen.width) / zoom - 58,
          "\(theme.name): the table needs more than the text column and fits the window (\(Int(table)), text \(Int(text)))")
    let edge = Double(seen.height) / zoom
    let tops = [settings, ["theme": theme.id], ["theme": theme.id, "topLine": false]].map {
        measure(sample.html(settings: $0) ?? "", "document.querySelector('h2').getBoundingClientRect().top")
    }
    check(tops.allSatisfy { $0 >= edge }, "\(theme.name): no heading is cut at the lower edge (\(tops.map { Int($0) }), edge \(Int(edge)))")
}

// No script runs in the sample, also without its content policy.
func find(_ v: NSView) -> WKWebView? { (v as? WKWebView) ?? v.subviews.lazy.compactMap(find).first }
let host = NSHostingView(rootView: SamplePageView(html: "<p>still</p><script>document.querySelector('p').textContent = 'ran'</script>"))
host.frame = NSRect(origin: .zero, size: seen)
host.layoutSubtreeIfNeeded()
var said = ""
if let page = find(host) {
    let end = Date().addingTimeInterval(15)
    while said.isEmpty, Date() < end {
        RunLoop.main.run(until: Date().addingTimeInterval(0.05))
        if !page.isLoading { page.evaluateJavaScript("document.querySelector('p')?.textContent ?? ''") { r, _ in said = r as? String ?? "" } }
    }
}
check(said == "still", "no script runs in the sample (\(said))")

// The window on a small screen: no taller than the screen, and all of a tab can be reached.
let window = SettingsWindowController()
for (height, name) in [(500.0, "small"), (2000.0, "large")] {
    let screen = NSRect(x: 0, y: 40, width: 1000, height: height)
    window.fit(in: screen)
    for (index, tab) in SettingsTab.shown.enumerated() {
        window.tabs.selectedTabViewItemIndex = index
        RunLoop.main.run(until: Date().addingTimeInterval(0.4))
        let frame = window.window!.frame, content = window.window!.contentLayoutRect.height
        check(frame.height <= height && frame.minY >= screen.minY, "\(tab.title) stands on a \(name) screen (\(Int(frame.height)) of \(Int(height)))")
        let inside = window.tabs.tabViewItems[index].viewController!.view
        func scroller(_ v: NSView) -> NSScrollView? { (v as? NSScrollView) ?? v.subviews.lazy.compactMap(scroller).first }
        let all = scroller(inside)?.documentView?.frame.height ?? 0
        check(all == tab.contentSize.height && (content < all) == (frame.height == height), "\(tab.title), \(name): what does not fit scrolls (\(Int(content)) of \(Int(all)))")
    }
}
check(window.window?.isVisible == false, "the window was never shown")

// A plug-in that prints what it gets: the sample hands every row and the facts to the core.
let probe = ReadingSample(resources: URL(fileURLWithPath: CommandLine.arguments[2]))
let told = probe.html(settings: [:]) ?? ""
check(told.contains("changed 10 min ago"), "the sample was changed ten minutes ago")
check(told.contains("opened before without: We sleep"), "and opened before, without one passage")
for name in names {
    check(told.contains("\(name)=true") && (probe.html(settings: [name: false]) ?? "").contains("\(name)=false"), "\(name) reaches the sample")
}

for k in SpacedownSettings.defaults.keys {
    if let v = found[k] { store.set(v, forKey: k) } else { store.removeObject(forKey: k) }
}
print(failures == 0 ? "reading-tab-test: all \(passed) passed" : "reading-tab-test: \(passed) passed, \(failures) FAILED")
exit(failures == 0 ? 0 : 1)
SWIFT
# The Resources folder as the app carries it: the build adds the page style and the fonts.
CORE="${WORK}/core"
mkdir "$CORE" "${WORK}/probe"
cp "${ROOT}/integrations/safari/quick-look/Resources/"* "$CORE/"
cp "${ROOT}/assets/vscode-preview-head.html" "$CORE/md-style.html"
bash "${ROOT}/scripts/build-ql-skin" "${CORE}/ql-reading.css" >/dev/null
cp "$CORE"/* "${WORK}/probe/"
printf '\nprobe.js\n' >> "${WORK}/probe/load-order.txt"
cat > "${WORK}/probe/probe.js" <<'JS'
SD.register({
  id: "probe", order: 1,
  transform: function (html, cfg, page) { page.probe = /We sleep/.test(html); return html; },
  memory: function (cfg, page) { return { slept: page.probe }; },
  top: function (cfg, page) {
    var f = page.facts;
    return "<p>changed " + Math.round((f.now - f.modified) / 60000) + " min ago, " +
      (f.memory && !f.memory.slept && page.probe ? "opened before without: We sleep" : "") +
      SD.READING_KEYS.map(function (k) { return k + "=" + cfg[k]; }).join(" ") + "</p>";
  }
});
JS
swiftc -Onone -D DEBUG -o "${WORK}/check" "${WORK}/main.swift" "${APP}/SettingsWindow.swift" "${APP}/Onboarding.swift" \
    "${ROOT}/integrations/safari/shared/SpacedownSettings.swift" >"${WORK}/build.log" 2>&1 || {
    grep -E 'error' "${WORK}/build.log" || cat "${WORK}/build.log"
    echo "FAIL: the test does not compile"
    exit 1
}
"${WORK}/check" "$CORE" "${WORK}/probe"
