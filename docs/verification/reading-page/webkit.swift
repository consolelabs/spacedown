// webkit.swift: load a page in the WebKit of this Mac, off screen, and print what an expression gives.
// webkit <page.html> <width> <height> <scripts|none> <expression>   (none: the page's own scripts stay off, as in the panel)
import AppKit
import WebKit

let a = CommandLine.arguments
let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
UserDefaults.standard.setVolatileDomain(["AppleShowScrollBars": "WhenScrolling"], forName: UserDefaults.argumentDomain)
final class Loaded: NSObject, WKNavigationDelegate {
  func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
      view.evaluateJavaScript(a[5]) { value, error in
        print(error.map { "error: \($0)" } ?? "\(value ?? "null")")
        exit(error == nil ? 0 : 1)
      }
    }
  }
}
let configuration = WKWebViewConfiguration()
configuration.websiteDataStore = .nonPersistent()
configuration.defaultWebpagePreferences.allowsContentJavaScript = a[4] == "scripts"
let view = WKWebView(frame: NSRect(x: 0, y: 0, width: Double(a[2])!, height: Double(a[3])!), configuration: configuration)
let loaded = Loaded()
view.navigationDelegate = loaded
let page = URL(fileURLWithPath: a[1]).standardizedFileURL
view.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
DispatchQueue.main.asyncAfter(deadline: .now() + 20) { print("error: no page"); exit(2) }
app.run()
