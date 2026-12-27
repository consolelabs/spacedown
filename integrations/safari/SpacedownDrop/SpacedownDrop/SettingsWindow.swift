//
//  SettingsWindow.swift
//  SpacedownDrop
//
//  The Settings window: who opens your documents, theme, appearance, text size, outline
//  default, what a page shows while you read, X-ray rules.
//  Writes SpacedownSettings.store (shared/SpacedownSettings.swift); the Quick Look
//  extension reads it on the next preview. Contract: docs/contract-r1.md.
//
//  One file by contract: every type below lives here. Release 2 adds Inbox and License
//  tabs: add a case to `SettingsTab`, list it in `SettingsTab.shown`, and give it a view
//  in `SettingsWindowController.makeView(for:)`.
//
//  Screenshot hooks (read only from the environment, never written to the store):
//    SPACEDOWN_SETTINGS_TAB=general|reading|xray  open Settings on launch, on that tab
//    SPACEDOWN_SETTINGS_APPEARANCE=light|dark     force the window's own appearance
//

import Cocoa
import Combine
import JavaScriptCore
import QuickLookUI
import SwiftUI
import WebKit

// MARK: - Entry point

enum SettingsWindow {
    /// Called once from AppDelegate.applicationDidFinishLaunching.
    static func install() {
        let env = ProcessInfo.processInfo.environment
        if let name = env["SPACEDOWN_SETTINGS_TAB"] {
            let tab = SettingsTab(rawValue: name) ?? .general
            DispatchQueue.main.async { show(tab: tab) }
        }
    }

    /// Open the window, on `tab` when given, and bring it forward.
    static func show(tab: SettingsTab? = nil) {
        SettingsWindowController.shared.present(tab: tab)
    }
}

/// The App Store version comes without the command line tool. What is about the tool, or about the
/// page it opens in the browser, then has no place in the app.
enum CommandLineTool {
    static let isBundled = isBundled(in: Bundle.main.resourceURL)

    static func isBundled(in resources: URL?) -> Bool {
        guard let resources = resources else { return false }
        return FileManager.default.fileExists(atPath: resources.appendingPathComponent("cli/bin/spacedown").path)
    }
}

// MARK: - Tabs and window

enum SettingsTab: String, CaseIterable {
    case general, reading, xray

    var title: String {
        switch self {
        case .general: return "General"
        case .reading: return "Reading"
        case .xray: return "X-ray"
        }
    }

    var symbol: String {
        switch self {
        case .general: return "gearshape"
        case .reading: return "book"
        case .xray: return "eye"
        }
    }

    /// Fixed content size per tab: NSTabViewController resizes the window to it.
    var contentSize: NSSize {
        switch self {
        case .general: return NSSize(width: 540, height: 710)
        case .reading: return NSSize(width: 540, height: 720)
        case .xray: return NSSize(width: 540, height: 368)
        }
    }

    /// The tabs release 1 shows. Release 2 appends Inbox and License here.
    static var shown: [SettingsTab] { [.general, .reading, .xray] }
}

final class SettingsWindowController: NSWindowController {
    static let shared = SettingsWindowController()

    private let model = SettingsModel()
    let tabs = NSTabViewController()

    init() {
        tabs.tabStyle = .toolbar
        let window = SampleWindow(contentViewController: tabs)
        window.styleMask = [.titled, .closable]
        window.isReleasedWhenClosed = false
        window.toolbarStyle = .preference
        super.init(window: window)
        SpaceBarModel.shared.watch(window)

        for tab in SettingsTab.shown {
            // The frame keeps the height of the tab; on a small screen the window is lower and scrolls.
            let host = NSHostingController(rootView: ScrollView(.vertical) {
                Self.makeView(for: tab, model: model).frame(width: tab.contentSize.width, height: tab.contentSize.height)
            })
            host.title = tab.title
            host.preferredContentSize = tab.contentSize
            let item = NSTabViewItem(viewController: host)
            item.label = tab.title
            item.image = NSImage(systemSymbolName: tab.symbol, accessibilityDescription: tab.title)
            tabs.addTabViewItem(item)
        }

        for name in [NSWindow.didChangeScreenNotification, NSApplication.didChangeScreenParametersNotification] {
            NotificationCenter.default.addObserver(self, selector: #selector(screenChanged), name: name, object: nil)
        }

        let env = ProcessInfo.processInfo.environment
        switch env["SPACEDOWN_SETTINGS_APPEARANCE"] {
        case "dark": window.appearance = NSAppearance(named: .darkAqua)
        case "light": window.appearance = NSAppearance(named: .aqua)
        default: break
        }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    private static func makeView(for tab: SettingsTab, model: SettingsModel) -> AnyView {
        switch tab {
        case .general: return AnyView(GeneralSettingsView(model: model, spaceBar: .shared, sample: .shipped))
        case .reading: return AnyView(ReadingSettingsView(model: model, sample: .shipped))
        case .xray: return AnyView(XraySettingsView(model: model))
        }
    }

    func present(tab: SettingsTab?) {
        if let tab = tab, let index = SettingsTab.shown.firstIndex(of: tab) {
            tabs.selectedTabViewItemIndex = index
        }
        model.reload(opening: window?.isVisible != true)
        NSApp.activate(ignoringOtherApps: true)
        fit(in: visibleFrame)
        window?.center()
        fit(in: visibleFrame)
        showWindow(nil)
        window?.makeKeyAndOrderFront(nil)
        window?.makeFirstResponder(nil)
        SpaceBarModel.shared.run()
    }

    private var visibleFrame: NSRect {
        (window?.screen ?? NSScreen.main)?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1280, height: 720)
    }

    @objc private func screenChanged() {
        if window?.isVisible == true { fit(in: visibleFrame) }
    }

    /// No tab is taller than the visible screen, and the top edge stands high enough for the
    /// tallest one: a change of tab grows the window downward.
    func fit(in visible: NSRect) {
        guard let window = window else { return }
        let chrome = window.frame.height - window.contentLayoutRect.height
        let room = max(240, visible.height - chrome)
        var tallest: CGFloat = 0
        for (tab, item) in zip(SettingsTab.shown, tabs.tabViewItems) {
            let size = NSSize(width: tab.contentSize.width, height: min(tab.contentSize.height, room))
            item.viewController?.preferredContentSize = size
            tallest = max(tallest, size.height + chrome)
        }
        let top = min(visible.maxY, max(window.frame.maxY, visible.minY + tallest))
        window.setFrameTopLeftPoint(NSPoint(x: window.frame.minX, y: top))
    }
}

// MARK: - Who opens your documents

/// What the app knows about the space bar, and when. Pure: every change comes in with its
/// time, so a test can walk through all of them (tests/space-bar-test.sh).
///
///   idle ──start──► waiting ──drawn──► idle, ours
///                      ├──3 s pass──► late, another ──drawn──► idle, ours
///                      │                   └──15 s pass──► idle, another
///                      └──failed──► idle, unknown
///
/// The last answer stays while a new check runs, and `close` keeps it.
struct SpaceBarCheck: Equatable {
    enum Answer { case ours, another, unknown }
    enum Phase: Equatable {
        case idle
        case waiting(since: Date)
        /// The time is up, but a slow first start of the extension can still answer.
        case late(since: Date)
    }

    static let limit: TimeInterval = 3
    static let lateLimit: TimeInterval = 15
    /// A first check says that it is running only after this long.
    static let quiet: TimeInterval = 1
    /// The Quick Look extension knows the sample of a check by this start of its file name.
    static let samplePrefix = "spacedown-check-"

    private(set) var answer: Answer?
    private(set) var checkedAt: Date?
    private(set) var phase = Phase.idle

    init(answer: Answer? = nil, checkedAt: Date? = nil) {
        self.answer = answer
        self.checkedAt = checkedAt
    }

    /// False when a check is already waiting: that one goes on.
    mutating func start(at now: Date) -> Bool {
        if case .waiting(let since) = phase, (0..<Self.limit).contains(now.timeIntervalSince(since)) { return false }
        phase = .waiting(since: now)
        return true
    }

    /// The extension said that it has drawn a preview.
    mutating func drawn(at now: Date) {
        if case .late = phase { pass(to: now) }
        if phase != .idle { settle(.ours, at: now) }
    }

    /// Time went by without a word from the extension.
    mutating func pass(to now: Date) {
        switch phase {
        case .idle:
            break
        case .waiting(let since):
            let waited = now.timeIntervalSince(since)
            if waited < 0 || waited >= Self.lateLimit {
                settle(.unknown, at: now)   // the clock was set back or the Mac slept: no real answer
            } else if waited >= Self.limit {
                settle(.another, at: now)
                phase = .late(since: since)
            }
        case .late(let since):
            if !(0..<Self.lateLimit).contains(now.timeIntervalSince(since)) { phase = .idle }
        }
    }

    /// The check could not run.
    mutating func failed(at now: Date) { settle(.unknown, at: now) }

    /// The window closed: nobody waits for the answer.
    mutating func close() { phase = .idle }

    /// Only a first check, with no answer to show yet, and only when it takes a while.
    func showsProgress(at now: Date) -> Bool {
        guard answer == nil, case .waiting(let since) = phase else { return false }
        return now.timeIntervalSince(since) >= Self.quiet
    }

    func checkedLine(at now: Date) -> String {
        let minutes = Int(now.timeIntervalSince(checkedAt ?? now) / 60)
        switch minutes {
        case ..<1: return "Checked just now."
        case 1: return "Checked 1 minute ago."
        case ..<60: return "Checked \(minutes) minutes ago."
        case ..<120: return "Checked 1 hour ago."
        default: return "Checked \(minutes / 60) hours ago."
        }
    }

    private mutating func settle(_ new: Answer, at now: Date) {
        answer = new
        checkedAt = now
        phase = .idle
    }
}

/// Runs the check while Settings or the welcome window is open: when one opens or comes back
/// from the Dock, and when the app comes to the front with one open.
final class SpaceBarModel: ObservableObject {
    static let shared = SpaceBarModel()

    @Published private(set) var check: SpaceBarCheck
    @Published private(set) var now = Date()
    private var sample: HiddenSample?
    private let windows = NSHashTable<NSWindow>.weakObjects()

    private let folder: URL

    /// `folder` takes the samples; a test has its own.
    init(check: SpaceBarCheck = SpaceBarCheck(), folder: URL = FileManager.default.temporaryDirectory) {
        self.check = check
        self.folder = folder
    }

    func watch(_ window: NSWindow) {
        let center = NotificationCenter.default
        if windows.count == 0 {
            center.addObserver(self, selector: #selector(appCameToFront), name: NSApplication.didBecomeActiveNotification, object: nil)
            // The timers of a check wait for the clock, so a clock set back would hold them up.
            center.addObserver(self, selector: #selector(clockChanged), name: .NSSystemClockDidChange, object: nil)
        }
        windows.add(window)
        center.addObserver(self, selector: #selector(windowWillClose(_:)), name: NSWindow.willCloseNotification, object: window)
        center.addObserver(self, selector: #selector(appCameToFront), name: NSWindow.didDeminiaturizeNotification, object: window)
    }

    func run() {
        guard check.start(at: Date()) else { return }
        sample?.stop()
        sample = HiddenSample(in: folder) { [weak self] in self?.update { $0.drawn(at: Date()) } }
        guard sample != nil else { return update { $0.failed(at: Date()) } }
        for wait in [SpaceBarCheck.quiet, SpaceBarCheck.limit, SpaceBarCheck.lateLimit] {
            DispatchQueue.main.asyncAfter(wallDeadline: .now() + wait + 0.05) { [weak self] in
                self?.update { $0.pass(to: Date()) }
            }
        }
    }

    /// The person looks for themselves; ask again too, unless the answer is known.
    func openSample() {
        SamplePreview.shared.open()
        if check.answer != .ours { run() }
    }

    private func update(_ change: (inout SpaceBarCheck) -> Void) {
        now = Date()
        change(&check)
        guard check.phase == .idle else { return }
        sample?.stop()
        sample = nil
    }

    @objc private func appCameToFront() {
        if windows.allObjects.contains(where: { $0.isVisible }) { run() }
    }

    /// Can come on any thread.
    @objc private func clockChanged() {
        if Thread.isMainThread { update { $0.pass(to: Date()) } } else { DispatchQueue.main.async { self.clockChanged() } }
    }

    @objc private func windowWillClose(_ note: Notification) {
        let closing = note.object as? NSWindow
        if windows.allObjects.contains(where: { $0 !== closing && $0.isVisible }) { return }
        update { $0.close() }
    }
}

/// One small document in a preview view whose window is never shown. Whatever opens
/// Markdown on this Mac draws it; only the Spacedown extension then posts the notification.
private final class HiddenSample {
    private let file: URL
    private let window: NSWindow
    private let view: QLPreviewView
    private var onDrawn: (() -> Void)?

    /// Nil when the check cannot run. A new name each time, or Quick Look could answer from
    /// its cache without asking anyone.
    init?(in folder: URL, onDrawn: @escaping () -> Void) {
        let frame = NSRect(x: 0, y: 0, width: 600, height: 600)
        Self.removeLeftovers(in: folder)
        file = folder.appendingPathComponent("\(SpaceBarCheck.samplePrefix)\(UUID().uuidString).md")
        guard (try? Data("# Spacedown\n".utf8).write(to: file)) != nil,
              let view = QLPreviewView(frame: frame, style: .normal) else { return nil }
        window = NSWindow(contentRect: frame, styleMask: [.titled], backing: .buffered, defer: false)
        window.isReleasedWhenClosed = false
        window.contentView?.addSubview(view)
        self.view = view
        self.onDrawn = onDrawn
        CFNotificationCenterAddObserver(
            CFNotificationCenterGetDarwinNotifyCenter(), Unmanaged.passUnretained(self).toOpaque(),
            { _, observer, _, _, _ in
                guard let observer = observer else { return }
                let sample = Unmanaged<HiddenSample>.fromOpaque(observer).takeUnretainedValue()
                DispatchQueue.main.async { sample.onDrawn?() }
            },
            SpacedownSettings.previewDrawnNotification as CFString, nil, .deliverImmediately)
        view.previewItem = file as NSURL
    }

    /// Samples of an app that quit during a check. A younger one may belong to a check that still runs.
    private static func removeLeftovers(in folder: URL) {
        let files = try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: [.contentModificationDateKey])
        for file in files ?? [] where file.lastPathComponent.hasPrefix(SpaceBarCheck.samplePrefix) {
            guard let written = try? file.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate,
                  written.timeIntervalSinceNow < -60 else { continue }
            try? FileManager.default.removeItem(at: file)
        }
    }

    /// Must run before the last reference goes: the observer holds a bare pointer.
    func stop() {
        guard onDrawn != nil else { return }
        onDrawn = nil
        CFNotificationCenterRemoveEveryObserver(CFNotificationCenterGetDarwinNotifyCenter(), Unmanaged.passUnretained(self).toOpaque())
        view.close()
        try? FileManager.default.removeItem(at: file)
    }

    deinit { stop() }
}

/// The line, its small text and its one button, for Settings and the welcome window.
struct SpaceBarStatus: View {
    @ObservedObject var model: SpaceBarModel

    var body: some View {
        content.frame(minHeight: 72, alignment: .topLeading).fixedSize(horizontal: false, vertical: true)
    }

    @ViewBuilder private var content: some View {
        switch model.check.answer {
        case nil:
            HStack(spacing: 8) {
                if model.check.showsProgress(at: model.now) {
                    ProgressView().controlSize(.small)
                    Text("Checking who opens your documents").foregroundColor(.secondary)
                } else {
                    Text(" ")
                }
            }
        case .ours:
            TimelineView(.periodic(from: Date(), by: 60)) { context in
                row("checkmark.circle.fill", Color(hex: 0x2F9E4F), "Spacedown opens your documents",
                    model.check.checkedLine(at: context.date)) {
                    Button("Preview a sample") { model.openSample() }
                }
            }
        case .another:
            row("arrow.right.circle.fill", Color(hex: 0xD9822B), "Another preview opens them now",
                "Turn on Spacedown in System Settings to see your documents in it.") {
                Button("Open System Settings") { SamplePreview.openQuickLookSettings() }
                    .buttonStyle(.borderedProminent)
            }
        case .unknown:
            row("questionmark.circle", .secondary, "Cannot tell yet",
                "The check got no clear answer. Open the sample and see for yourself.") {
                Button("Preview a sample") { model.openSample() }
                    .buttonStyle(.borderedProminent)
            }
        }
    }

    private func row<B: View>(_ symbol: String, _ color: Color, _ title: String, _ detail: String,
                              @ViewBuilder button: () -> B) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 7) {
            Image(systemName: symbol).font(.system(size: 15)).foregroundColor(color).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 3) {
                Text(title).fontWeight(.medium)
                Caption(detail).frame(maxWidth: 270, alignment: .leading)
                button().padding(.top, 5)
            }
        }
    }
}

// MARK: - Model

/// The window's state. Every property is one contract key in `SpacedownSettings.store`,
/// written on change. A stored value that is missing or invalid reads as the default.
final class SettingsModel: ObservableObject {
    private let store = SpacedownSettings.store
    private var loading = false

    /// Last explicit choice, for the "Follow system" switch to return to.
    private(set) var lastExplicitAppearance = "light"

    @Published var theme: String { didSet { save("theme", theme) } }
    @Published var appearance: String {
        didSet {
            if appearance != "system" { lastExplicitAppearance = appearance }
            save("appearance", appearance)
        }
    }
    @Published var textSize: Int { didSet { save("textSize", textSize) } }
    @Published var outlineDefault: String { didSet { save("outlineDefault", outlineDefault) } }
    @Published var xrayEnabled: Bool { didSet { save("xrayEnabled", xrayEnabled) } }
    @Published var xrayDashes: Bool { didSet { save("xrayDashes", xrayDashes) } }
    @Published var xrayLongSentences: Bool { didSet { save("xrayLongSentences", xrayLongSentences) } }
    @Published var xraySentenceWords: Int { didSet { save("xraySentenceWords", xraySentenceWords) } }
    @Published var xrayFillers: Bool { didSet { save("xrayFillers", xrayFillers) } }
    /// The comma list as typed. The store gets the trimmed, non-empty entries.
    @Published var fillerText: String { didSet { saveFillers() } }
    @Published var xrayTicketIds: Bool { didSet { save("xrayTicketIds", xrayTicketIds) } }
    /// The theme found when the window opened. An older one stays on offer while the person tries the others.
    @Published private(set) var themeAtOpen: String
    /// The rows of the Reading tab, by contract name.
    @Published private(set) var reading: [String: Bool]

    static let generalKeys = ["theme", "appearance", "textSize", "outlineDefault"]
    static let xrayKeys = ["xrayEnabled", "xrayDashes", "xrayLongSentences", "xraySentenceWords",
                           "xrayFillers", "xrayFillerWords", "xrayTicketIds"]

    init() {
        let v = Snapshot(store: SpacedownSettings.store)
        theme = v.theme
        themeAtOpen = v.theme
        appearance = v.appearance
        textSize = v.textSize
        outlineDefault = v.outlineDefault
        xrayEnabled = v.xrayEnabled
        xrayDashes = v.xrayDashes
        xrayLongSentences = v.xrayLongSentences
        xraySentenceWords = v.xraySentenceWords
        xrayFillers = v.xrayFillers
        fillerText = v.fillers.joined(separator: ", ")
        xrayTicketIds = v.xrayTicketIds
        reading = v.reading
        if v.appearance != "system" { lastExplicitAppearance = v.appearance }
    }

    /// Re-read the store, without writing anything back.
    func reload(opening: Bool = false) {
        let v = Snapshot(store: store)
        loading = true
        defer { loading = false }
        theme = v.theme
        if opening || !ThemeOption.shown(with: themeAtOpen).contains(where: { $0.id == v.theme }) { themeAtOpen = v.theme }
        appearance = v.appearance
        textSize = v.textSize
        outlineDefault = v.outlineDefault
        xrayEnabled = v.xrayEnabled
        xrayDashes = v.xrayDashes
        xrayLongSentences = v.xrayLongSentences
        xraySentenceWords = v.xraySentenceWords
        xrayFillers = v.xrayFillers
        let current = Self.parseFillers(fillerText)
        if current != v.fillers { fillerText = v.fillers.joined(separator: ", ") }
        xrayTicketIds = v.xrayTicketIds
        reading = v.reading
    }

    func setReading(_ name: String, _ on: Bool) {
        reading[name] = on
        save(name, on)
    }

    /// Back to the defaults for these keys: the key is removed, so every reader falls
    /// back to the render core's default, not to a copy of it.
    func restoreDefaults(keys: [String]) {
        for key in keys { store.removeObject(forKey: key) }
        reload()
    }

    private func save(_ key: String, _ value: Any) {
        guard !loading else { return }
        store.set(value, forKey: key)
    }

    /// The text field writes its binding back when it loses focus, even unchanged. An
    /// untouched list must not become a stored copy of the default, or a later release
    /// could not change that default for this user.
    private func saveFillers() {
        let list = Self.parseFillers(fillerText)
        let untouched = store.object(forKey: "xrayFillerWords") == nil
            && list == (SpacedownSettings.defaults["xrayFillerWords"] as? [String] ?? [])
        if untouched { return }
        save("xrayFillerWords", list)
    }

    static func parseFillers(_ text: String) -> [String] {
        text.split(separator: ",")
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty }
    }

    /// One validated read of the store.
    private struct Snapshot {
        let theme: String
        let appearance: String
        let textSize: Int
        let outlineDefault: String
        let xrayEnabled: Bool
        let xrayDashes: Bool
        let xrayLongSentences: Bool
        let xraySentenceWords: Int
        let xrayFillers: Bool
        let fillers: [String]
        let xrayTicketIds: Bool
        let reading: [String: Bool]

        init(store: UserDefaults) {
            func fallback<T>(_ key: String) -> T { SpacedownSettings.defaults[key] as! T }
            func choice(_ key: String, _ allowed: [String]) -> String {
                if let s = store.object(forKey: key) as? String, allowed.contains(s) { return s }
                return fallback(key)
            }
            func int(_ key: String, _ range: ClosedRange<Int>) -> Int {
                if let n = (store.object(forKey: key) as? NSNumber)?.intValue { return min(max(n, range.lowerBound), range.upperBound) }
                return fallback(key)
            }
            func flag(_ key: String) -> Bool {
                if let n = store.object(forKey: key) as? NSNumber { return n.boolValue }
                return fallback(key)
            }
            theme = choice("theme", ThemeOption.all.map { $0.id })
            appearance = choice("appearance", ["system", "light", "dark"])
            textSize = int("textSize", 12...32)
            outlineDefault = choice("outlineDefault", ["auto", "open", "closed"])
            xrayEnabled = flag("xrayEnabled")
            xrayDashes = flag("xrayDashes")
            xrayLongSentences = flag("xrayLongSentences")
            xraySentenceWords = int("xraySentenceWords", 8...80)
            xrayFillers = flag("xrayFillers")
            if let list = store.object(forKey: "xrayFillerWords") as? [String] {
                fillers = list.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
            } else {
                fillers = fallback("xrayFillerWords")
            }
            xrayTicketIds = flag("xrayTicketIds")
            reading = Dictionary(uniqueKeysWithValues: SpacedownSettings.readingKeys.map { ($0, flag($0)) })
        }
    }
}

// MARK: - Themes

struct ThemeOption: Identifiable {
    let id: String
    let name: String

    static let all = [
        ThemeOption(id: "ia", name: "Quattro"),
        ThemeOption(id: "magazine", name: "Magazine"),
        ThemeOption(id: "tm", name: "Thinking Machines serif"),
        ThemeOption(id: "paper", name: "Paper"),
        ThemeOption(id: "read", name: "Read serif"),
        ThemeOption(id: "mono", name: "Mono"),
    ]

    /// The first two are for everybody. An older one is there only for somebody who uses it.
    static func shown(with stored: String) -> [ThemeOption] {
        all.prefix(2) + all.dropFirst(2).filter { $0.id == stored }
    }
}

private extension Color {
    init(hex: UInt32) {
        self.init(.sRGB,
                  red: Double((hex >> 16) & 0xFF) / 255,
                  green: Double((hex >> 8) & 0xFF) / 255,
                  blue: Double(hex & 0xFF) / 255,
                  opacity: 1)
    }
}

// MARK: - Views

private let labelWidth: CGFloat = 150

private struct SettingRow<Content: View>: View {
    let label: String
    let content: Content

    init(_ label: String, @ViewBuilder content: () -> Content) {
        self.label = label
        self.content = content()
    }

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 14) {
            Text(label)
                .frame(width: labelWidth, alignment: .trailing)
            VStack(alignment: .leading, spacing: 6) { content }
            Spacer(minLength: 0)
        }
    }
}

private struct Caption: View {
    let text: String
    init(_ text: String) { self.text = text }
    var body: some View {
        Text(text).font(.caption).foregroundColor(.secondary).fixedSize(horizontal: false, vertical: true)
    }
}

private struct RestoreBar: View {
    let action: () -> Void
    var body: some View {
        HStack {
            Spacer()
            Button("Restore defaults", action: action)
        }
    }
}

struct GeneralSettingsView: View {
    @ObservedObject var model: SettingsModel
    let spaceBar: SpaceBarModel
    let sample: ReadingSample

    private var followSystem: Binding<Bool> {
        Binding(get: { model.appearance == "system" },
                set: { model.appearance = $0 ? "system" : model.lastExplicitAppearance })
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            SettingRow("Space bar") { SpaceBarStatus(model: spaceBar) }

            Divider()

            SettingRow("Copy with place") {
                Text("Select words in the preview, right click, then Services, Copy with place.")
                    .fixedSize(horizontal: false, vertical: true)
                Caption("Paste it into a chat: file, line and words. Not in the menu? Turn it on in Keyboard Shortcuts, Services, Text.")
                Button("Open Keyboard Settings") {
                    NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.Keyboard-Settings.extension?Shortcuts")!)
                }
            }

            Divider()

            ThemeChoice(model: model, sample: sample)

            SettingRow("Appearance") {
                HStack(spacing: 12) {
                    Toggle("Follow system light and dark", isOn: followSystem)
                    if model.appearance != "system" {
                        Picker("Appearance", selection: $model.appearance) {
                            Text("Light").tag("light")
                            Text("Dark").tag("dark")
                        }
                        .pickerStyle(.segmented)
                        .labelsHidden()
                    }
                }
                .fixedSize()
            }

            SettingRow("Text size") {
                HStack(spacing: 8) {
                    // The name goes on the arrows: a label inside a Stepper is a text beside them.
                    Text("\(model.textSize) px").monospacedDigit().frame(width: 52, alignment: .leading)
                    Stepper("Text size", value: $model.textSize, in: 12...32)
                        .labelsHidden()
                }
            }

            if CommandLineTool.isBundled {
                SettingRow("Outline sidebar") {
                    Picker("Outline sidebar", selection: $model.outlineDefault) {
                        Text("Auto").tag("auto")
                        Text("Open").tag("open")
                        Text("Closed").tag("closed")
                    }
                    .pickerStyle(.segmented)
                    .labelsHidden()
                    .frame(width: 220)
                    Caption("On the page in your browser. Auto lets the window width decide.")
                }
            }

            Divider()

            Spacer(minLength: 0)
            RestoreBar { model.restoreDefaults(keys: SettingsModel.generalKeys) }
        }
        .padding(EdgeInsets(top: 32, leading: 24, bottom: 24, trailing: 24))
        .frame(width: 540, height: 732, alignment: .topLeading)
    }
}

/// One small page for each look, side by side: a click, the space bar or VoiceOver picks one, and
/// the arrow keys go from page to page.
struct ThemeChoice: View {
    @ObservedObject var model: SettingsModel
    let sample: ReadingSample
    @FocusState private var focus: String?

    var body: some View {
        let shown = ThemeOption.shown(with: model.themeAtOpen)
        let gap: CGFloat = shown.count > 2 ? 16 : 20
        let width = ((492 - gap * CGFloat(shown.count - 1)) / CGFloat(shown.count)).rounded(.down)
        VStack(spacing: 12) {
            Text("Theme").accessibilityHidden(true)
            HStack(spacing: gap) {
                ForEach(shown) { option in
                    let picked = option.id == model.theme
                    Button { model.theme = option.id } label: {
                        VStack(spacing: 9) {
                            ThemePage(theme: option.id, appearance: model.appearance, sample: sample,
                                      width: width, window: shown.count > 2 ? 860 : 780)
                                .overlay(RoundedRectangle(cornerRadius: 8).stroke(Color.secondary.opacity(0.35), lineWidth: 1))
                                .overlay(RoundedRectangle(cornerRadius: 9.5).inset(by: -1.5)
                                    .stroke(Color.accentColor, lineWidth: picked ? 3 : 0))
                            Text(option.name).fontWeight(picked ? .semibold : .regular).fixedSize()
                        }
                        .contentShape(Rectangle())
                        .contentShape(.focusEffect, RoundedRectangle(cornerRadius: 13).inset(by: -7))
                    }
                    .buttonStyle(.plain)
                    .focused($focus, equals: option.id)
                    .accessibilityAddTraits(picked ? .isSelected : [])
                }
            }
            .onMoveCommand { direction in
                guard let at = shown.firstIndex(where: { $0.id == focus }) else { return }
                let next = direction == .left ? at - 1 : direction == .right ? at + 1 : at
                if shown.indices.contains(next) { focus = shown[next].id }
            }
            .accessibilityElement(children: .contain)
            .accessibilityLabel("Theme")
        }
        .frame(maxWidth: .infinity)
    }
}

/// The page of one look: a preview `window` points wide, made small. The older themes have
/// larger headings, so a row with one of them takes a larger window.
private struct ThemePage: View {
    let theme: String
    let appearance: String
    let sample: ReadingSample
    let width: CGFloat
    let window: CGFloat

    var body: some View {
        SamplePageView(html: sample.look(theme, appearance: appearance))
            .shrunk(to: CGSize(width: width, height: (width * 0.725).rounded()), by: width / window)
            .clipShape(RoundedRectangle(cornerRadius: 8))
            .accessibilityHidden(true)
    }
}

/// One row of the Reading tab: its name in the contract and its words.
struct ReadingOption: Identifiable {
    let id: String
    let title: String
    var detail: String?

    static let groups: [(label: String, options: [ReadingOption])] = [
        ("Page", [
            ReadingOption(id: "topLine", title: "Line on top", detail: "Reading time, last change and open tasks."),
            ReadingOption(id: "outlineInPreview", title: "Outline", detail: "A button in the preview lists the headings."),
            ReadingOption(id: "markChanges", title: "Mark what changed", detail: "New passages since you last opened the document."),
            ReadingOption(id: "explainWords", title: "Explain abbreviations", detail: "Point at one to see what this document says it means."),
        ]),
        ("Tables and code", [
            ReadingOption(id: "wideTables", title: "Wide tables use the whole window"),
            ReadingOption(id: "tableBars", title: "Bars in tables", detail: "A grey bar behind a number, longer for a larger one."),
            ReadingOption(id: "wrapCode", title: "Wrap long lines of code"),
        ]),
        ("Opening", [
            ReadingOption(id: "fitWindow", title: "Fit the window to the document", detail: "When you press the space bar."),
            ReadingOption(id: "resumeReading", title: "Continue where you stopped", detail: "On the page in your browser."),
        ]),
    ]

    /// The rows that do something in this version.
    static func shown(withTool: Bool) -> [(label: String, options: [ReadingOption])] {
        withTool ? groups : groups.map { ($0.label, $0.options.filter { $0.id != "resumeReading" }) }
    }
}

struct ReadingSettingsView: View {
    @ObservedObject var model: SettingsModel
    let sample: ReadingSample

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            SamplePageView(html: sample.html(settings: sampleSettings))
                .shrunk(to: CGSize(width: 492, height: 260), by: 0.58)
                .clipShape(RoundedRectangle(cornerRadius: 6))
                .overlay(RoundedRectangle(cornerRadius: 6).stroke(Color.secondary.opacity(0.35), lineWidth: 1))
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("Sample page with these settings")

            ForEach(ReadingOption.shown(withTool: CommandLineTool.isBundled), id: \.label) { group in
                SettingRow(group.label) {
                    VStack(alignment: .leading, spacing: 10) {
                        ForEach(group.options) { option in
                            VStack(alignment: .leading, spacing: 3) {
                                Toggle(option.title, isOn: Binding(get: { model.reading[option.id] ?? true },
                                                                   set: { model.setReading(option.id, $0) }))
                                    .accessibilityHint(option.detail ?? "")
                                if let detail = option.detail { Caption(detail).padding(.leading, 20).accessibilityHidden(true) }
                            }
                        }
                    }
                }
            }

            Spacer(minLength: 0)
            RestoreBar { model.restoreDefaults(keys: SpacedownSettings.readingKeys) }
        }
        .padding(EdgeInsets(top: 32, leading: 24, bottom: 24, trailing: 24))
        .frame(width: 540, height: 742, alignment: .topLeading)
    }

    /// The look of the person's own pages, at the default text size so that all of it fits.
    private var sampleSettings: [String: Any] {
        var out: [String: Any] = model.reading
        out["theme"] = model.theme
        out["appearance"] = model.appearance
        return out
    }
}

/// The small page on top of Reading, made by the render core and the styles inside the
/// Quick Look extension this app carries, so it shows what the preview shows.
final class ReadingSample {
    static let shipped = ReadingSample(resources: (Bundle.main.builtInPlugInsURL ?? Bundle.main.bundleURL)
        .appendingPathComponent("SpacedownQL.appex/Contents/Resources"))

    private let resources: URL
    private lazy var core = loadCore()
    private lazy var styles = loadStyles()

    init(resources: URL) { self.resources = resources }

    private static let newPassage = "We sleep in two places and swim every afternoon.\n\n"

    /// The text after the code lies below the edge, pushed there by the empty paragraphs. It makes
    /// the document long enough for the line on top and the outline, which a very short note does not
    /// get. The table is too wide for the text column of every theme, so its row has something to change.
    private static let text = """
    # Arrel coast

    \(newPassage)| Day | From | To | Leaves | Arrives | What we do there |
    |---|---|---|---|---|---|
    | Thursday | Port Arrel | Olmeda | 08:40 | 09:27 | Castle walk, and a swim in the harbor |

    ```sh
    exiftool -r -d "arrel/%Y-%m-%d" "-Directory<DateTimeOriginal" -ext jpg -ext heic ~/Pictures/Import --quiet
    ```

    &nbsp;

    &nbsp;

    ## Olmeda

    The castle opens at ten. The path down to the water is steep, so we take good shoes and leave the bags at the station.

    ## Port Arrel

    The last boat back leaves at seven in the evening.
    """

    private static let letter = """
    # Three days on the island

    The ferry leaves at seven, while the harbour is still asleep. Stand on the left side of the deck.

    ## What to pack

    Less than you think. The guesthouse has towels, and the shop by the pier sells the rest.

    - A hat, and a light jacket
    - Good shoes for the cliff path

    ## Getting around

    The Island Boat Club runs every line, and tickets are sold on board.
    """

    /// The small page of one look in General: the text alone, without the tools and the line on top.
    func look(_ theme: String, appearance: String) -> String? {
        render(Self.letter, ["theme": theme, "appearance": appearance], [:])
            .flatMap { html($0, "body { padding-top: 3rem !important; } body > :not(.sd-slide) { display: none; }") }
    }

    /// Nil when the core is not there (an app built without its extension).
    func html(settings: [String: Any]) -> String? {
        let now = Date().timeIntervalSince1970 * 1000, day = 86_400_000.0
        // Opened yesterday without one passage, changed ten minutes ago.
        let before = Self.text.replacingOccurrences(of: Self.newPassage, with: "")
        let memory = render(before, settings, ["now": now - day, "modified": now - 2 * day])?["memory"] as? String
        return render(Self.text, settings, ["now": now, "modified": now - 600_000, "memory": memory ?? ""]).flatMap { html($0, "") }
    }

    private func html(_ page: [AnyHashable: Any], _ css: String) -> String? {
        guard let body = page["body"] as? String else { return nil }
        func part(_ name: String) -> String { page[name] as? String ?? "" }
        // The order of buildPreviewHTML in the extension. The sample never scrolls, so no bar.
        return """
        <!doctype html>
        <html lang="en" \(part("attrs"))><head><meta charset="utf-8">
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:">
        <style>body { margin: 0; padding: 16px 22px; }</style>
        \(styles)
        <style>\(part("css"))</style>
        <style>html { overflow: hidden; } \(css)</style>
        </head><body>\(part("chrome"))\(part("top"))\(body)</body></html>
        """
    }

    private func render(_ text: String, _ settings: [String: Any], _ facts: [String: Any]) -> [AnyHashable: Any]? {
        core?.objectForKeyedSubscript("SD")?.invokeMethod("render", withArguments: [text, settings, facts])?.toDictionary()
    }

    private func read(_ name: String) -> String? {
        try? String(contentsOf: resources.appendingPathComponent(name), encoding: .utf8)
    }

    private func loadCore() -> JSContext? {
        guard let order = read("load-order.txt"), let context = JSContext() else { return nil }
        for line in order.split(separator: "\n") {
            let name = line.trimmingCharacters(in: .whitespaces)
            if name.hasSuffix(".js"), !name.hasPrefix("#"), let script = read(name) { context.evaluateScript(script) }
        }
        return context
    }

    private func loadStyles() -> String {
        func css(_ name: String) -> String { "<style>\(read(name) ?? "")</style>\n" }
        return css("katex.min.css") + (read("md-style.html") ?? "") + css("hljs-theme.css") + css("ql-reading.css") + css("ql-settings.css")
    }
}

/// A picture of a page: no scripts, no network, and it takes no click, focus or scroll.
struct SamplePageView: NSViewRepresentable {
    let html: String?

    final class Page: WKWebView, WKNavigationDelegate {
        var shown: String?
        override func hitTest(_ point: NSPoint) -> NSView? { nil }
        override var acceptsFirstResponder: Bool { false }
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { alphaValue = 1 }
    }

    func makeNSView(context: Context) -> Page {
        let configuration = WKWebViewConfiguration()
        configuration.defaultWebpagePreferences.allowsContentJavaScript = false
        configuration.websiteDataStore = .nonPersistent()
        let page = Page(frame: .zero, configuration: configuration)
        page.navigationDelegate = page
        page.alphaValue = 0   // no white flash before the first page
        return page
    }

    func updateNSView(_ page: Page, context: Context) {
        guard let html = html, html != page.shown else { return }
        page.shown = html
        page.loadHTMLString(html, baseURL: nil)
    }

    /// The picture of the page made small. With a small zoom of the page instead, the system font
    /// would put more room between its letters.
    func shrunk(to size: CGSize, by scale: CGFloat) -> some View {
        frame(width: size.width / scale, height: size.height / scale)
            .scaleEffect(scale)
            .frame(width: size.width, height: size.height)
    }
}

struct XraySettingsView: View {
    @ObservedObject var model: SettingsModel

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            SettingRow("Default") {
                Toggle("X-ray on by default", isOn: $model.xrayEnabled)
                Caption("Opens each page with the marks showing. The toolbar switch still toggles them.")
            }

            Divider()

            SettingRow("Marks") {
                Toggle("Em and en dashes", isOn: $model.xrayDashes)
                Toggle("Long sentences", isOn: $model.xrayLongSentences)
                HStack(spacing: 8) {
                    Text("Longer than").foregroundColor(.secondary)
                    Text("\(model.xraySentenceWords) words").monospacedDigit().frame(width: 76, alignment: .leading)
                    Stepper("Words in a long sentence", value: $model.xraySentenceWords, in: 8...80)
                        .labelsHidden()
                }
                .disabled(!model.xrayLongSentences)
                .padding(.leading, 20)
                Toggle("Filler words", isOn: $model.xrayFillers)
                VStack(alignment: .leading, spacing: 4) {
                    TextField("very, really, just", text: $model.fillerText)
                        .textFieldStyle(.roundedBorder)
                        .frame(width: 280)
                    Caption("Separate words and phrases with commas.")
                }
                .disabled(!model.xrayFillers)
                .padding(.leading, 20)
                Toggle("Ticket and spec IDs", isOn: $model.xrayTicketIds)
            }

            Spacer(minLength: 0)
            RestoreBar { model.restoreDefaults(keys: SettingsModel.xrayKeys) }
        }
        .padding(EdgeInsets(top: 32, leading: 24, bottom: 24, trailing: 24))
        .frame(width: 540, height: 400, alignment: .topLeading)
    }
}
