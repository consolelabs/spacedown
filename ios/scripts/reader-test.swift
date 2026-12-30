// The reader of the iOS app, compiled for macOS by build-ios.sh.
//   reader-test files          how files are read and decoded: no web view
//   reader-test page <folder>  the real page through ReaderController, in a web view without a window
import Foundation
import WebKit

@MainActor var failed = 0
@MainActor func check(_ name: String, _ good: Bool) {
    print(good ? "ok   " : "FAIL ", name)
    if !good { failed += 1 }
}

@main struct ReaderTest {
    @MainActor static func main() async throws {
        let words = CommandLine.arguments
        if words.count == 2, words[1] == "files" { try files() } else if words.count == 3, words[1] == "page" { try await page(URL(fileURLWithPath: words[2])) } else { exit(2) }
        print("reader-test \(words[1]): \(failed) failed")
        exit(failed == 0 ? 0 : 1)
    }

    @MainActor static func files() throws {
        let folder = FileManager.default.temporaryDirectory.appending(path: "reader-test-\(UUID().uuidString)")
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: folder) }
        func read(_ name: String, _ data: Data) throws -> ReaderFile {
            let file = folder.appending(path: name)
            try data.write(to: file)
            return try ReaderFile.read(file)
        }
        func text(_ data: Data) -> String? { ReaderFile.decode(data) }
        func refuses(_ name: String, _ data: Data) -> Bool { do { _ = try read(name, data); return false } catch { return error is ReaderFile.Failure } }

        let words = "# Định hướng 2027\n"
        check("UTF-8", text(Data(words.utf8)) == words)
        check("UTF-16 with its mark", text(Data([0xFF, 0xFE]) + words.data(using: .utf16LittleEndian)!) == words && text(Data([0xFE, 0xFF]) + words.data(using: .utf16BigEndian)!) == words)
        check("Windows-1252", text(Data([0x63, 0x61, 0x66, 0xE9, 0x20, 0x80])) == "café €")
        check("a byte that Windows-1252 has not", text(Data([0x61, 0x81, 0xE9])) != nil)
        for name in ["a.md", "a.mdx", "a.markdown", "a.txt", "no-ending"] {
            check("a document: \(name)", try read(name, Data(words.utf8)).isDocument)
        }
        check("a picture is no document", try !read("bay.PNG", Data([0x89, 0x50, 0])).isDocument)
        check("binary is refused", refuses("b.md", Data([1, 0, 2])))
        check("20 MB pass, one byte more is refused", try read("c.md", Data(repeating: 97, count: ReaderFile.limit)).isDocument && refuses("d.md", Data(repeating: 97, count: ReaderFile.limit + 1)))
        do { _ = try ReaderFile.read(folder); check("a folder is refused", false) } catch { check("a folder is refused", true) }
        do { _ = try ReaderFile.read(folder.appending(path: "gone.md")); check("a file that is gone is refused", false) } catch { check("a file that is gone is refused", true) }
    }

    @MainActor static func page(_ folder: URL) async throws {
        var opened: [URL] = []
        let reader = ReaderController(assets: folder) { opened.append($0) }
        let view = reader.webView
        view.frame = CGRect(x: 0, y: 0, width: 390, height: 844)
        func wait(_ good: () async -> Bool) async -> Bool {
            for _ in 0..<150 { if await good() { return true }; try? await Task.sleep(for: .milliseconds(100)) }
            return false
        }
        func ask(_ script: String) async -> String { (try? await view.callAsyncJavaScript(script, arguments: [:], in: nil, contentWorld: .page)).flatMap { $0 as? String } ?? "" }
        func says(_ word: String) async -> Bool { await ask("return document.body.innerText").contains(word) }

        // A listener of our own stands for the web: it must never hear from the page.
        let web = try Listener()
        let hostile = "[link](http://127.0.0.1:\(web.port)/link)\n\n![x](http://127.0.0.1:\(web.port)/picture.png)\n\n<script>document.title='bad'</script><img src=x onerror=\"document.title='bad'\">"
        let note = "# Định hướng 2027\n\n$x^2$\n\n```mermaid\ngraph TD; A-->B\n```\n\n![](bay.png)\n\n\(hostile)\n"
        reader.show([ReaderFile(name: "note.md", content: .text(note))])
        check("a document appears", await wait { let there = await says("Định hướng 2027"); return reader.isShown && there })
        check("its name stands in the app", reader.documentName == "note.md")
        check("the first look is Paper", await ask("return document.documentElement.dataset.sdTheme") == "eink-paper")
        check("the policy of the page holds", await ask("try { (0, eval)('1'); return 'ran' } catch (e) { return 'refused' }") == "refused")
        check("math and a diagram are drawn", await ask("return String(!!document.querySelector('.katex') && !!document.querySelector('.sd-diagram, .sd-draw'))") == "true")
        check("the fonts of the page load", await ask("await document.fonts.load('16px \"Spacedown Quattro\"'); return String([...document.fonts].some((f) => f.status === 'loaded'))") == "true")
        check("no script of the document ran", await ask("return document.title") == "Định hướng 2027")

        let dot = Data(base64Encoded: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==")!
        reader.show([ReaderFile(name: "bay.png", content: .picture(dot))])
        check("a picture joins the open document", await wait { await ask("return String([...document.images].some((i) => i.src.startsWith('blob:') && i.naturalWidth === 1))") == "true" })

        _ = await ask("[...document.querySelectorAll('a')].find((a) => a.textContent === 'link').click(); return ''")
        check("a web link goes to the system", await wait { opened.first?.path() == "/link" })
        let request = "const i = new Image(); i.src = 'http://127.0.0.1:\(web.port)/image'; try { await fetch('http://127.0.0.1:\(web.port)/fetch'); return 'sent' } catch (e) { return 'refused' }"
        check("the page cannot ask the web", await ask(request) == "refused")
        _ = await ask("location.href = 'http://127.0.0.1:\(web.port)/away'; return ''")
        try await Task.sleep(for: .seconds(2))
        check("the page stays where it is", view.url == ReaderAssets.page)
        check("nothing reached the web (\(web.heard))", web.heard == 0)

        _ = await ask("document.querySelector('.sd-w-end button').click(); return ''")
        check("Open in the page opens the picker of the app", await wait { reader.isPicking })
        reader.close()
        check("closing takes the document out of the page", await wait { await ask("return document.documentElement.dataset.view") == "empty" } && reader.documentName == nil)
        reader.show([ReaderFile(name: "two.txt", content: .text("Second file"))])
        check("a second document opens", await wait { let there = await says("Second file"); return reader.isShown && there })
        func paper(_ hex: [Int]) -> Bool { reader.paper?.components.map { $0.prefix(3).map { Int(($0 * 255).rounded()) } } == hex }
        _ = await ask("document.documentElement.dataset.sdAppearance = 'light'; return ''")
        check("the app knows the light paper", await wait { paper([0xF2, 0xEF, 0xE7]) })
        _ = await ask("document.documentElement.dataset.sdAppearance = 'dark'; return ''")
        check("the app knows the dark paper", await wait { paper([0x19, 0x19, 0x17]) })

        // The second wall alone: the same page with a policy that allows everything.
        let open = FileManager.default.temporaryDirectory.appending(path: "reader-open-\(UUID().uuidString)")
        try FileManager.default.copyItem(at: folder, to: open)
        defer { try? FileManager.default.removeItem(at: open) }
        try Data(#"{"page":"","worker":""}"#.utf8).write(to: open.appending(path: "policy.json"))
        let bare = ReaderController(assets: open) { _ in }
        bare.webView.frame = view.frame
        bare.show([ReaderFile(name: "note.md", content: .text(note))])
        check("a page without its policy opens", await wait { bare.isShown })
        let sent = try? await bare.webView.callAsyncJavaScript("(0, eval)('1'); " + request, arguments: [:], in: nil, contentWorld: .page)
        try await Task.sleep(for: .seconds(1))
        check("without the policy the web is still shut (\(web.heard))", sent as? String == "refused" && web.heard == 0)
    }
}

/// Counts the connections to a port of this machine.
final class Listener: @unchecked Sendable {
    let port: UInt16
    private let socket: Int32
    private let lock = NSLock()
    private var count = 0
    var heard: Int { lock.withLock { count } }

    init() throws {
        socket = Darwin.socket(AF_INET, SOCK_STREAM, 0)
        var address = sockaddr_in()
        address.sin_family = sa_family_t(AF_INET)
        address.sin_addr.s_addr = inet_addr("127.0.0.1")
        var size = socklen_t(MemoryLayout<sockaddr_in>.size)
        let socket = socket
        let bound = withUnsafeMutablePointer(to: &address) {
            $0.withMemoryRebound(to: sockaddr.self, capacity: 1) { bind(socket, $0, size) == 0 && listen(socket, 8) == 0 && getsockname(socket, $0, &size) == 0 }
        }
        guard bound else { throw URLError(.cannotConnectToHost) }
        port = UInt16(bigEndian: address.sin_port)
        Thread.detachNewThread { [self] in
            while true {
                let peer = accept(socket, nil, nil)
                guard peer >= 0 else { return }
                lock.withLock { count += 1 }
                Darwin.close(peer)
            }
        }
    }
}
