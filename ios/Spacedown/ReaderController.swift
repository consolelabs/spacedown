import Foundation
import Observation
import WebKit

/// Holds the web view with the page of web/ and hands it the files a person opens.
@MainActor @Observable
final class ReaderController: NSObject {
    /// The name of the open document; nil: the guide is on the screen.
    private(set) var documentName: String?
    private(set) var isShown = false
    /// The paper of the page. It follows the look a person picks in the page.
    private(set) var paper: CGColor?
    var failure: String?
    /// The page asks for a file.
    var isPicking = false

    @ObservationIgnored let webView: WKWebView
    /// A tapped web, mail or phone link. The system opens it, never this web view.
    @ObservationIgnored private let openLink: (URL) -> Void
    @ObservationIgnored private var files: [ReaderFile] = []
    @ObservationIgnored private var isReady = false
    @ObservationIgnored private var reads = 0

    /// The page says "Open" with a file input. Here the picker of the app stands in for it, and
    /// files come in through the same input. The first look of the app is Paper. WebKit connects to
    /// the site of a link as soon as it is tapped, so the tap is taken before WebKit gets it.
    private static let bridgeStart = """
    try { if (!localStorage.getItem("look")) localStorage.setItem("look", "eink-paper"); } catch (e) { /* the default look */ }
    """
    private static let bridge = """
    (function () {
      const input = document.querySelector(".sd-w-file"), root = document.documentElement;
      input.click = () => webkit.messageHandlers.choose.postMessage(null);
      addEventListener("click", (e) => {
        const link = e.target.closest?.("a[href]");
        if (!link || link.getAttribute("href").startsWith("#")) return;
        e.preventDefault();
        webkit.messageHandlers.link.postMessage(link.href);
      }, true);
      const paper = () => {
        const colour = [document.body, root].map((e) => getComputedStyle(e).backgroundColor.match(/[\\d.]+/g).map(Number)).find((c) => c.length === 3);
        if (colour) webkit.messageHandlers.paper.postMessage(colour);
      };
      new MutationObserver(paper).observe(root, { attributeFilter: ["data-view", "data-sd-theme", "data-sd-appearance"] });
      matchMedia("(prefers-color-scheme: dark)").addEventListener("change", paper);
      window.spacedownOpen = (files) => {
        const list = files.map((f) => new File([f.text ?? Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0))], f.name));
        Object.defineProperty(input, "files", { value: list, configurable: true });
        input.dispatchEvent(new Event("change"));
        return new Promise((done) => {
          const look = () => root.dataset.view !== "empty" && (watch.disconnect(), done(true));
          const watch = new MutationObserver(look);
          watch.observe(root, { attributeFilter: ["data-view"] });
          look();
        });
      };
    })();
    """
    /// A second wall behind the policy of the page: WebKit itself drops every web request.
    private static let noNetwork = """
    [{"trigger":{"url-filter":"^https?:"},"action":{"type":"block"}},{"trigger":{"url-filter":"^wss?:"},"action":{"type":"block"}}]
    """

    init(assets: URL, openLink: @escaping (URL) -> Void) {
        self.openLink = openLink
        let setup = WKWebViewConfiguration()
        let handler = try? ReaderAssets(root: assets)
        if let handler { setup.setURLSchemeHandler(handler, forURLScheme: ReaderAssets.scheme) }
        for (script, time) in [(Self.bridgeStart, WKUserScriptInjectionTime.atDocumentStart), (Self.bridge, .atDocumentEnd)] {
            setup.userContentController.addUserScript(WKUserScript(source: script, injectionTime: time, forMainFrameOnly: true))
        }
        webView = WKWebView(frame: .zero, configuration: setup)
        super.init()
        for name in ["choose", "link", "paper"] { setup.userContentController.add(self, name: name) }
        webView.navigationDelegate = self
        webView.allowsLinkPreview = false // the preview would load the site
        guard handler != nil else {
            failure = "The reader is missing from this copy of the app."
            return
        }
        Task {
            // No wall, no page.
            guard let rules = try? await WKContentRuleListStore.default().compileContentRuleList(forIdentifier: "no-network", encodedContentRuleList: Self.noNetwork)
            else {
                failure = "The reader cannot start."
                return
            }
            setup.userContentController.add(rules)
            webView.load(URLRequest(url: ReaderAssets.page))
        }
    }

    /// Opens a document, with or without its pictures. Pictures alone go to the open document.
    func open(_ urls: [URL]) {
        guard !urls.isEmpty else { return }
        reads += 1
        let read = reads
        Task {
            do {
                let files = try await ReaderFile.read(urls)
                if read == reads { show(files) }
            } catch {
                if read == reads { failure = error.localizedDescription }
            }
        }
    }

    func show(_ new: [ReaderFile]) {
        if let document = new.first(where: \.isDocument) {
            files = new
            documentName = document.name
            isShown = false
        } else if documentName != nil {
            files += new
        } else {
            failure = "Open a Markdown file first, then add its pictures."
            return
        }
        if isReady { deliver(new) }
    }

    /// Back to the guide. The page is loaded anew, so nothing of the document stays in it.
    func close() {
        reads += 1
        files = []
        documentName = nil
        isShown = false
        reload()
    }

    private func reload() {
        isReady = false
        webView.load(URLRequest(url: ReaderAssets.page))
    }

    private func deliver(_ new: [ReaderFile]) {
        guard !new.isEmpty else { return }
        let list = new.map { file in
            switch file.content {
            case .text(let text): ["name": file.name, "text": text]
            case .picture(let data): ["name": file.name, "data": data.base64EncodedString()]
            }
        }
        webView.callAsyncJavaScript("return spacedownOpen(files)", arguments: ["files": list], in: nil, in: .page) { [weak self] result in
            guard let self, documentName != nil else { return }
            // A page that went away in between is loaded again and gets the files once more.
            if case .success = result { isShown = true }
        }
    }
}

extension ReaderController: WKNavigationDelegate, WKScriptMessageHandler {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        switch message.name {
        case "choose":
            isPicking = true
        case "link":
            if let url = (message.body as? String).flatMap(URL.init(string:)), ["http", "https", "mailto", "tel"].contains(url.scheme) { openLink(url) }
        case "paper":
            if let part = message.body as? [Double], part.count == 3 { paper = CGColor(srgbRed: part[0] / 255, green: part[1] / 255, blue: part[2] / 255, alpha: 1) }
        default:
            break
        }
    }

    /// The page is the only address this view ever loads.
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        action.request.url == ReaderAssets.page && action.targetFrame?.isMainFrame == true ? .allow : .cancel
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        isReady = true
        deliver(files)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        isShown = false
        reload()
    }
}
