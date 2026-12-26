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

    @objc func copyWithPlace(_ selection: NSPasteboard, userData: String?, error: AutoreleasingUnsafeMutablePointer<NSString>) {
        let core = (Bundle.main.builtInPlugInsURL ?? Bundle.main.bundleURL).appendingPathComponent("SpacedownQL.appex/Contents/Resources")
        Self.copy(selection, to: .general, core: core)
        if onlyForIt { DispatchQueue.main.async { NSApp.terminate(nil) } }
    }

    /// Plain text only: any other type could carry the folder of the file.
    static func copy(_ selection: NSPasteboard, to clipboard: NSPasteboard, core: URL) {
        guard let context = JSContext() else { return }
        for name in ["ql-render.js", "place.js"] {
            context.evaluateScript(try? String(contentsOf: core.appendingPathComponent(name), encoding: .utf8))
        }
        let words = [markup(selection), selection.string(forType: .string) ?? ""]
        guard let text = context.objectForKeyedSubscript("SD")?.invokeMethod("placeText", withArguments: words),
              text.isString, let quote = text.toString(), !quote.isEmpty else { return }
        clipboard.clearContents()
        clipboard.setString(quote, forType: .string)
    }

    /// The marks with the file and the lines are in the page part of the web archive.
    private static func markup(_ selection: NSPasteboard) -> String {
        guard let data = selection.data(forType: NSPasteboard.PasteboardType("com.apple.webarchive")),
              let archive = try? PropertyListSerialization.propertyList(from: data, format: nil) as? [String: Any],
              let page = archive["WebMainResource"] as? [String: Any],
              let html = page["WebResourceData"] as? Data else { return "" }
        return String(decoding: html, as: UTF8.self)
    }
}
