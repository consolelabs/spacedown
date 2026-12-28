#!/usr/bin/env bash
# app-menu-test.sh: the menu bar of the app (Main.storyboard), item by item, and the rule that a
# window never shows without Dock icon and menu bar. The second part runs the app's own
# AppDelegate.swift and PlaceService.swift with a stand-in for the application and its windows, so
# nothing shows on the screen. Needs swiftc.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP="${ROOT}/integrations/safari/SpacedownDrop/SpacedownDrop"
if ! command -v swiftc >/dev/null 2>&1; then echo "skip: swiftc not found (install Xcode)"; exit 0; fi
WORK="$(mktemp -d "${TMPDIR:-/tmp}/app-menu-test.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
fail=0
hidden="$(grep -nE 'LSUIElement|LSBackgroundOnly' "$APP/Info.plist" "$APP/../SpacedownDrop.xcodeproj/project.pbxproj")"
[[ -z "$hidden" ]] || { echo "FAIL: the app asks for no Dock icon: $hidden"; fail=1; }
others="$(grep -ln 'setActivationPolicy' "$APP"/*.swift | grep -v '/PlaceService.swift$')"
[[ -z "$others" ]] || { echo "FAIL: only PlaceService.swift may change the activation policy, not $others"; fail=1; }
# One window: nothing is left of the web window, the Welcome window and the standard About panel.
old="$(cd "$APP" && ls ViewController.swift Onboarding.swift Resources/Base.lproj Resources/Script.js Resources/Style.css 2>/dev/null
    grep -nE 'ViewController\.swift|Onboarding|Main\.html|Style\.css|Script\.js' *.swift Base.lproj/Main.storyboard ../SpacedownDrop.xcodeproj/project.pbxproj
    grep -nE 'orderFrontStandardAboutPanel|<window|<viewController|initialViewController' *.swift Base.lproj/Main.storyboard)"
[[ -z "$old" ]] || { echo "FAIL: something is left of an old window: $old"; fail=1; }
windows="$(grep -hoE '(NSWindow|SampleWindow|NSPanel)\(content[A-Za-z]*' "$APP"/*.swift | sort | tr '\n' ' ')"
[[ "$windows" == "NSWindow(contentRect SampleWindow(contentViewController " ]] || { echo "FAIL: the app makes its one window and the one of the hidden sample, not: $windows"; fail=1; }

sed 's/^@main$//' "$APP/AppDelegate.swift" > "$WORK/AppDelegate.swift"
cat > "$WORK/main.swift" <<'SWIFT'
import Cocoa

var failures = 0
setvbuf(stdout, nil, _IOLBF, 0)
func check(_ ok: Bool, _ what: String, _ got: Any = "") {
    print(ok ? "  ok: \(what)" : "FAIL: \(what) \(got)")
    if !ok { failures += 1 }
}

// ---- The menu bar ----
let board = try XMLDocument(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
func nodes(_ path: String, in node: XMLNode = board) -> [XMLElement] { ((try? node.nodes(forXPath: path)) ?? []).compactMap { $0 as? XMLElement } }
func text(_ e: XMLElement, _ name: String) -> String { e.attribute(forName: name)?.stringValue ?? "" }
let titles = nodes("//*[@title]").map { text($0, "title") }
check(!titles.contains { $0.contains("SpacedownDrop") }, "no title says SpacedownDrop", titles.filter { $0.contains("SpacedownDrop") })

/// "Hide Others opt+cmd+h", "-" for a line.
func line(_ item: XMLElement) -> String {
    if text(item, "isSeparatorItem") == "YES" { return "-" }
    let key = text(item, "keyEquivalent")
    let option = nodes("modifierMask", in: item).contains { text($0, "option") == "YES" }
    return text(item, "title") + (key.isEmpty ? "" : (option ? " opt" : " ") + (option ? "+cmd+" : "cmd+") + key)
}
let want: [(String, [String])] = [
    ("Spacedown", ["About Spacedown", "-", "Settings\u{2026} cmd+,", "-", "Services", "-", "Hide Spacedown cmd+h",
                   "Hide Others opt+cmd+h", "Show All", "-", "Quit Spacedown cmd+q"]),
    ("File", ["Close cmd+w"]),
    ("Edit", ["Undo cmd+z", "Redo cmd+Z", "-", "Cut cmd+x", "Copy cmd+c", "Paste cmd+v", "Delete", "Select All cmd+a"]),
    ("Window", ["Minimize cmd+m", "Zoom", "-", "Bring All to Front"]),
    ("Help", ["Welcome to Spacedown", "Spacedown Help cmd+?"]),
]
let menus = nodes("//menu[@systemMenu='main']/items/menuItem")
check(menus.map { text($0, "title") } == want.map { $0.0 }, "the menus and their order", menus.map { text($0, "title") })
for (title, items) in want {
    let got = menus.filter { text($0, "title") == title }.flatMap { nodes("menu/items/menuItem", in: $0) }.map(line)
    check(got == items, "the menu \(title)", got)
}
check(["apple", "services", "window", "help"].allSatisfy { !nodes("//menu[@systemMenu='\($0)']").isEmpty }, "macOS knows the menus it fills itself")
for item in nodes("//menuItem[not(@isSeparatorItem) and not(menu)]") {
    let action = nodes("connections/action", in: item).first, selector = Selector(action.map { text($0, "selector") } ?? "")
    let ours = action.map { text($0, "target") } == "Voe-Tx-rLC"
    let answers = ours ? AppDelegate.instancesRespond(to: selector) : [NSApplication.self, NSWindow.self, NSTextView.self].contains { $0.instancesRespond(to: selector) }
        || ["undo:", "redo:"].contains("\(selector)")   // by the undo manager of the text field
    check(action != nil && answers, "\(text(item, "title")) does something", selector)
}

// ---- No window without Dock icon and menu bar ----
var policy = NSApplication.ActivationPolicy.regular, shown: [NSApplication.ActivationPolicy] = [], ended = 0
final class QuietApplication: NSApplication {
    override func setActivationPolicy(_ new: NSApplication.ActivationPolicy) -> Bool { policy = new; return true }
    override func activate(ignoringOtherApps flag: Bool) {}
    override func terminate(_ sender: Any?) { ended += 1 }
}
enum SettingsTab { case general, about }
enum Links { static let help = URL(string: "https://spacedown.console.so/support/")! }
var tabs: [SettingsTab] = []
enum SettingsWindow {
    static var isOpen = false
    static func start() { show(tab: .general) }
    static func show(tab: SettingsTab) { shown.append(policy); tabs.append(tab) }
}

let app = QuietApplication.shared as! QuietApplication
let delegate = AppDelegate(), service = PlaceService.shared, board1 = NSPasteboard.withUniqueName()
// Nothing is selected, so the clipboard of this Mac stays as it is.
func copy() { var e = NSString(); service.copyWithPlace(board1, userData: nil, error: &e) }
func wait(_ s: TimeInterval) { RunLoop.main.run(until: Date().addingTimeInterval(s)) }

check(delegate.applicationShouldTerminateAfterLastWindowClosed(app), "the app quits with its last window")
service.startedForIt()
check(policy == .prohibited && shown.isEmpty, "started for the Service: no Dock icon, and no window")
check(!delegate.applicationShouldTerminateAfterLastWindowClosed(app), "it stays until the copy is done")
copy()
check(ended == 0, "after the copy it waits for a person who opens it")
wait(PlaceService.lastWait + 0.3)
check(ended == 1 && shown.isEmpty, "nobody came: it quits, and no window was there", (ended, shown.count))

ended = 0; copy()
_ = delegate.applicationShouldHandleReopen(app, hasVisibleWindows: false)
check(shown == [.regular] && tabs == [.general], "a person opens it during the Service: Dock icon and menu bar first, then General", (shown.map { $0.rawValue }, tabs))
wait(PlaceService.lastWait + 0.3)
check(ended == 0 && delegate.applicationShouldTerminateAfterLastWindowClosed(app), "it stays open, and quits with its last window again")
copy(); wait(PlaceService.lastWait + 0.3)
check(ended == 0 && policy == .regular, "the Service in an open app changes nothing")
SettingsWindow.isOpen = true
check(delegate.applicationShouldHandleReopen(app, hasVisibleWindows: true) && tabs.count == 1, "a click on the Dock icon with the window there, or in the Dock: macOS brings it back as it was")
SettingsWindow.isOpen = false
check(!delegate.applicationShouldHandleReopen(app, hasVisibleWindows: false) && tabs == [.general, .general], "without a window: General opens", tabs)
tabs = []
for (title, tab) in [("Settings\u{2026}", SettingsTab.general), ("About Spacedown", .about), ("Welcome to Spacedown", .general)] {
    let item = nodes("//menuItem[@title='\(title)']").first!
    NSApp.sendAction(Selector(text(nodes("connections/action", in: item).first!, "selector")), to: delegate, from: nil)
    check(tabs.last == tab, "\(title) opens \(tab)", tabs)
}
tabs = []
delegate.applicationDidFinishLaunching(Notification(name: NSApplication.didFinishLaunchingNotification))
check(tabs == [.general], "the app opens with General, the first time too", tabs)
exit(failures == 0 ? 0 : 1)
SWIFT
# The Service reads the render core from the extension in the app.
BUNDLE="$WORK/Test.app/Contents"
mkdir -p "$BUNDLE/MacOS" "$BUNDLE/PlugIns/SpacedownQL.appex/Contents"
ln -s "$ROOT/integrations/safari/quick-look/Resources" "$BUNDLE/PlugIns/SpacedownQL.appex/Contents/Resources"
swiftc -suppress-warnings "$APP/PlaceService.swift" "$WORK/AppDelegate.swift" "$WORK/main.swift" -o "$BUNDLE/MacOS/test" || exit 1
"$BUNDLE/MacOS/test" "$APP/Base.lproj/Main.storyboard" || fail=1
[[ $fail -eq 0 ]] && echo "app menu: PASS" || echo "app menu: FAILED"
exit $fail
