//
//  SpacedownSettings.swift
//  Shared by the app (writes) and the Quick Look extension (reads).
//
//  One store: the App Group defaults suite below. Keys, types and defaults mirror
//  SD.DEFAULTS in quick-look/Resources/ql-render.js; test-contract.js fails when the
//  two drift. Contract: docs/contract-r1.md.
//

import Foundation

enum SpacedownSettings {
    /// App Group id in the macOS team-prefixed form, so no provisioning profile entry is
    /// needed. Also named in both targets' entitlements and in scripts/sd-settings. A Debug
    /// build uses its own group (build-safari.sh signs it with the .dev id), so a test build
    /// never reads or writes the installed release's settings.
    #if DEBUG
    static let suiteName = "W777S7V8TN.dfoundation.spacedown.dev"
    #else
    static let suiteName = "W777S7V8TN.dfoundation.spacedown"
    #endif

    /// Darwin notification the Quick Look extension posts each time it has drawn a preview, so
    /// the app can tell that Spacedown answers. The name starts with the App Group id, which is
    /// what the sandbox asks for.
    static let previewDrawnNotification = suiteName + ".previewDrawn"

    /// The app checks who draws previews with a small sample, `spacedown-check-<id>.md` in its
    /// temporary folder. The extension remembers nothing about it.
    static let checkSamplePrefix = "spacedown-check-"

    /// Name and folder must both match: a document of the reader with such a name is a document.
    static func isCheckSample(_ file: URL) -> Bool {
        guard file.lastPathComponent.hasPrefix(checkSamplePrefix), file.pathExtension == "md" else { return false }
        func path(_ folder: URL) -> String { folder.resolvingSymlinksInPath().path }
        let folder = path(file.deletingLastPathComponent())
        // In the sandbox the app and the extension each have their own temporary folder, so the
        // extension knows that of the app by its container. The app id is the group id without the team.
        let app = suiteName.drop { $0 != "." }.dropFirst()
        return folder.hasSuffix("/Library/Containers/\(app)/Data/tmp") || folder == path(FileManager.default.temporaryDirectory)
    }

    /// Every key with its default. The render core validates values and fills gaps, so
    /// the extension passes only what the user set (see `stored`).
    static let defaults: [String: Any] = [
        "theme": "ia",
        "appearance": "system",
        "textSize": 18,
        "outlineDefault": "auto",
        "xrayEnabled": false,
        "xrayDashes": true,
        "xrayLongSentences": true,
        "xraySentenceWords": 25,
        "xrayFillers": true,
        "xrayFillerWords": ["very", "really", "just", "actually", "basically", "simply", "quite", "rather", "somewhat", "literally", "obviously", "clearly", "of course", "in order to"],
        "xrayTicketIds": true,
        "topLine": true,
        "outlineInPreview": true,
        "markChanges": true,
        "explainWords": true,
        "wideTables": true,
        "tableBars": true,
        "wrapCode": true,
        "fitWindow": true,
        "resumeReading": true,
    ]

    /// The keys of the Reading tab. "Restore defaults" there clears exactly these.
    static let readingKeys = ["topLine", "outlineInPreview", "markChanges", "explainWords", "wideTables",
                              "tableBars", "wrapCode", "fitWindow", "resumeReading"]

    /// The shared suite. Falls back to the process's own defaults when the App Group is
    /// not granted (an adhoc build), so a reader then sees no stored values.
    static var store: UserDefaults {
        UserDefaults(suiteName: suiteName) ?? .standard
    }

    /// The known keys that hold a value in `store`, unvalidated.
    static func stored(in store: UserDefaults = store) -> [String: Any] {
        var out: [String: Any] = [:]
        for key in defaults.keys {
            if let value = store.object(forKey: key) { out[key] = value }
        }
        return out
    }
}
