//
//  MarkdownPreviewProvider.swift
//  SpacedownQL
//
//  Quick Look preview extension: spacebar a .md in Finder/Spotlight -> rendered preview.
//  Renders in-process with marked.js + KaTeX (NOT pandoc, which a sandboxed appex cannot
//  spawn) via JavaScriptCore, and reuses the spacedown CSS so it looks like the browser
//  preview. The same JS glue is node-tested in quick-look/test-render.js.
//

import Foundation
import QuickLookUI
import JavaScriptCore
import UniformTypeIdentifiers

/// Loads marked + katex + ql-render.js into one JSContext and turns markdown into HTML.
/// DOM-free (katex.renderToString), so it runs the same here as in node.
final class MarkdownRenderer {
    static let shared = MarkdownRenderer()
    private let ctx = JSContext()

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
        var attrs = ""
    }

    func render(_ md: String, settings: [String: Any]) -> Page {
        let fallback = Page(body: "<pre>\(escape(md))</pre>")
        guard let ctx = ctx else { return fallback }
        var cfg = settings
        cfg["surface"] = "quicklook"
        ctx.setObject(md, forKeyedSubscript: "SD_SRC" as NSString)
        ctx.setObject(cfg, forKeyedSubscript: "SD_CFG" as NSString)
        guard let out = ctx.evaluateScript("SD.render(SD_SRC, SD_CFG)")?.toDictionary(),
              let body = out["body"] as? String, !body.isEmpty else { return fallback }
        return Page(body: body,
                    css: out["css"] as? String ?? "",
                    chrome: out["chrome"] as? String ?? "",
                    attrs: out["attrs"] as? String ?? "")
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
/// as text. The panel does load web pictures and does not hold to the page CSP (seen live on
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
        if let name = name, isWebAddress(parts[name + 1]) {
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

/// Whether a browser would leave the document's own place for this `src`: any scheme but
/// `data:`, or two slashes. Read as the URL parser reads it: tabs and line ends count nowhere,
/// spaces and control characters not at the start, and a backslash is a slash.
private func isWebAddress(_ value: Data) -> Bool {
    let address = value.lazy.filter { ![0x09, 0x0A, 0x0D].contains($0) }.drop { $0 <= 0x20 }
    let slashes: [UInt8] = [UInt8(ascii: "/"), UInt8(ascii: "\\")]
    let start = Array(address.prefix(2))
    if start.count == 2, start.allSatisfy(slashes.contains) { return true }
    let ends = slashes + [UInt8(ascii: ":"), UInt8(ascii: "?"), UInt8(ascii: "#")]
    let head = Array(address.prefix { !ends.contains($0) })
    guard address.dropFirst(head.count).first == UInt8(ascii: ":") else { return false }
    return String(decoding: head, as: UTF8.self).lowercased() != "data"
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

/// Rewrite local `<img src>` to `data:` URIs, resolving relative paths against the
/// document's own directory. Quick Look hands the panel raw HTML with no base URL, so a
/// relative src otherwise resolves against nothing and draws a broken placeholder. An
/// address that is not local is left for withoutWebPictures.
/// This runs after SD.sanitize, so the pattern takes a tag only in the one shape the
/// sanitizer writes (a space, the name, a double-quoted value, repeated): src= inside
/// another attribute's text never matches.
func inlineLocalImages(_ html: String, relativeTo docURL: URL) -> String {
    guard html.contains("<img"),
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
        guard !raw.isEmpty, !raw.contains("://"), !raw.hasPrefix("data:"), !raw.hasPrefix("#") else { continue }
        let path = raw.removingPercentEncoding ?? raw
        let url = path.hasPrefix("/") ? URL(fileURLWithPath: path) : URL(fileURLWithPath: path, relativeTo: dir)
        guard let mime = imageMIME[url.pathExtension.lowercased()] else { continue }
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

/// Wrap rendered body + shared CSS into a self-contained HTML page.
func buildPreviewHTML(_ md: String, fileURL: URL? = nil,
                      settings: [String: Any] = SpacedownSettings.stored()) -> Data {
    let page = MarkdownRenderer.shared.render(md, settings: settings)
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
    </head><body>\(page.chrome)\(body)</body></html>
    """
    return Data(html.utf8)
}

// QLPreviewingController conformance is load-bearing: Quick Look's host checks the
// principal object for it and rejects the extension without it (Apple's data-based
// sample declares both). QLIsDataBasedPreview must also be true in Info.plist.
class MarkdownPreviewProvider: QLPreviewProvider, QLPreviewingController {
    func providePreview(for request: QLFilePreviewRequest) async throws -> QLPreviewReply {
        let md = (try? String(contentsOf: request.fileURL, encoding: .utf8)) ?? ""
        let data = buildPreviewHTML(md, fileURL: request.fileURL)
        NSLog("SpacedownQL: rendered %@ -> %d bytes HTML",
              request.fileURL.lastPathComponent, data.count)
        return QLPreviewReply(dataOfContentType: .html,
                              contentSize: CGSize(width: 820, height: 1040)) { _ in
            data
        }
    }
}
