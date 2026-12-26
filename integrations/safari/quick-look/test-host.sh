#!/usr/bin/env bash
# test-host.sh: the two hosts of the core. Compiles the Swift provider with a small main and
# runs it on a temporary folder, without a panel: the facts it hands to the core, why a picture
# cannot be shown, what it remembers about a document. Then the facts of the browser page, from
# assets/sd-cli-render.js. Contract: docs/contract-r1.md.
#   bash integrations/safari/quick-look/test-host.sh   ->  exit 0 + "host: PASS"
# Needs swiftc (Xcode or its command line tools). Opens no window and installs nothing.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/sd-host.XXXXXX")"
trap 'rm -rf "$WORK"' EXIT

cp "$HERE"/Resources/* "$WORK/"
# A plug-in that reports what it was given, in place of the features that will use it.
echo "probe.js" >> "$WORK/load-order.txt"
cat > "$WORK/probe.js" <<'JS'
["outline", "changes", "reading", "opening"].forEach(function (id) { SD.register({ id: id }); });
SD.register({
  id: "probe", order: 300,
  transform: function (html, cfg, page) { page.probe = page.pictures(html); return html + "<!--FACTS" + JSON.stringify(page.facts) + "FACTS-->"; },
  css: function (cfg, page) { return "/*FACTS" + JSON.stringify({ facts: page.facts, pictures: page.probe }) + "FACTS*/"; },
  top: function () { return "<p id=\"probe-top\"></p>"; },
  height: function (html) { return html.indexOf("Tall") >= 0 ? 700 : 0; },
  memory: function (cfg, page) { return page.facts.memory || page.probe["keep.png"] ? { opened: ((page.facts.memory || {}).opened || 0) + 1 } : null; }
});
JS

cat > "$WORK/main.swift" <<'SWIFT'
import Foundation

var failed = 0
func check(_ name: String, _ ok: Bool) {
    print(ok ? "  ok: \(name)" : "  FAIL: \(name)")
    if !ok { failed += 1 }
}
let fm = FileManager.default
let root = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let docs = root.appendingPathComponent("docs", isDirectory: true)
try fm.createDirectory(at: docs, withIntermediateDirectories: true)
func put(_ name: String, _ text: String) -> URL {
    let url = docs.appendingPathComponent(name)
    try! Data(text.utf8).write(to: url)
    return url
}
func sparse(_ name: String, _ megabytes: UInt64) {
    let file = try! FileHandle(forWritingTo: put(name, ""))
    try! file.truncate(atOffset: megabytes * 1024 * 1024)
}
let memory = DocumentMemory(folder: root.appendingPathComponent("memory", isDirectory: true))
func kept() -> [String] { ((try? fm.contentsOfDirectory(atPath: memory.folder!.path)) ?? []).sorted() }

// Memory
let a = put("private-title.md", "a")
check("a document never seen has no memory, and looking makes no folder", memory.read(a) == nil && !fm.fileExists(atPath: memory.folder!.path))
memory.write("{\"n\":1}", for: a)
check("what was kept comes back", memory.read(a) == "{\"n\":1}")
check("the name of a memory file shows neither the name nor the place", kept().count == 1 && !kept()[0].contains("private"))
let copy = docs.appendingPathComponent("copy.md")
try fm.copyItem(at: a, to: copy)
check("a copy is a first open", memory.read(copy) == nil)
let moved = docs.appendingPathComponent("renamed.md")
try fm.moveItem(at: a, to: moved)
check("a renamed document keeps its memory", memory.read(moved) == "{\"n\":1}")
memory.write("{\"n\":2}", for: moved)
check("after a rename there is still one memory for it", kept().count == 1 && memory.read(moved) == "{\"n\":2}")
try fm.removeItem(at: moved)
_ = put("renamed.md", "saved as a new file")
check("an editor that saves a new file at the same place keeps the memory", memory.read(moved) == "{\"n\":2}")
memory.write("{\"n\":3}", for: moved)
check("and there is still one memory for it", kept().count == 1 && memory.read(moved) == "{\"n\":3}")
memory.write(String(repeating: "x", count: 2_000_000), for: moved)
check("a memory over 1 MB is not kept, and the old one goes too", memory.read(moved) == nil && kept().isEmpty)
memory.clear()
check("clear forgets everything", kept().isEmpty && memory.read(moved) == nil)

let many = (0..<520).map { put("many-\($0).md", "") }
DispatchQueue.concurrentPerform(iterations: 200) { i in memory.write("{\"i\":\(i)}", for: many[i]) }
check("previews at the same time do not lose each other's memory",
      (0..<200).allSatisfy { memory.read(many[$0]) == "{\"i\":\($0)}" })
DispatchQueue.concurrentPerform(iterations: 200) { i in memory.write("{\"same\":\(i)}", for: many[0]) }
check("the same document twice at once leaves one whole memory",
      (memory.read(many[0]) ?? "").hasPrefix("{\"same\":") && (memory.read(many[0]) ?? "").hasSuffix("}") && kept().count == 200)
for i in 200..<520 { memory.write("{\"i\":\(i)}", for: many[i]) }
check("500 documents are kept, the ones opened last", kept().count == DocumentMemory.limit
      && (200..<520).allSatisfy { memory.read(many[$0]) != nil } && memory.read(many[0]) != nil)
for name in kept() { try fm.setAttributes([.modificationDate: Date().addingTimeInterval(30 * 86400)], ofItemAtPath: memory.folder!.appendingPathComponent(name).path) }
let late = put("late.md", "")
memory.write("{\"late\":1}", for: late)
check("the memory just written stays, also when the others are dated ahead", memory.read(late) == "{\"late\":1}" && kept().count == DocumentMemory.limit)
memory.clear()

// Window height
check("no wish: 1040", previewHeight(wished: 0, screen: 500) == 1040)
check("a wish is kept on the screen, and never under 320", previewHeight(wished: 900, screen: 800) == 756
      && previewHeight(wished: 700, screen: 800) == 700 && previewHeight(wished: 900, screen: 200) == 320 && previewHeight(wished: 900, screen: nil) == 900)

// The rights in the signature
let sandbox = "com.apple.security.app-sandbox", home = "com.apple.security.temporary-exception.files.home-relative-path.read-only"
func only(_ rights: [String: Any]) -> Bool { readsOnlyTheDocument { rights[$0] } }
check("the App Store version (sandbox, no right for the home folder) reads only the document", only([sandbox: true]))
check("the direct version, and a program outside the sandbox, read beside it", !only([sandbox: true, home: ["/"]]) && !only([:]) && !readsOnlyTheDocument())

// Pictures
_ = put("ok.png", "png"); _ = put("notes.pdf", "pdf"); _ = put("closed.png", "png"); _ = put("keep.png", "png")
chmod(docs.appendingPathComponent("closed.png").path, 0)
mkfifo(docs.appendingPathComponent("pipe.png").path, 0o644)
sparse("big.png", 9)
for n in 1...4 { sparse("seven\(n).png", 7) }
let doc = put("doc.md", "x")
func state(_ s: [String: [String: Any]], _ src: String) -> String { s[src]?["state"] as? String ?? "none" }
let s = pictureStates(["ok.png", "gone.png", "no-folder/x.png", "closed.png", "big.png", "https://example.com/a.png", "//example.com/b.png",
                       "notes.pdf", "pipe.png", "file:///tmp/x.png", "", "data:image/png;base64,AA"], relativeTo: doc)
check("a picture beside the document is ok", state(s, "ok.png") == "ok")
check("no file, or no folder: missing", state(s, "gone.png") == "missing" && state(s, "no-folder/x.png") == "missing")
check("a file the preview may not read: denied", state(s, "closed.png") == "denied")
check("over 8 MB: too-large, with its size", state(s, "big.png") == "too-large" && s["big.png"]?["bytes"] as? Int == 9 * 1024 * 1024)
check("an address on the web: web", state(s, "https://example.com/a.png") == "web" && state(s, "//example.com/b.png") == "web")
check("anything else: unsupported, and a pipe does not hold the preview",
      ["notes.pdf", "pipe.png", "file:///tmp/x.png", ""].allSatisfy { state(s, $0) == "unsupported" })
check("an address on the web as a browser reads it: web", ["HTTP://h.example/a.png", "http:h.example/a.png", "https:/h.example/a.png", "\\\\h.example/a.png",
      "/\\h.example/a.png", " \thttp://h.example/a.png", "ht\ntp://h.example/a.png", "/\t/h.example/a.png"].allSatisfy { state(pictureStates([$0], relativeTo: doc), $0) == "web" })
check("a data: picture with a space before it, and a colon in a folder: as a browser reads them", state(pictureStates([" data:image/png;base64,AA"], relativeTo: doc), " data:image/png;base64,AA") == "ok"
      && state(pictureStates(["sub/a:b.png"], relativeTo: doc), "sub/a:b.png") == "missing")
check("a data: picture is ok", state(s, "data:image/png;base64,AA") == "ok")
let seven = (1...4).map { "seven\($0).png" }
let budget = pictureStates(seven, relativeTo: doc)
let shown = inlineLocalImages(seven.map { "<img src=\"\($0)\">" }.joined(separator: "\n"), relativeTo: doc).components(separatedBy: "\n")
check("over 24 MB in one document: the states name the pictures that are left out",
      seven.indices.allSatisfy { (state(budget, seven[$0]) == "ok") == shown[$0].contains("data:") } && budget.values.contains { $0["state"] as? String == "too-large" })

// A file that is no text: .mdx is also the ending of MDict dictionaries
let latin = Data([0x23, 0x20, 0x63, 0x61, 0x66, 0xE9, 0x0A]), dictionary = Data([0, 0, 4, 0x4A]) + "<Dictionary".data(using: .utf16LittleEndian)! + latin
func read(_ name: String, _ data: Data) -> String {
    let url = docs.appendingPathComponent(name)
    try! data.write(to: url)
    do { return try documentText(url) ?? "none" } catch { return "error" }
}
check("a dictionary or another file that is no text gives the error back", ["a.mdx", "b.MDX", "c.mdown", "d.mkd"].allSatisfy { read($0, dictionary) == "error" && read($0, latin) == "error" })
check("the same bytes as .md: an empty page, as before", read("e.md", dictionary) == "none" && read("f.markdown", latin) == "none")
check("text is text, whatever the ending", ["g.mdx", "h.mkd", "i.md"].allSatisfy { read($0, Data("# café".utf8)) == "# café" } && read("j.mdx", Data()) == "")
let huge = docs.appendingPathComponent("huge.mdx"), before = Date()
try Data("# a".utf8).write(to: huge)   // zeros are UTF-8: reading all of it would give a text
truncate(huge.path, 1 << 30)
check("a dictionary of 1 GB is not read to its end", (try? documentText(huge)) == nil && Date().timeIntervalSince(before) < 1)
try fm.removeItem(at: huge)

// The whole way through the core
func open(_ md: String, _ url: URL, _ settings: [String: Any] = [:]) -> (page: String, facts: [String: Any], pictures: [String: Any], height: Int) {
    let out = buildPreviewHTML(md, fileURL: url, memory: memory, settings: settings)
    let page = String(decoding: out.html, as: UTF8.self)
    let json = page.components(separatedBy: "/*FACTS").last!.components(separatedBy: "FACTS*/").first!
    let told = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any] ?? [:]
    return (page, told["facts"] as? [String: Any] ?? [:], told["pictures"] as? [String: Any] ?? [:], out.height)
}
let written = Date(timeIntervalSince1970: 1_700_000_000)
try fm.setAttributes([.modificationDate: written], ofItemAtPath: doc.path)
let first = open("# Hi\n\n![a](gone.png) ![b](https://example.com/a.png)", doc, ["textSize": 20])
check("the core gets surface, text size, last change and now", first.facts["surface"] as? String == "quicklook" && first.facts["textSize"] as? Int == 20
      && first.facts["modified"] as? Double == 1_700_000_000_000 && abs((first.facts["now"] as? Double ?? 0) / 1000 - Date().timeIntervalSince1970) < 60)
let link = docs.appendingPathComponent("link.md")
try fm.createSymbolicLink(at: link, withDestinationURL: doc)
check("through a link, the last change is that of the document", open("x", link).facts["modified"] as? Double == 1_700_000_000_000)
check("the core gets the state of each picture", ((first.pictures["gone.png"] as? [String: Any])?["state"] as? String) == "missing" && first.pictures.count == 2)
// The name goes into the line marks (docs/contract-r1.md, "Line marks"); the folder goes nowhere.
check("the core gets the name of the document and never its folder", first.facts["name"] as? String == "doc.md" &&
      !first.page.contains(docs.path) && !"\(first.facts)".contains(docs.lastPathComponent))
_ = put("a&b.png", "png")
let entity = open("<img src=\"a&amp;b.png\">\n\n![](a&b.png)", doc)
check("a picture whose address holds an entity is found and shown", !entity.pictures.isEmpty
      && entity.pictures.values.allSatisfy { ($0 as? [String: Any])?["state"] as? String == "ok" }
      && entity.page.components(separatedBy: "src=\"data:image/png").count == 3)
let number = open("<img src=\"a&#38;b.png\"> <img src=\"a&#x26;b.png\">", doc)
check("the same with number entities", number.pictures.count == 1 && number.page.components(separatedBy: "src=\"data:image/png").count == 3)
check("top stands before the document", first.page.range(of: "probe-top")!.lowerBound < first.page.range(of: "<h1")!.lowerBound)
check("no wish: height 0. A wish comes through", first.height == 0 && open("# Tall", doc).height == 700)
check("no memory returned: nothing is written", kept().isEmpty && first.facts["memory"] is NSNull)
_ = open("![a](keep.png)", doc)
let second = open("![a](keep.png)", doc)
check("a memory returned comes back at the next open", (second.facts["memory"] as? [String: Any])?["opened"] as? Int == 1 && kept().count == 1)
try Data("{broken".utf8).write(to: memory.folder!.appendingPathComponent(kept()[0]))
check("a broken memory is a first open", open("![a](keep.png)", doc).facts["memory"] is NSNull)
let appTemp = root.appendingPathComponent("Library/Containers/dfoundation.spacedown/Data/tmp", isDirectory: true)
try fm.createDirectory(at: appTemp, withIntermediateDirectories: true)
memory.clear()
for folder in [appTemp, fm.temporaryDirectory] {
    let sample = folder.appendingPathComponent("spacedown-check-\(UUID().uuidString).md")
    try Data("x".utf8).write(to: sample)
    memory.write("{\"opened\":7}", for: sample)
    let before = kept()
    check("the sample of the app check: no memory is read or written", open("![a](keep.png)", sample).facts["memory"] is NSNull
          && kept() == before && memory.read(sample) == "{\"opened\":7}")
    memory.clear()
    _ = open("![a](keep.png)", sample)
    check("the sample of the app check takes no place", kept().isEmpty)
    try fm.removeItem(at: sample)
}
let namesake = put("spacedown-check-list.md", "x"), neighbour = appTemp.appendingPathComponent("letter.md")
try Data("x".utf8).write(to: neighbour)
_ = open("![a](keep.png)", namesake)
_ = open("![a](keep.png)", neighbour)
check("a document with that name elsewhere, or another name there, keeps its memory", memory.read(namesake) != nil && memory.read(neighbour) != nil)
_ = open("text", doc, ["markChanges": false])
check("markChanges off: the memory is deleted", kept().isEmpty)
DispatchQueue.concurrentPerform(iterations: 40) { i in
    let page = String(decoding: buildPreviewHTML("# Doc\(i)x", settings: [:]).html, as: UTF8.self)
    if !page.contains(">Doc\(i)x<") { print("  mixed up: \(i)"); exit(1) }
}
check("two previews at once do not mix their documents", true)

print(failed == 0 ? "\nhost: PASS" : "\nhost: \(failed) FAILED")
exit(failed == 0 ? 0 : 1)
SWIFT

swiftc -swift-version 5 -o "$WORK/host" "$WORK/main.swift" \
  "$HERE/Sources/MarkdownPreviewProvider.swift" "$HERE/../shared/SpacedownSettings.swift"
"$WORK/host" "$WORK" 2>/dev/null

# The facts of the browser page. The document is reached through a link.
command -v osascript >/dev/null 2>&1 || { echo "  skip: no osascript, page host not run"; exit 0; }
mkdir "$WORK/page"
printf '# T\n\n<img src="a&amp;b.png"> ![](gone.png)\n' > "$WORK/page/doc.md"
echo png > "$WORK/page/a&b.png"
touch -t 200101020304 "$WORK/page/doc.md"
ln -s doc.md "$WORK/page/link.md"
page_facts() { # <file> <standalone 0|1>: the facts, then the pictures when there is CSS
  osascript -l JavaScript "$HERE/../../../assets/sd-cli-render.js" "root=$HERE/../../.." "resources=$WORK" \
    "src=$WORK/page/$1" "out=$WORK/page/out.html" "standalone=$2" title=T >/dev/null
  grep -o 'FACTS{.*FACTS' "$WORK/page/out.html" || true
}
failed=0
check() { if [[ "$2" == *"$3"* ]]; then echo "  ok: $1"; else echo "  FAIL: $1"; failed=1; fi; }
whole="$(page_facts doc.md 1)"
check "page: a whole page is not bodyOnly" "$whole" '"bodyOnly":false'
check "page: a picture whose address holds an entity is ok" "$whole" '"a&amp;b.png":{"state":"ok"'
check "page: a picture that is not there is missing" "$whole" '"gone.png":{"state":"missing"'
check "page: only the body is bodyOnly" "$(page_facts doc.md 0)" '"bodyOnly":true'
born="$(stat -f %m "$WORK/page/doc.md")"
check "page: through a link, the last change is that of the document" "$(page_facts link.md 0)" "\"modified\":${born}000"
[[ "$failed" == 0 ]] || { echo; echo "page host: FAILED"; exit 1; }
echo; echo "page host: PASS"
