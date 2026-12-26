//
//  PlaceService.swift
//  SpacedownDrop
//
//  "Copy with place" in the Services menu of macOS: the words selected in the preview go to the
//  clipboard as a quote with the file and the lines. NSServices in Info.plist names the entry and
//  the method. The text itself is made by SD.placeText (place.js), the same as in the browser page.
//

import Cocoa
import JavaScriptCore

final class PlaceService: NSObject {
    static let shared = PlaceService()
    private(set) var onlyForIt = false

    /// macOS started the app for the Service: it shows no window, does not come to the front, and
    /// quits after the copy. The window of the storyboard is already there.
    func startedForIt() {
        onlyForIt = true
        NSApp.setActivationPolicy(.prohibited)
        NSApp.windows.forEach { $0.orderOut(nil) }
    }

    /// Called before a window shows, so no window is ever without Dock icon and menu bar.
    func openedByPerson() {
        onlyForIt = false
        NSApp.setActivationPolicy(.regular)
        NSApp.activate(ignoringOtherApps: true)
    }

    /// The word that a person opened the app can come just after the copy, so the end waits for it.
    static let lastWait = 0.5

    @objc func copyWithPlace(_ selection: NSPasteboard, userData: String?, error: AutoreleasingUnsafeMutablePointer<NSString>) {
        let core = (Bundle.main.builtInPlugInsURL ?? Bundle.main.bundleURL).appendingPathComponent("SpacedownQL.appex/Contents/Resources")
        Self.copy(selection, to: .general, core: core)
        guard onlyForIt else { return }
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.lastWait) { [self] in if onlyForIt { NSApp.terminate(nil) } }
    }

    /// Plain text only: any other type could carry the folder of the file.
    static func copy(_ selection: NSPasteboard, to clipboard: NSPasteboard, core: URL) {
        guard let context = JSContext() else { return }
        for name in ["ql-render.js", "place.js"] {
            context.evaluateScript(try? String(contentsOf: core.appendingPathComponent(name), encoding: .utf8))
        }
        // Web pages fill the old name of the plain text only, and leave the new one empty.
        let plain = [.string, NSPasteboard.PasteboardType("NSStringPboardType")].compactMap { selection.string(forType: $0) }
        let words = [markup(selection), plain.first { !$0.isEmpty } ?? ""]
        guard let text = context.objectForKeyedSubscript("SD")?.invokeMethod("placeText", withArguments: words),
              text.isString, let quote = text.toString(), !quote.isEmpty else { return }
        clipboard.clearContents()
        clipboard.setString(quote, forType: .string)
    }

    /// The marks with the file and the lines are in the page part of the web archive. All of a document
    /// at the limit of the marks came to 8 MB at most (nothing but tables); what is larger is not ours.
    static let largest = 10_000_000
    private static func markup(_ selection: NSPasteboard) -> String {
        guard let data = selection.data(forType: NSPasteboard.PasteboardType("com.apple.webarchive")), data.count <= largest,
              let archive = try? PropertyListSerialization.propertyList(from: data, format: nil) as? [String: Any],
              let page = archive["WebMainResource"] as? [String: Any],
              let html = page["WebResourceData"] as? Data else { return "" }
        return String(decoding: html, as: UTF8.self)
    }
}
