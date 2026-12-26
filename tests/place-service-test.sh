#!/usr/bin/env bash
# place-service-test.sh: the Service "Copy with place" (PlaceService.swift) with real web archives:
# WebKit writes the selection of a page to a pasteboard, as it does for the preview, and the Service
# reads it. The page stands in a folder whose name must not be in any type of the result. Compiles
# the app's own file with a small main; shows no window and leaves the clipboard alone. Needs swiftc.
set -uo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP="${ROOT}/integrations/safari/SpacedownDrop/SpacedownDrop"
QL="${ROOT}/integrations/safari/quick-look"
if ! command -v swiftc >/dev/null 2>&1; then echo "skip: swiftc not found (install Xcode)"; exit 0; fi
WORK="$(mktemp -d "${TMPDIR:-/tmp}/place-service-test.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT
cat > "${WORK}/coast.md" <<'MD'
# Arrel coast

We sleep in three places
and swim every afternoon.

```sh
one   two
  three
```

| Day | From | To |
|---|---|---|
| Thursday | Port Arrel | Olmeda |

The way is $a^2+b$ long.

```mermaid
flowchart TD
  A[Pick a day] --> B{Dry?}
```

The end.
MD
cat > "${WORK}/page.js" <<'JS'
const fs = require("fs"), [, , ql, src] = process.argv;
const page = require(ql + "/load-core.js").loadCore().SD.render(fs.readFileSync(src, "utf8"), {}, { now: 1.7e12, name: "coast.md" });
process.stdout.write("<!doctype html><html><head><style>" + page.css + "</style></head><body>" + page.body + "</body></html>");
JS
cat > "${WORK}/main.swift" <<'SWIFT'
import AppKit
import WebKit

var passed = 0, failures = 0
func check(_ ok: Bool, _ what: String, _ got: String = "") {
    if ok { passed += 1; print("  ok: \(what)") } else { failures += 1; print("FAIL: \(what) \(got.debugDescription)") }
}
let core = URL(fileURLWithPath: CommandLine.arguments[1]), folder = "zebra-folder"
func board(_ name: String) -> NSPasteboard { NSPasteboard(name: NSPasteboard.Name("place-service-test-\(getpid())-\(name)")) }
let selection = board("selection"), result = board("result")
let archive = NSPasteboard.PasteboardType("com.apple.webarchive")
// The app asks for the types that stand in its Info.plist.
let entry = (NSDictionary(contentsOfFile: CommandLine.arguments[3])?["NSServices"] as? [[String: Any]])?.first

func copied() -> String {
    result.clearContents()
    PlaceService.copy(selection, to: result, core: core)
    return result.string(forType: .string) ?? ""
}

final class Runner: NSObject, WKNavigationDelegate {
    let view = WKWebView(frame: NSRect(x: 0, y: 0, width: 820, height: 1000))
    // From the first word to the end of the last one, and the text that must come.
    let cases = [
        ("a part of a line", "sleep", "three", "coast.md, line 3\n> sleep in three\n\n"),
        ("two lines", "sleep", "swim", "coast.md, lines 3 to 4\n> sleep in three places\n> and swim\n\n"),
        ("code keeps its spaces and line breaks", "one   two", "three", "coast.md, lines 7 to 8\n> one   two\n>   three\n\n"),
        ("cells of a table", "Port", "Olmeda", "coast.md, line 13\n> Port Arrel | Olmeda\n\n"),
        ("a diagram between words", "long.", "The end", "coast.md, lines 15 to 22\n> long.\n>\n> Flow chart: Pick a day, Dry?\n>\n> The end\n\n"),
        ("several passages", "Arrel coast", "We sleep", "coast.md, lines 1 to 3\n> Arrel coast\n>\n> We sleep\n\n"),
        ("words of a web page that is not ours", "foreign", "page", "> foreign words of a page\n\n"),
    ]
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { next(0) }
    func next(_ i: Int) {
        guard i < cases.count else { finish() }
        let (what, first, last, want) = cases[i]
        // The last case: a page without our marks.
        let script = (i < cases.count - 1 ? "" : "document.body.innerHTML = '<p>foreign <b>words</b> of a page</p>';") + """
        (function (first, last) {
          var walker = document.createTreeWalker(document.body, 4), n, a, z;
          while ((n = walker.nextNode())) {
            if (!a && n.data.indexOf(first) >= 0) a = [n, n.data.indexOf(first)];
            if (a && !z && n.data.indexOf(last) >= 0) z = [n, n.data.indexOf(last) + last.length];
          }
          getSelection().setBaseAndExtent(a[0], a[1], z[0], z[1]);
        })(\(first.debugDescription), \(last.debugDescription)); String(getSelection())
        """
        view.evaluateJavaScript(script) { said, error in
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) {
                selection.clearContents()
                _ = self.view.perform(Selector(("writeSelectionToPasteboard:types:")), with: selection, with: (entry?["NSSendTypes"] as? [String] ?? []).map { NSPasteboard.PasteboardType($0) })
                let got = copied()
                check(got == want, what, error.map { "\($0)" } ?? got)
                self.next(i + 1)
            }
        }
    }
}

func finish() -> Never {
    // The last selection is still there: the folder is in what comes in, and not in what goes out.
    func holds(_ board: NSPasteboard) -> Bool {
        (board.types ?? []).contains { board.data(forType: $0)?.range(of: Data(folder.utf8)) != nil }
    }
    check(holds(selection), "the web archive names the folder")
    _ = copied()
    check(!holds(result), "no type of the result does")
    check(Set(result.types ?? []).isSubset(of: [.string, NSPasteboard.PasteboardType("NSStringPboardType")]), "plain text only", "\(result.types ?? [])")

    selection.clearContents()
    selection.setString("words of another app\nand more", forType: .string)
    check(copied() == "> words of another app\n> and more\n\n", "words without our marks: the plain quote")
    selection.clearContents()
    result.clearContents()
    result.setString("from before", forType: .string)
    PlaceService.copy(selection, to: result, core: core)
    check(result.string(forType: .string) == "from before", "nothing selected: the clipboard stays as it was")

    let small = "<a data-l=\"/Users/x/\(folder)/odd.md\n\nmore:7\">words</a>"
    func offer(_ html: String) -> String {
        let page = ["WebMainResource": ["WebResourceData": Data(html.utf8)]]
        selection.clearContents()
        selection.setData(try! PropertyListSerialization.data(fromPropertyList: page, format: .binary, options: 0), forType: archive)
        selection.setString("plain words", forType: .string)
        return copied()
    }
    check(offer(small) == "odd.md  more, line 7\n> words\n\n", "a mark of someone else: no folder, one line", offer(small))
    check(offer(small + String(repeating: " ", count: PlaceService.largest)) == "> plain words\n\n", "an archive over the limit: the plain quote")

    check(PlaceService.shared.responds(to: Selector("\(entry?["NSMessage"] ?? ""):userData:error:")), "Info.plist names the method")
    [selection, result].forEach { $0.releaseGlobally() }
    print(failures == 0 ? "place-service: PASS (\(passed) checks)" : "place-service: \(failures) FAILED")
    exit(failures == 0 ? 0 : 1)
}

NSApplication.shared.setActivationPolicy(.prohibited)
let runner = Runner()
runner.view.navigationDelegate = runner
runner.view.loadHTMLString(try! String(contentsOfFile: CommandLine.arguments[2], encoding: .utf8), baseURL: URL(fileURLWithPath: "/Users/x/\(folder)/coast.md"))
DispatchQueue.main.asyncAfter(deadline: .now() + 60) { print("FAIL: no answer from WebKit in 60 s"); exit(1) }
NSApp.run()
SWIFT
node "${WORK}/page.js" "$QL" "${WORK}/coast.md" > "${WORK}/page.html" || { echo "FAIL: the page"; exit 1; }
swiftc -Onone -o "${WORK}/check" "${WORK}/main.swift" "${APP}/PlaceService.swift" >"${WORK}/build.log" 2>&1 || {
    grep -E 'error' "${WORK}/build.log" || cat "${WORK}/build.log"
    echo "FAIL: the test does not compile"
    exit 1
}
"${WORK}/check" "${QL}/Resources" "${WORK}/page.html" "${APP}/Info.plist"
