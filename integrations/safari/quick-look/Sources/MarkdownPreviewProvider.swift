//
//  MarkdownPreviewProvider.swift
//  SpacedownQL
//
//  Quick Look preview extension: spacebar a .md in Finder/Spotlight -> rendered preview.
//  Renders in-process with marked.js + KaTeX (NOT pandoc, which a sandboxed appex cannot
//  spawn) via JavaScriptCore, and reuses the spacedown CSS so it looks like the browser
//  preview. The same JS glue is node-tested in quick-look/test-render.js.
//

import CryptoKit
import Foundation
import QuickLookUI
import JavaScriptCore
import Security
import UniformTypeIdentifiers

/// Loads marked + katex + ql-render.js into one JSContext and turns markdown into HTML.
/// DOM-free (katex.renderToString), so it runs the same here as in node.
final class MarkdownRenderer {
    static let shared = MarkdownRenderer()
    private let ctx = JSContext()
    /// Two previews can render at once, and the inputs below are globals of one context.
    private let lock = NSLock()

    private init() {
        guard let ctx = ctx else { return }
        ctx.exceptionHandler = { _, exc in
            NSLog("SpacedownQL JS error: \(String(describing: exc))")
        }
        let bundle = Bundle(for: MarkdownRenderer.self)
        // load-order.txt is the one list every host loads (node: load-core.js; CLI:
        // osascript): vendor libraries, highlight before ql-render (it reads global.hljs
        // at parse time), then ql-render, then the plug-ins that register with SD.
        guard let list = bundle.url(forResource: "load-order", withExtension: "txt"),
              let order = try? String(contentsOf: list, encoding: .utf8) else {
            NSLog("SpacedownQL: missing resource load-order.txt")
            return
        }
        for line in order.split(separator: "\n") {
            let file = line.trimmingCharacters(in: .whitespaces)
            guard file.hasSuffix(".js"), !file.hasPrefix("#") else { continue }
            loadScript(ctx, bundle, String(file.dropLast(3)), "js", nil)
        }
        // The engine of the diagrams, unpacked only when a document has one (diagrams.js).
        let engine: @convention(block) (String) -> String? = { name in
            guard let url = bundle.url(forResource: name, withExtension: "lzma"),
                  let packed = NSData(contentsOf: url),
                  let text = try? packed.decompressed(using: .lzma) else { return nil }
            return String(data: text as Data, encoding: .utf8)
        }
        ctx.setObject(engine, forKeyedSubscript: "SD_ENGINE" as NSString)
    }

    private func loadScript(_ ctx: JSContext, _ b: Bundle, _ name: String, _ ext: String, _ sub: String?) {
        guard let url = b.url(forResource: name, withExtension: ext, subdirectory: sub),
              let js = try? String(contentsOf: url, encoding: .utf8) else {
            NSLog("SpacedownQL: missing resource \(sub ?? "")/\(name).\(ext)")
            return
        }
        ctx.evaluateScript(js)
    }

    /// The page parts SD.render returns (docs/contract-r1.md). Falls back to escaped
    /// plain text with no chrome when the core is missing or fails.
    struct Page {
        var body: String
        var css = ""
        var chrome = ""
        var top = ""
        var attrs = ""
        /// The window height the core wishes for in points, 0 for none.
        var height = 0
        /// What to remember for this document as JSON, "" for nothing.
        var memory = ""
        var markChanges = true
    }

    /// The core asks this once per document, with every `<img src>`: can each be shown, or why not?
    typealias PictureStates = @convention(block) ([String]) -> [String: [String: Any]]

    func render(_ md: String, settings: [String: Any], facts: [String: Any] = [:],
                pictures: PictureStates? = nil) -> Page {
        let fallback = Page(body: "<pre>\(escape(md))</pre>")
        guard let ctx = ctx else { return fallback }
        var cfg = settings
        cfg["surface"] = "quicklook"
        lock.lock()
        defer { lock.unlock() }
        ctx.setObject(md, forKeyedSubscript: "SD_SRC" as NSString)
        ctx.setObject(cfg, forKeyedSubscript: "SD_CFG" as NSString)
        ctx.setObject(facts, forKeyedSubscript: "SD_FACTS" as NSString)
        if let pictures = pictures {
            ctx.objectForKeyedSubscript("SD_FACTS")?.setObject(pictures, forKeyedSubscript: "pictures" as NSString)
        }
        guard let out = ctx.evaluateScript("SD.render(SD_SRC, SD_CFG, SD_FACTS)")?.toDictionary(),
              let body = out["body"] as? String, !body.isEmpty else { return fallback }
        return Page(body: body,
                    css: out["css"] as? String ?? "",
                    chrome: out["chrome"] as? String ?? "",
                    top: out["top"] as? String ?? "",
                    attrs: out["attrs"] as? String ?? "",
                    height: out["height"] as? Int ?? 0,
                    memory: out["memory"] as? String ?? "",
                    markChanges: (out["config"] as? [String: Any])?["markChanges"] as? Bool ?? true)
    }

    /// Shared CSS for the page head: KaTeX stylesheet + the spacedown VS Code look.
    func headCSS() -> String {
        let b = Bundle(for: MarkdownRenderer.self)
        var head = ""
        if let k = b.url(forResource: "katex.min", withExtension: "css"),
           let css = try? String(contentsOf: k, encoding: .utf8) {
            head += "<style>\(css)</style>\n"
        }
        // md-style.html is the build-copied assets/vscode-preview-head.html (already a <style>).
        if let m = b.url(forResource: "md-style", withExtension: "html"),
           let style = try? String(contentsOf: m, encoding: .utf8) {
            head += style + "\n"
        }
        // Syntax colors, between the base look and the reading skin so the skin still
        // owns code font and size.
        if let h = b.url(forResource: "hljs-theme", withExtension: "css"),
           let css = try? String(contentsOf: h, encoding: .utf8) {
            head += "<style>\(css)</style>\n"
        }
        // Quick Look reading skin, injected last so it overrides the VS Code look:
        // serif body, larger type, a prose column. The panel cannot be zoomed and
        // is read at arm's length, so it wants book typography, not editor typography.
        // QL-only; the browser preview keeps the upstream VS Code look.
        if let r = b.url(forResource: "ql-reading", withExtension: "css"),
           let css = try? String(contentsOf: r, encoding: .utf8) {
            head += "<style>\(css)</style>\n"
        }
        // Settings CSS (theme, appearance), keyed off the <html> attributes SD.render sets.
        if let s = b.url(forResource: "ql-settings", withExtension: "css"),
           let css = try? String(contentsOf: s, encoding: .utf8) {
            head += "<style>\(css)</style>\n"
        }
        return head
    }

    private func escape(_ s: String) -> String {
        s.replacingOccurrences(of: "&", with: "&amp;")
         .replacingOccurrences(of: "<", with: "&lt;")
         .replacingOccurrences(of: ">", with: "&gt;")
    }
}

/// Take every picture that is not local or `data:` out of the page and put its address there
/// as text. The core draws a box for a web picture (`pictureStates`), so this is the net under
/// it: it catches what has no state, whatever a plug-in does. The panel does load web pictures and does not hold to the page CSP (seen live on
/// macOS 27.2.1), so without this the sender of a document learns when it is opened.
/// It works on bytes: in a Swift String a joining character can hide a `<` or a `/`. A tag has
/// the one shape SD.sanitize writes, ` name="value"` repeated, with no quote, `<` or `>` in a
/// value, so split at the quotes every second part is a value.
func withoutWebPictures(_ html: String) -> String {
    let page = Data(html.utf8), open = Data("<img ".utf8), src = Data(" src=".utf8)
    var out = Data(), done = page.startIndex
    while let tag = page.range(of: open, in: done..<page.endIndex),
          let close = page[tag.upperBound...].firstIndex(of: UInt8(ascii: ">")) {
        let parts = page[(tag.upperBound - 1)..<close].split(separator: UInt8(ascii: "\""), omittingEmptySubsequences: false)
        let name = stride(from: 0, to: parts.count - 1, by: 2).first { parts[$0] == src }
        out += page[done..<tag.lowerBound]
        if let name = name, let scheme = addressScheme(parts[name + 1]), scheme != "data" {
            // The value is escaped already, and as text it needs no more than that.
            out += Data("<small style=\"overflow-wrap:anywhere\">".utf8) + parts[name + 1] + Data("</small>".utf8)
        } else {
            out += page[tag.lowerBound...close]
        }
        done = page.index(after: close)
    }
    out += page[done...]
    return String(decoding: out, as: UTF8.self)
}

/// The scheme with which a browser leaves the document's own place for this `src`, "//" for two
/// slashes, nil for a place beside the document. Read as the URL parser reads it: tabs and line
/// ends count nowhere, spaces and control characters not at the start, a backslash is a slash.
private func addressScheme(_ value: Data) -> String? {
    let address = value.lazy.filter { ![0x09, 0x0A, 0x0D].contains($0) }.drop { $0 <= 0x20 }
    let slashes: [UInt8] = [UInt8(ascii: "/"), UInt8(ascii: "\\")]
    let start = Array(address.prefix(2))
    if start.count == 2, start.allSatisfy(slashes.contains) { return "//" }
    let ends = slashes + [UInt8(ascii: ":"), UInt8(ascii: "?"), UInt8(ascii: "#")]
    let head = Array(address.prefix { !ends.contains($0) })
    guard address.dropFirst(head.count).first == UInt8(ascii: ":") else { return nil }
    return String(decoding: head, as: UTF8.self).lowercased()
}

/// An attribute value as the sanitizer escaped it, back to the text it stands for.
private func unescapeAttribute(_ s: String) -> String {
    s.replacingOccurrences(of: "&#39;", with: "'")
     .replacingOccurrences(of: "&quot;", with: "\"")
     .replacingOccurrences(of: "&lt;", with: "<")
     .replacingOccurrences(of: "&gt;", with: ">")
     .replacingOccurrences(of: "&amp;", with: "&")
}

private let imageMIME: [String: String] = [
    "png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg", "gif": "image/gif",
    "webp": "image/webp", "svg": "image/svg+xml", "avif": "image/avif",
    "heic": "image/heic", "bmp": "image/bmp", "tiff": "image/tiff", "tif": "image/tiff",
]

/// Total bytes of image data allowed into one preview, and the per-image cap. The page
/// is built in memory and handed to Quick Look whole, so an image-heavy document must
/// not turn a spacebar tap into a 200 MB string.
private let imageBudget = 24 * 1024 * 1024
private let imageMaxSingle = 8 * 1024 * 1024

/// The file and MIME type a local `<img src>` names, or nil for an address, a fragment or a
/// type the panel does not show.
private func localPicture(_ raw: String, in dir: URL) -> (url: URL, mime: String)? {
    guard !raw.isEmpty, !raw.contains("://"), !raw.hasPrefix("data:"), !raw.hasPrefix("#") else { return nil }
    let path = raw.removingPercentEncoding ?? raw
    let url = path.hasPrefix("/") ? URL(fileURLWithPath: path) : URL(fileURLWithPath: path, relativeTo: dir)
    guard let mime = imageMIME[url.pathExtension.lowercased()] else { return nil }
    return (url, mime)
}

/// Why each picture of a document can or cannot be shown (`page.pictures` in the core,
/// docs/contract-r1.md). The addresses come with their entities decoded. It reads no picture.
/// Same order and budget as inlineLocalImages, so the two agree on which pictures fit.
func pictureStates(_ sources: [String], relativeTo docURL: URL) -> [String: [String: Any]] {
    let dir = docURL.deletingLastPathComponent()
    var out: [String: [String: Any]] = [:]
    var spent = 0
    func tell(_ raw: String, _ state: String, _ bytes: Int = 0) {
        // The same picture twice, and only one fits: say it is too large.
        if out[raw]?["state"] as? String == "too-large" { return }
        out[raw] = ["state": state, "bytes": bytes]
    }
    for raw in sources.reversed() {
        switch addressScheme(Data(raw.utf8)) {
        case "data": tell(raw, "ok"); continue
        case "http", "https", "//": tell(raw, "web"); continue
        default: break
        }
        guard let picture = localPicture(raw, in: dir) else { tell(raw, "unsupported"); continue }
        // O_NONBLOCK: a pipe with the name of a picture must not hold the preview.
        let file = open(picture.url.standardizedFileURL.path, O_RDONLY | O_NONBLOCK)
        guard file >= 0 else {
            tell(raw, errno == ENOENT || errno == ENOTDIR ? "missing" : "denied")
            continue
        }
        var info = stat()
        let isFile = fstat(file, &info) == 0 && (info.st_mode & S_IFMT) == S_IFREG
        close(file)
        guard isFile else { tell(raw, "unsupported"); continue }
        let bytes = Int(info.st_size)
        guard bytes <= imageMaxSingle, spent + bytes <= imageBudget else { tell(raw, "too-large", bytes); continue }
        spent += bytes
        tell(raw, "ok", bytes)
    }
    return out
}

/// True when this extension may read the document and nothing beside it: the App Store version is
/// signed without the read-only right for the home folder (scripts/release.sh --mas). Asked of the
/// signature that runs, so no build setting can say something else.
func readsOnlyTheDocument(_ right: (String) -> Any? = ownRight) -> Bool {
    right("com.apple.security.app-sandbox") as? Bool == true
        && right("com.apple.security.temporary-exception.files.home-relative-path.read-only") == nil
}

func ownRight(_ name: String) -> Any? {
    SecTaskCreateFromSelf(nil).flatMap { SecTaskCopyValueForEntitlement($0, name as CFString, nil) }
}

/// What the core remembers about the documents opened last, in the extension's own caches
/// folder (the App Group is read-only here). One small file per document, so two previews at
/// once never write the same list; each write replaces its file whole. The name is two hashes,
/// of the path and of the file itself (number and birth date), so a moved or renamed document
/// keeps its memory and nobody can read a name there. macOS may empty the folder: then every
/// document is a first open again. Every failure is silent for the same reason.
struct DocumentMemory {
    static let limit = 500
    private static let maxBytes = 1024 * 1024
    var folder = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first?
        .appendingPathComponent("document-memory", isDirectory: true)

    func read(_ document: URL) -> String? {
        let name = Name(document)
        let known = files()
        // The same file at the same place, then the place, then the file at another place.
        let match = known.first { $0.lastPathComponent == name.full }
            ?? Self.newestFirst(known.filter(name.samePlace)).first
            ?? Self.newestFirst(known.filter(name.sameFile)).first
        guard let match = match, let data = try? Data(contentsOf: match), data.count <= Self.maxBytes else { return nil }
        return String(data: data, encoding: .utf8)
    }

    func write(_ json: String, for document: URL) {
        let data = Data(json.utf8), name = Name(document), fm = FileManager.default
        guard let folder = folder else { return }
        try? fm.createDirectory(at: folder, withIntermediateDirectories: true)
        // Too large to keep: then the old memory goes too, it is about a text that is gone.
        let fits = data.count <= Self.maxBytes
        if fits, (try? data.write(to: folder.appendingPathComponent(name.full), options: .atomic)) == nil { return }
        // Older names of the same document: another file at this place, or this file elsewhere.
        for old in files() where (!fits || old.lastPathComponent != name.full) && (name.samePlace(old) || name.sameFile(old)) {
            try? fm.removeItem(at: old)
        }
        // The file just written stays, also when a wrong clock has dated the others ahead of it.
        let others = files().filter { $0.lastPathComponent != name.full }
        guard others.count >= Self.limit else { return }
        for old in Self.newestFirst(others).dropFirst(Self.limit - 1) { try? fm.removeItem(at: old) }
    }

    /// Forget every document (the reader turned "Mark what changed" off).
    func clear() {
        if let folder = folder { try? FileManager.default.removeItem(at: folder) }
    }

    private func files() -> [URL] {
        guard let folder = folder else { return [] }
        return ((try? FileManager.default.contentsOfDirectory(
            at: folder, includingPropertiesForKeys: [.contentModificationDateKey])) ?? [])
            .filter { $0.pathExtension == "json" }
    }

    private static func newestFirst(_ urls: [URL]) -> [URL] {
        urls.map { ($0, (try? $0.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate ?? .distantPast) }
            .sorted { $0.1 > $1.1 }.map { $0.0 }
    }

    /// `<hash of the path>-<hash of the file>.json`
    private struct Name {
        let place: String
        let file: String
        var full: String { place + file }

        init(_ document: URL) {
            func hash(_ s: String) -> String {
                SHA256.hash(data: Data(s.utf8)).prefix(16).map { String(format: "%02x", $0) }.joined()
            }
            let path = document.standardizedFileURL.path
            place = hash(path) + "-"
            var info = stat()
            let found = stat(path, &info) == 0
            let born = info.st_birthtimespec
            file = (found ? hash("\(info.st_ino) \(born.tv_sec) \(born.tv_nsec)") : "none") + ".json"
        }

        func samePlace(_ url: URL) -> Bool { url.lastPathComponent.hasPrefix(place) }
        func sameFile(_ url: URL) -> Bool { file != "none.json" && url.lastPathComponent.hasSuffix(file) }
    }
}

/// Rewrite local `<img src>` to `data:` URIs, resolving relative paths against the
/// document's own directory. Quick Look hands the panel raw HTML with no base URL, so a
/// relative src otherwise resolves against nothing and draws a broken placeholder. An
/// address that is not local is left for withoutWebPictures.
/// This runs after SD.sanitize, so the pattern takes a tag only in the one shape the
/// sanitizer writes (a space, the name, a double-quoted value, repeated): src= inside
/// another attribute's text never matches.
func inlineLocalImages(_ html: String, relativeTo docURL: URL) -> String {
    // Looked for as bytes: in a String of 0.5 MB the same question takes 17 ms.
    guard Data(html.utf8).range(of: Data("<img".utf8)) != nil,
          let re = try? NSRegularExpression(pattern: "<img(?: [a-z-]+=\"[^\"]*\")*? src=\"([^\"]*)\"") else { return html }
    let dir = docURL.deletingLastPathComponent()
    var out = html
    var spent = 0
    var inlined = 0
    let matches = re.matches(in: html, range: NSRange(html.startIndex..., in: html))
    // Reverse: replacing from the end keeps the earlier ranges valid.
    for m in matches.reversed() {
        guard let srcRange = Range(m.range(at: 1), in: html) else { continue }
        let raw = unescapeAttribute(String(html[srcRange]))
        guard let (url, mime) = localPicture(raw, in: dir) else { continue }
        guard let data = try? Data(contentsOf: url.standardizedFileURL) else {
            // Almost always a sandbox denial on a sibling file, which reads in the
            // panel as a broken image with no other clue. Say so in the log.
            NSLog("SpacedownQL: cannot read image %@", url.path)
            continue
        }
        guard data.count <= imageMaxSingle, spent + data.count <= imageBudget else { continue }
        spent += data.count
        let uri = "data:\(mime);base64,\(data.base64EncodedString())"
        if let r = Range(m.range(at: 1), in: out) { out.replaceSubrange(r, with: uri) }
        inlined += 1
    }
    NSLog("SpacedownQL: inlined %d/%d images, %d bytes", inlined, matches.count, spent)
    return out
}

/// Wrap rendered body + shared CSS into a self-contained HTML page. `height` is the window
/// height the core wishes for, 0 for none. With no `memory`, nothing is remembered or forgotten.
func buildPreviewHTML(_ md: String, fileURL: URL? = nil, memory: DocumentMemory? = nil,
                      settings: [String: Any] = SpacedownSettings.stored()) -> (html: Data, height: Int) {
    // Every check of the app has a new sample; remembered, they would push out real documents.
    let memory = fileURL.map(SpacedownSettings.isCheckSample) == true ? nil : memory
    var facts: [String: Any] = ["now": Date().timeIntervalSince1970 * 1000]
    var pictures: MarkdownRenderer.PictureStates?
    if let fileURL = fileURL {
        // The core gets no path, only what follows from it. The name goes into the line marks.
        facts["name"] = fileURL.lastPathComponent
        facts["documentOnly"] = readsOnlyTheDocument()
        // The date of the document itself, when a link leads to it.
        let about = try? FileManager.default.attributesOfItem(atPath: fileURL.resolvingSymlinksInPath().path)
        if let changed = about?[.modificationDate] as? Date { facts["modified"] = changed.timeIntervalSince1970 * 1000 }
        if let known = memory?.read(fileURL) { facts["memory"] = known }
        pictures = { pictureStates($0, relativeTo: fileURL) }
    }
    let page = MarkdownRenderer.shared.render(md, settings: settings, facts: facts, pictures: pictures)
    if let memory = memory, let fileURL = fileURL {
        if !page.markChanges {
            memory.clear()
        } else if !page.memory.isEmpty {
            memory.write(page.memory, for: fileURL)
        }
    }
    var body = page.body
    if let fileURL = fileURL { body = inlineLocalImages(body, relativeTo: fileURL) }
    body = withoutWebPictures(body)
    var head = MarkdownRenderer.shared.headCSS()
    if !page.css.isEmpty { head += "<style>\(page.css)</style>\n" }
    let html = """
    <!doctype html>
    <html lang="en" \(page.attrs)><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <!-- The Quick Look panel runs inline scripts and does not enforce this CSP (checked
         live on macOS 27.2), so the render core strips scripts, event handlers and
         script URLs from the document itself (SD.sanitize); this CSP is a second layer
         for any engine that does enforce it. Styles are inline and local images arrive
         as data: URIs (inlineLocalImages), and web pictures are taken out
         (withoutWebPictures), so nothing asks the network. Fonts (KaTeX, iA Writer) are
         base64 data: URIs in those same stylesheets; font-src data: lets them load and
         still reaches nothing off the machine. -->
    <meta http-equiv="Content-Security-Policy"
          content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:">
    <!-- Panel reset FIRST: it is the floor the stylesheets build on. Last place it
         beat ql-reading.css's centered column and outdented the whole page. -->
    <style>body { margin: 0; padding: 16px 22px; }</style>
    \(head)
    </head><body>\(page.chrome)\(page.top)\(body)</body></html>
    """
    return (Data(html.utf8), page.height)
}

/// The height of the preview window: as before without a wish, and never more than the screen
/// holds. The panel adds a title bar and a frame, about 44 points.
func previewHeight(wished: Int, screen: Double?) -> Double {
    guard wished > 0 else { return 1040 }
    guard let screen = screen else { return Double(wished) }
    return min(Double(wished), max(320, screen - 44))
}

/// The text of a document, nil when it cannot be read. For the endings this app declares itself it
/// throws instead, and macOS shows the icon of the file: .mdx is also the ending of MDict
/// dictionaries, which can be very large, so a zero byte near the start is looked for first.
func documentText(_ url: URL) throws -> String? {
    guard ["mdx", "mdown", "mkd"].contains(url.pathExtension.lowercased()) else {
        return try? String(contentsOf: url, encoding: .utf8)
    }
    let file = try FileHandle(forReadingFrom: url)
    defer { try? file.close() }
    if try file.read(upToCount: 4096)?.contains(0) == true { throw CocoaError(.fileReadCorruptFile) }
    return try String(contentsOf: url, encoding: .utf8)
}

// QLPreviewingController conformance is load-bearing: Quick Look's host checks the
// principal object for it and rejects the extension without it (Apple's data-based
// sample declares both). QLIsDataBasedPreview must also be true in Info.plist.
class MarkdownPreviewProvider: QLPreviewProvider, QLPreviewingController {
    func providePreview(for request: QLFilePreviewRequest) async throws -> QLPreviewReply {
        let md = try documentText(request.fileURL)
        // A document that could not be read must not replace what is remembered about it.
        let (data, wished) = buildPreviewHTML(md ?? "", fileURL: request.fileURL,
                                              memory: md == nil ? nil : DocumentMemory())
        NSLog("SpacedownQL: rendered %@ -> %d bytes HTML",
              request.fileURL.lastPathComponent, data.count)
        let screen = wished > 0 ? await MainActor.run { (NSScreen.main?.visibleFrame.height).map { Double($0) } } : nil
        let height = previewHeight(wished: wished, screen: screen)
        Self.tellPreviewDrawn()
        return QLPreviewReply(dataOfContentType: .html,
                              contentSize: CGSize(width: 820, height: height)) { _ in
            data
        }
    }

    /// Tells the app that this extension answered, so its settings can say who opens your
    /// documents. A Darwin notification carries a name and nothing else.
    private static func tellPreviewDrawn() {
        CFNotificationCenterPostNotification(CFNotificationCenterGetDarwinNotifyCenter(),
            CFNotificationName(SpacedownSettings.previewDrawnNotification as CFString), nil, nil, true)
    }
}
