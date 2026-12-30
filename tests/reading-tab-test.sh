#!/usr/bin/env bash
# reading-tab-test.sh: the window of the app: its four tabs, their size and place. The Reading tab: its rows, what they store, Restore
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
check(SettingsTab.shown.map { $0.title } == ["General", "Reading", "X-ray", "About"], "one window with four tabs: General, Reading, X-ray, About")
check(ReadingOption.groups.map { $0.label } == ["Page", "Tables and code", "Opening"], "three groups: Page, Tables and code, Opening")
check(names == SpacedownSettings.readingKeys, "nine rows, one for each contract key, in its order")
let without = ReadingOption.shown(withTool: false).flatMap { $0.options }.map { $0.id }
check(ReadingOption.shown(withTool: true).flatMap { $0.options }.count == 9 && without == names.filter { $0 != "resumeReading" },
      "without the command line tool there is no page in the browser, and no row about it")
let bundle = FileManager.default.temporaryDirectory.appendingPathComponent("reading-tab-\(getpid())")
try! FileManager.default.createDirectory(at: bundle.appendingPathComponent("cli/bin"), withIntermediateDirectories: true)
check(!CommandLineTool.isBundled(in: bundle) && !CommandLineTool.isBundled(in: nil), "an app without the tool: the App Store version")
FileManager.default.createFile(atPath: bundle.appendingPathComponent("cli/bin/spacedown").path, contents: nil)
check(CommandLineTool.isBundled(in: bundle), "an app with the tool: the direct version")
try? FileManager.default.removeItem(at: bundle)

let model = SettingsModel()
check(names.allSatisfy { model.reading[$0] == true }, "all nine are on at first")
check(SpacedownSettings.stored().isEmpty, "looking at them stores nothing")
for name in names {
    model.setReading(name, false)
    check(SpacedownSettings.stored()[name] as? Bool == false && model.reading[name] == false, "\(name) off is stored as false")
}
check(SettingsModel().reading.values.allSatisfy { !$0 }, "a new window reads all nine back")
model.theme = "paper"
model.xrayEnabled = true
model.restoreDefaults(keys: SpacedownSettings.readingKeys)
check(Set(SpacedownSettings.stored().keys) == ["theme", "xrayEnabled"], "Restore defaults removes the nine keys and nothing else")
check(names.allSatisfy { model.reading[$0] == true }, "and all nine are on again")
model.setReading("topLine", false)
model.restoreDefaults(keys: SettingsModel.generalKeys + SettingsModel.xrayKeys)
check(SpacedownSettings.stored()["topLine"] as? Bool == false, "Restore defaults on the other tabs leaves Reading alone")

let sample = ReadingSample(resources: URL(fileURLWithPath: CommandLine.arguments[1]))
let off = Dictionary(uniqueKeysWithValues: names.map { ($0, false) })
let page = sample.html(settings: [:]) ?? "", plain = sample.html(settings: off) ?? ""
check(page.contains("Arrel coast") && page.contains("<table") && page.contains("exiftool"), "the render core draws the sample")
check(!plain.isEmpty && !plain.contains("sd-h-"), "all nine off: a page as in 1.2")
check(page.contains("default-src 'none'"), "the content policy of the sample allows no script and no address")
check((sample.html(settings: ["theme": "paper"]) ?? "").contains("data-sd-theme=\"paper\""), "the sample has the look of the person's theme")
check(ReadingSample(resources: URL(fileURLWithPath: "/nowhere")).html(settings: [:]) == nil, "no core: no page, no crash")

// The sample as it stands in the tab, measured in a web view that is never on the screen.
NSApplication.shared.setActivationPolicy(.prohibited)
let zoom = 0.58, seen = NSSize(width: 492, height: 260)
let web = WKWebView(frame: NSRect(x: 0, y: 0, width: seen.width / zoom, height: seen.height / zoom))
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
    // The row "Wide tables" changes the sample in every theme, and never cuts the table.
    let wide = sample.html(settings: ["theme": theme.id]) ?? "", narrow = sample.html(settings: ["theme": theme.id, "wideTables": false]) ?? ""
    let sizes = [wide, narrow].flatMap { html in ["width", "height"].map { measure(html, "document.querySelector('table').getBoundingClientRect().\($0)") } }
    let past = measure(wide, "(t => Math.max(t.scrollWidth - t.clientWidth, t.getBoundingClientRect().right - innerWidth))(document.querySelector('table'))")
    check(sizes[0] > sizes[2] && sizes[1] < sizes[3] && past <= 0,
          "\(theme.name): the table takes the window, all of it to be seen (\(sizes.map { Int($0) }), past the edge \(Int(past)))")
    let edge = Double(seen.height) / zoom
    let tops = [settings, ["theme": theme.id], ["theme": theme.id, "topLine": false]].map {
        measure(sample.html(settings: $0) ?? "", "document.querySelector('h2').getBoundingClientRect().top")
    }
    check(tops.allSatisfy { $0 >= edge }, "\(theme.name): no heading is cut at the lower edge (\(tops.map { Int($0) }), edge \(Int(edge)))")
}

// The looks in General: a small page each, drawn by the render core.
let offered = { (stored: String) in ThemeOption.shown(with: stored).map { $0.name } }
let looks = ["Quattro", "Magazine", "E-ink Paper", "E-ink"]
check(["ia", "magazine", "eink-paper", "eink"].allSatisfy { offered($0) == looks }, "four looks for everybody: Quattro, Magazine, E-ink Paper and E-ink")
check(ThemeOption.all.dropFirst(4).map { $0.id } == ["tm", "paper", "read", "mono"] && ThemeOption.all.dropFirst(4).allSatisfy { offered($0.id) == looks + [$0.name] }, "an older theme is the fifth, for somebody who uses it")
for id in ["eink-paper", "eink"] {
    store.set(id, forKey: "theme")
    check(SettingsModel().theme == id, "\(id) is read back from the store")
}
let steps = { (count: Int, direction: MoveCommandDirection) in (0..<count).map { ThemeOption.next(from: $0, direction, count: count) } }
check(steps(4, .right) == [1, 1, 3, 3] && steps(4, .left) == [0, 0, 2, 2] && steps(4, .down) == [2, 3, 2, 3] && steps(4, .up) == [0, 1, 0, 1],
      "the arrow keys go through the two rows, and stop at the edges")
check(steps(5, .down) == [2, 3, 4, 4, 4] && steps(5, .up) == [0, 1, 0, 1, 2] && steps(5, .right) == [1, 1, 3, 3, 4] && steps(5, .left) == [0, 0, 2, 2, 4],
      "an older theme is reached from both pages above it")
store.set("magazine", forKey: "theme")
check(SettingsModel().theme == "magazine", "Magazine is read back from the store")
store.set("paper", forKey: "theme")
let chooser = SettingsModel()
let older = { ThemeOption.shown(with: chooser.themeAtOpen).dropFirst(4).map { $0.id } }
check(chooser.theme == "paper" && older() == ["paper"], "a stored older theme is kept and offered")
chooser.theme = "magazine"
chooser.reload()
check(store.string(forKey: "theme") == "magazine" && older() == ["paper"], "a choice is stored at once, and the older theme stays while the window is open")
chooser.theme = "paper"
chooser.restoreDefaults(keys: SettingsModel.generalKeys)
check(chooser.theme == "ia" && older() == ["paper"], "also after Restore defaults")
chooser.reload(opening: true)
check(chooser.theme == "ia" && older().isEmpty, "the next time the window opens there are four")
store.set("mono", forKey: "theme")
chooser.reload()
check(older() == ["mono"], "the theme in use always has a page, also when it was set elsewhere")
store.removeObject(forKey: "theme")
do {
    web.frame.size = ThemePage.full
    for theme in ThemeOption.all {
        let html = sample.look(theme.id, appearance: "light") ?? "", name = theme.name
        let end = measure(html, "Math.max(...[...document.querySelectorAll('section *')].map(e => e.getBoundingClientRect().bottom)) / innerHeight")
        let start = measure(html, "document.querySelector('h1').getBoundingClientRect().top / innerHeight")
        let tools = measure(html, "[...document.body.children].filter(e => !e.matches('section') && e.getClientRects().length).length")
        let side = measure(html, "document.querySelector('section p').getBoundingClientRect().left - document.querySelector('h2').getBoundingClientRect().left")
        check(html.contains("data-sd-theme=\"\(theme.id)\"") && tools == 0 && start > 0.05 && end > 0.7 && end < 0.96,
              "\(name): the whole text and no tools on its small page (\(Int(start * 100)) to \(Int(end * 100)) percent)")
        check((side > 100) == (theme.id == "magazine"), "\(name): headings stand \(side > 100 ? "in the margin" : "over the text")")
    }
}

// The choice as it stands in General.
func every(_ v: NSView) -> [NSView] { [v] + v.subviews.flatMap(every) }
func general(_ model: SettingsModel, _ check: SpaceBarCheck) -> NSView {
    let view = NSHostingView(rootView: GeneralSettingsView(model: model, spaceBar: SpaceBarModel(check: check), sample: sample))
    let room = NSWindow(contentRect: NSRect(origin: .zero, size: view.fittingSize), styleMask: [.borderless], backing: .buffered, defer: false)
    room.isReleasedWhenClosed = false
    room.contentView = view
    view.layoutSubtreeIfNeeded()
    RunLoop.main.run(until: Date().addingTimeInterval(0.3))
    return view
}
for (stored, count) in [("ia", 4), ("eink-paper", 4), ("eink", 4), ("tm", 5), ("paper", 5), ("read", 5), ("mono", 5)] {
    store.set(stored, forKey: "theme")
    store.set("dark", forKey: "appearance")
    let model = SettingsModel()
    let view = general(model, SpaceBarCheck()), all = every(view)
    let widths = all.compactMap { ($0 as? WKWebView).map { Int($0.convert($0.bounds, to: view).width.rounded()) } }
    let places = all.compactMap { ($0 as? WKWebView).map { $0.convert($0.bounds, to: view) } }.prefix(4)
    check(widths == [225, 225, 225, 225] + (count == 5 ? [83] : []) && Set(places.map { Int($0.minX) }).count == 2 && Set(places.map { Int($0.minY) }).count == 2,
          "\(stored): four large pages, two by two\(count == 5 ? ", and a small one of the older theme" : "") (\(widths))")
    let high = general(model, SpaceBarCheck(answer: .ours, checkedAt: Date())).fittingSize, full = SettingsTab.general.contentSize(pages: model.themePages)
    check(high.width == full.width && abs(high.height - full.height) <= 4, "\(stored): General has its size (\(high), \(full))")
}
for k in ["theme", "appearance"] { store.removeObject(forKey: k) }
// Each tab is as high as what stands in it: nothing cut off, the same margin below as above.
// The letters of another macOS may differ by a point or two.
let room = Int(SettingsTab.general.contentSize().height), answers: [SpaceBarCheck.Answer?] = [nil, .ours, .another, .unknown]
let heights = answers.map { Int(general(SettingsModel(), SpaceBarCheck(answer: $0, checkedAt: Date())).fittingSize.height) }
check(CommandLineTool.isBundled && Set(heights).count == 1 && abs(heights[0] - room) <= 4, "General has its height with every answer about the space bar (\(heights), \(room))")
let others: [(SettingsTab, NSView)] = [(.reading, NSHostingView(rootView: ReadingSettingsView(model: SettingsModel(), sample: sample))),
    (.xray, NSHostingView(rootView: XraySettingsView(model: SettingsModel()))), (.about, NSHostingView(rootView: AboutView()))]
for (tab, view) in others {
    check(abs(view.fittingSize.height - tab.contentSize().height) <= 4, "\(tab.title) has its height (\(view.fittingSize.height), \(tab.contentSize().height))")
}
check(SettingsModel.parseFillers("very, of course,\nin order to , ,") == ["very", "of course", "in order to"], "filler words end at a comma or a new line")
check(!SafariExtension.isBundled(in: nil) && !SafariExtension.isBundled(in: FileManager.default.temporaryDirectory), "a build without the Safari extension has no row about it")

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
    var places = Set<String>()
    for (index, tab) in SettingsTab.shown.enumerated() {
        window.tabs.selectedTabViewItemIndex = index
        RunLoop.main.run(until: Date().addingTimeInterval(0.4))
        places.insert("\(Int(window.window!.frame.minX)) \(Int(window.window!.frame.maxY))")
        let frame = window.window!.frame, content = window.window!.contentLayoutRect.height
        check(frame.height <= height && frame.minY >= screen.minY, "\(tab.title) stands on a \(name) screen (\(Int(frame.height)) of \(Int(height)))")
        let inside = window.tabs.tabViewItems[index].viewController!.view
        func scroller(_ v: NSView) -> NSScrollView? { (v as? NSScrollView) ?? v.subviews.lazy.compactMap(scroller).first }
        let all = scroller(inside)?.documentView?.frame.height ?? 0
        check(all == tab.contentSize().height && (content < all) == (frame.height == height), "\(tab.title), \(name): what does not fit scrolls (\(Int(content)) of \(Int(all)))")
    }
    check(places.count == 1, "the window keeps its place when the tab changes, \(name) screen (\(places))")
}
// Not on the screen, as with a hidden app: the place the person gave it stays until the window closes.
let desk = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1280, height: 720), corner = NSPoint(x: 7, y: 9)
window.place(in: desk)
window.window!.setFrameOrigin(corner)
window.place(in: desk)
check(window.window!.frame.origin == corner, "a window that is not closed stays where it is (\(window.window!.frame.origin))")
NotificationCenter.default.post(name: NSWindow.willCloseNotification, object: window.window)
window.place(in: desk)
check(window.window!.frame.origin != corner, "after closing it opens in the middle again")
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
# Beside the test binary, so General has the row that only an app with the tool has.
mkdir -p "${WORK}/cli/bin"
touch "${WORK}/cli/bin/spacedown"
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
swiftc -Onone -D DEBUG -o "${WORK}/check" "${WORK}/main.swift" "${APP}/SettingsWindow.swift" "${APP}/PreviewHelp.swift" \
    "${ROOT}/integrations/safari/shared/SpacedownSettings.swift" >"${WORK}/build.log" 2>&1 || {
    grep -E 'error' "${WORK}/build.log" || cat "${WORK}/build.log"
    echo "FAIL: the test does not compile"
    exit 1
}
"${WORK}/check" "$CORE" "${WORK}/probe"
