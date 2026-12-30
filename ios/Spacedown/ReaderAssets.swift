import Foundation
import WebKit

/// Serves the built page of web/ from the app bundle, and nothing else. The page gets the policy
/// that web/build.js writes for the website, so it can ask no other host for anything.
final class ReaderAssets: NSObject, WKURLSchemeHandler {
    static let scheme = "spacedown-reader"
    static let page = URL(string: "\(scheme)://app/index.html")!

    private static let types = [
        "html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "css": "text/css; charset=utf-8",
        "woff2": "font/woff2", "png": "image/png", "txt": "text/plain; charset=utf-8",
    ]

    private struct Policies: Decodable { let page, worker: String }

    private let root: URL
    private let policies: Policies

    /// root: the folder "Reader" that scripts/build-ios.sh puts into the app.
    init(root: URL) throws {
        self.root = root.standardizedFileURL
        policies = try JSONDecoder().decode(Policies.self, from: Data(contentsOf: root.appending(path: "policy.json")))
    }

    func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        guard let url = task.request.url, url.scheme == Self.scheme, url.host() == Self.page.host(),
              let type = Self.types[url.pathExtension], let data = try? Data(contentsOf: file(at: url)),
              let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: [
                  "Content-Type": type,
                  "Content-Length": String(data.count),
                  "Content-Security-Policy": url.lastPathComponent == "worker.js" ? policies.worker : policies.page,
                  "X-Content-Type-Options": "nosniff",
                  "Referrer-Policy": "no-referrer",
                  "Cache-Control": "no-store",
              ])
        else { return task.didFailWithError(URLError(.fileDoesNotExist)) }
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) { /* start answers at once */ }

    private func file(at url: URL) throws -> URL {
        let file = root.appending(path: url.path()).standardizedFileURL
        guard file.path().hasPrefix(root.path()) else { throw URLError(.noPermissionsToReadFile) }
        return file
    }
}
