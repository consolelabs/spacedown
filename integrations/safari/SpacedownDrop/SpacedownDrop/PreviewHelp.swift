//
//  PreviewHelp.swift
//  SpacedownDrop
//
//  Around the preview: the sample in the Quick Look panel, what the app can find out about this
//  Mac, and the sheet behind "No preview? See what to try" in General. Contract: docs/contract-r1.md.
//

import Cocoa
import QuickLookUI
import SafariServices
import SwiftUI

enum Links {
    static let website = URL(string: "https://spacedown.console.so/")!
    static let help = URL(string: "https://spacedown.console.so/support/")!
    static let privacy = URL(string: "https://spacedown.console.so/privacy/")!
    static let quickLookSettings = URL(string: "x-apple.systempreferences:com.apple.ExtensionsPreferences?extensionPointIdentifier=com.apple.quicklook.preview")!
    static let extensionsSettings = URL(string: "x-apple.systempreferences:com.apple.ExtensionsPreferences")!
    static let keyboardShortcuts = URL(string: "x-apple.systempreferences:com.apple.Keyboard-Settings.extension?Shortcuts")!
}

// MARK: - Quick Look panel plumbing

/// A window that takes control of the shared Quick Look panel while it is key.
final class SampleWindow: NSWindow {
    override func acceptsPreviewPanelControl(_ panel: QLPreviewPanel!) -> Bool { true }

    override func beginPreviewPanelControl(_ panel: QLPreviewPanel!) {
        panel.dataSource = SamplePreview.shared
        panel.delegate = SamplePreview.shared
    }

    override func endPreviewPanelControl(_ panel: QLPreviewPanel!) {
        panel.dataSource = nil
        panel.delegate = nil
    }
}

final class SamplePreview: NSObject, QLPreviewPanelDataSource, QLPreviewPanelDelegate {
    static let shared = SamplePreview()
    let url = Bundle.main.url(forResource: "Sample", withExtension: "md")

    func numberOfPreviewItems(in panel: QLPreviewPanel!) -> Int { url == nil ? 0 : 1 }

    func previewPanel(_ panel: QLPreviewPanel!, previewItemAt index: Int) -> QLPreviewItem! {
        url as NSURL?
    }

    func open() {
        guard let panel = QLPreviewPanel.shared() else { return }
        if NSApp.keyWindow is SampleWindow {
            panel.makeKeyAndOrderFront(nil)
        } else {
            // Another window has the keyboard, or none: set the sources directly.
            panel.dataSource = self
            panel.delegate = self
            panel.orderFrontRegardless()
        }
        panel.reloadData()
    }

    static func openQuickLookSettings() {
        if !NSWorkspace.shared.open(Links.quickLookSettings) {
            NSWorkspace.shared.open(Links.extensionsSettings)
        }
    }
}

// MARK: - Probes (read only, all tolerate a sandbox that refuses them)

enum ClaimantScan: Equatable {
    case scanning
    case unreadable
    case done([String])
}

/// The Safari extension is only in a build made with --with-safari.
enum SafariExtension {
    enum State { case on, off, unknown }

    #if DEBUG
    private static let id = "dfoundation.spacedown.dev.Extension"
    #else
    private static let id = "dfoundation.spacedown.Extension"
    #endif

    static let isBundled = isBundled(in: Bundle.main.builtInPlugInsURL)

    static func isBundled(in plugIns: URL?) -> Bool {
        guard let plugIns = plugIns else { return false }
        return FileManager.default.fileExists(atPath: plugIns.appendingPathComponent("SpacedownDrop Extension.appex").path)
    }

    static func ask(_ done: @escaping (State) -> Void) {
        SFSafariExtensionManager.getStateOfSafariExtension(withIdentifier: id) { state, error in
            DispatchQueue.main.async {
                guard let state = state, error == nil else { return done(.unknown) }
                done(state.isEnabled ? .on : .off)
            }
        }
    }

    static func openSettings() {
        SFSafariApplication.showPreferencesForExtension(withIdentifier: id) { _ in }
    }
}

private enum Probe {
    /// Apps in /Applications that ship a Quick Look preview extension declaring Markdown.
    /// A sandboxed app reads only the places it can see, so ~/Applications is not covered.
    static func markdownClaimants() -> ClaimantScan {
        let fm = FileManager.default
        var appURLs: [URL] = []
        var listed = false
        for root in ["/Applications", "/System/Applications"] {
            guard let items = try? fm.contentsOfDirectory(at: URL(fileURLWithPath: root), includingPropertiesForKeys: nil) else { continue }
            listed = true
            for item in items {
                if item.pathExtension == "app" {
                    appURLs.append(item)
                } else if let nested = try? fm.contentsOfDirectory(at: item, includingPropertiesForKeys: nil) {
                    appURLs.append(contentsOf: nested.filter { $0.pathExtension == "app" })
                }
            }
        }
        guard listed else { return .unreadable }

        var names = Set<String>()
        var readable = 0
        for app in appURLs {
            let plugIns = app.appendingPathComponent("Contents/PlugIns")
            guard let appexes = try? fm.contentsOfDirectory(at: plugIns, includingPropertiesForKeys: nil) else { continue }
            for appex in appexes where appex.pathExtension == "appex" {
                let info = appex.appendingPathComponent("Contents/Info.plist")
                guard let data = try? Data(contentsOf: info),
                      let plist = try? PropertyListSerialization.propertyList(from: data, options: [], format: nil) as? [String: Any],
                      let ext = plist["NSExtension"] as? [String: Any],
                      ext["NSExtensionPointIdentifier"] as? String == "com.apple.quicklook.preview"
                else { continue }
                readable += 1
                guard let attrs = ext["NSExtensionAttributes"] as? [String: Any],
                      let types = attrs["QLSupportedContentTypes"] as? [String],
                      types.contains(where: { $0.lowercased().contains("markdown") }),
                      (plist["CFBundleIdentifier"] as? String ?? "").hasPrefix("dfoundation.spacedown") == false
                else { continue }
                names.insert(app.deletingPathExtension().lastPathComponent)
            }
        }
        // Zero readable Quick Look extensions means the sandbox hid them: say so, never "none found".
        return readable == 0 ? .unreadable : .done(names.sorted())
    }
}

// MARK: - Views

/// A line of code to take to Terminal, with its button.
struct CommandBox: View {
    let command: String
    @State private var copied = false

    var body: some View {
        HStack(spacing: 10) {
            Text(command)
                .font(.system(size: 12, design: .monospaced))
                .textSelection(.enabled)
                .lineLimit(1)
                .minimumScaleFactor(0.8)
                .padding(.horizontal, 9)
                .frame(maxWidth: .infinity, minHeight: 26, alignment: .leading)
                .background(RoundedRectangle(cornerRadius: 6).fill(Color.primary.opacity(0.06)))
            Button(copied ? "Copied" : "Copy") {
                NSPasteboard.general.clearContents()
                NSPasteboard.general.setString(command, forType: .string)
                copied = true
                DispatchQueue.main.asyncAfter(deadline: .now() + 1.6) { copied = false }
            }
            .accessibilityLabel(copied ? "Copied" : "Copy the command")
        }
    }
}

/// What to try when the preview does not come, in the order to try it.
struct PreviewHelpSheet: View {
    /// Closes the sheet; true: and shows the sample.
    let close: (Bool) -> Void
    @State private var claimants = ClaimantScan.scanning
    @State private var height: CGFloat = 430

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ScrollView(.vertical) {
                steps.padding(24).background(GeometryReader { box in
                    Color.clear.onAppear { height = box.size.height }.onChange(of: box.size.height) { height = $0 }
                })
            }
            .frame(height: min(height, max(200, (NSScreen.main?.visibleFrame.height ?? 720) - 190)))
            Divider()
            HStack {
                Button("Done") { close(false) }.keyboardShortcut(.cancelAction)
                Spacer()
                Button("Preview the sample again") { close(true) }.keyboardShortcut(.defaultAction)
            }
            .padding(.horizontal, 24).padding(.vertical, 16)
        }
        .frame(width: 480)
        .onAppear {
            DispatchQueue.global(qos: .utility).async {
                let found = Probe.markdownClaimants()
                DispatchQueue.main.async { claimants = found }
            }
        }
    }

    private var steps: some View {
        VStack(alignment: .leading, spacing: 20) {
            VStack(alignment: .leading, spacing: 3) {
                Text("No preview? Try these in order").font(.title3.weight(.semibold))
                Text("Preview the sample after each one.").foregroundColor(.secondary)
            }
            step(1, "Turn it on in System Settings", "Open Login Items & Extensions, then Quick Look, and switch Spacedown on.") {
                Button("Open System Settings") { SamplePreview.openQuickLookSettings() }
            }
            step(2, "Another app may open .md files", "macOS shows one preview for each kind of file. If another Markdown preview is on in the same list, it can win. Switch that one off.") {
                others.font(.callout)
            }
            step(3, "Reset Quick Look", "Paste this into Terminal and press Return. macOS does not let Spacedown run it for you. Finder may need a relaunch.") {
                CommandBox(command: "qlmanage -r && qlmanage -r cache")
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func step<Content: View>(_ number: Int, _ title: String, _ detail: String, @ViewBuilder content: () -> Content) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Text("\(number)")
                .font(.system(size: 12, weight: .semibold))
                .frame(width: 22, height: 22)
                .background(Circle().fill(Color.primary.opacity(0.08)))
            VStack(alignment: .leading, spacing: 4) {
                Text(title).fontWeight(.medium).padding(.top, 3)
                Text(detail).font(.callout).foregroundColor(.secondary).fixedSize(horizontal: false, vertical: true)
                content().padding(.top, 5)
            }
        }
    }

    @ViewBuilder private var others: some View {
        switch claimants {
        case .scanning:
            found("hourglass", .secondary, "Looking in your Applications folder")
        case .unreadable:
            found("lock", .secondary, "Spacedown could not read the list of your apps. Look through the Quick Look list in System Settings.")
        case .done(let names):
            VStack(alignment: .leading, spacing: 4) {
                if names.isEmpty {
                    found("checkmark.circle", .green, "No other Markdown preview in /Applications")
                } else {
                    found("exclamationmark.circle", .orange, "Found in /Applications: \(names.joined(separator: ", "))")
                }
                Text("Spacedown cannot see apps in the Applications folder of your home.").font(.caption).foregroundColor(.secondary)
            }
        }
    }

    private func found(_ symbol: String, _ color: Color, _ text: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 6) {
            Image(systemName: symbol).foregroundColor(color).accessibilityHidden(true)
            Text(text).fixedSize(horizontal: false, vertical: true)
        }
    }
}
