// test-panel-network.js: the Quick Look page asks no other machine for anything.
// Compiles the real Swift provider, builds the page for a document full of web addresses,
// takes the page's CSP out (the panel does not hold to it) and opens the page in a headless
// browser. Every address has its own host, r01.probe.test and on; the browser is told that
// all of them live at a listener here, which writes down each host it is asked for. Nothing
// leaves the machine. Two controls open the same document without the protection, so a row
// nobody would fetch cannot pass as a row that was stopped.
//   node integrations/safari/quick-look/test-panel-network.js  ->  exit 0 + "panel network: PASS"
// Needs swiftc and Helium, Chrome or Chromium (BROWSER overrides). Exit 3: one is missing, or this
// is a real Mac, where no test opens a browser (tests/browser-ok.sh).
const fs = require("fs"), os = require("os"), path = require("path"), net = require("net");
const { execFileSync, spawn, spawnSync } = require("child_process");
const { loadCore } = require("./load-core");

const ROOT = path.join(__dirname, "../../..");
const RES = path.join(__dirname, "Resources");
let fail = 0;
function check(name, cond, detail) {
  if (cond) console.log("  ok: " + name); else { console.error("  FAIL: " + name + (detail ? "\n    " + detail : "")); fail++; }
}
const noBrowser = spawnSync("/bin/bash", [path.join(ROOT, "tests/browser-ok.sh")], { encoding: "utf8" }).stdout.trim();
if (noBrowser) { console.error("panel network: " + noBrowser); process.exit(3); }
const browser = [process.env.BROWSER, "/Applications/Helium.app/Contents/MacOS/Helium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium"]
  .find((b) => b && fs.existsSync(b));
let swiftc = true;
try { execFileSync("swiftc", ["--version"], { stdio: "ignore" }); } catch (e) { swiftc = false; }
if (!browser || !swiftc) { console.error("panel network: not run, needs swiftc and a Chromium browser"); process.exit(3); }

// [name, Markdown with HOST for the row's own host, what the cleaner alone leaves to fetch]
// "picture": the cleaner keeps the address, so the provider must take it out.
// "silent": the same, but Chromium itself refuses it, so the control cannot show it.
// "cleaner": the sanitizer already drops it. "local": a browser asks nobody for it.
const ROWS = [
  ["Markdown picture, http", "![a](http://HOST/a.png)", "picture"],
  ["Markdown picture, https", "![a](https://HOST/a.png)", "picture"],
  ["Markdown picture, two slashes", "![a](//HOST/a.png)", "picture"],
  ["reference picture", "![a][ref]\n\n[ref]: http://HOST/a.png", "picture"],
  ["picture tag, http", '<img src="http://HOST/a.png">', "picture"],
  ["picture tag, other attributes first", '<img alt="src=" title="b" width="20" src="http://HOST/a.png">', "picture"],
  ["picture tag, single quotes", "<img src='http://HOST/a.png'>", "picture"],
  ["picture tag, no quotes", "<img src=http://HOST/a.png>", "picture"],
  ["upper case", '<IMG SRC="HTTP://HOST/a.png">', "picture"],
  ["mixed case, no file type", '<img src="hTtPs://HOST/">', "picture"],
  ["scheme with no slashes", '<img src="http:HOST/a.png">', "picture"],
  ["scheme with one slash", '<img src="https:/HOST/a.png">', "picture"],
  ["three slashes", '<img src="///HOST/a.png">', "picture"],
  ["two backslashes", '<img src="\\\\HOST/a.png">', "picture"],
  ["slash and backslash", '<img src="/\\HOST/a.png">', "picture"],
  ["scheme with backslashes", '<img src="http:\\\\HOST/a.png">', "picture"],
  ["number entities", '<img src="&#104;ttp&#58;&#x2f;&#47;HOST/a.png">', "picture"],
  ["named entities", '<img src="http&colon;&sol;&sol;HOST/a.png">', "picture"],
  ["entity slashes", '<img src="&sol;&#47;HOST/a.png">', "picture"],
  ["spaces before", '<img src="  \t http://HOST/a.png  ">', "picture"],
  ["tab and new line inside the scheme", '<img src="ht&#9;tp&#10;://HOST/a.png">', "picture"],
  ["tab between two slashes", '<img src="/&#9;/HOST/a.png">', "picture"],
  ["new line between two slashes", '<img src="/\n/HOST/a.png">', "picture"],
  ["control character before", '<img src="&#1;&#31;//HOST/a.png">', "picture"],
  ["joining character after the slashes", '<img src="//&#xFE0F;HOST/a.png">', "picture"],
  ["joining character before the tag", '&#x600;<img src="http://HOST/a.png">', "picture"],
  ["raw joining character before the tag", 'x \u0600<img src="http://HOST/a.png">', "picture"],
  ["user name in the address", '<img src="http://u:p@HOST/a.png">', "silent"],
  ["ampersand and quotes in the address", "<img src=\"http://HOST/a.png?a=1&b='2'&c=<d>\">", "picture"],
  ["in a link", "[![a](http://HOST/a.png)](https://e.example/)", "picture"],
  ["in a table", "| a |\n|---|\n| ![a](http://HOST/a.png) |", "picture"],
  ["in a callout", "> [!note] t\n> ![a](http://HOST/a.png)", "picture"],
  ["in a heading", "## h ![a](http://HOST/a.png)", "picture"],
  ["source set", '<img srcset="http://HOST/a.png 1x">', "cleaner"],
  ["picture and source", '<picture><source srcset="http://HOST/a.png"><img></picture>', "cleaner"],
  ["video poster", '<video poster="http://HOST/a.png"></video>', "cleaner"],
  ["video", '<video src="http://HOST/a.mp4" preload="auto"></video>', "cleaner"],
  ["audio source", '<audio preload="auto"><source src="http://HOST/a.mp3"></audio>', "cleaner"],
  ["input picture", '<input type="image" src="http://HOST/a.png">', "cleaner"],
  ["style attribute", '<p style="background:url(http://HOST/a.png)">p</p>', "cleaner"],
  ["background attribute", '<table background="http://HOST/a.png"><tr><td>x</td></tr></table>', "cleaner"],
  ["style element", "<style>body{background:url(http://HOST/a.png)}</style>", "cleaner"],
  ["style import", '<style>@import "http://HOST/a.css";</style>', "cleaner"],
  ["font", "<style>@font-face{font-family:f;src:url(http://HOST/f.woff2)} i{font-family:f}</style>\n<i>x</i>", "cleaner"],
  ["style sheet link", '<link rel="stylesheet" href="http://HOST/a.css">', "cleaner"],
  ["preload link", '<link rel="preload" as="image" href="http://HOST/a.png">', "cleaner"],
  ["icon in a drawing", '<svg width="9" height="9"><image href="http://HOST/a.png" width="9" height="9"/></svg>', "cleaner"],
  ["frame", '<iframe src="http://HOST/a.html"></iframe>', "cleaner"],
  ["object", '<object data="http://HOST/a.png"></object>', "cleaner"],
  ["embed", '<embed src="http://HOST/a.png">', "cleaner"],
  ["script", '<script src="http://HOST/a.js"></script>', "cleaner"],
  ["other schemes", '<img src="ftp://HOST/a.png"> <img src="file://HOST/a.png"> <img src="x-any:HOST"> ![a](blob:http://HOST/a)', "local"],
  ["link", "[a](http://HOST/)", "local"],
  ["math link and picture", "$\\href{http://HOST/}{x}$ $\\includegraphics{http://HOST/a.png}$", "local"],
  ["fenced code", "```html\n<img src=\"http://HOST/a.png\">\n```", "local"],
  ["drawing beside the document that names a web picture", "![a](web.svg)", "local"],
  ["drawing in a data: address that names a web picture", "![a](data:image/svg+xml;base64,SVG64)", "local"],
];
const id = (i) => "r" + String(i + 1).padStart(2, "0");
const host = (i) => id(i) + ".probe.test";
const svg = (h) => '<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><image href="http://' + h + '/a.png" width="9" height="9"/></svg>';
const source = (rows) => rows.map((r) => r.src).join("\n\n") + "\n";

const work = fs.mkdtempSync(path.join(os.tmpdir(), "sd-panel-network."));
process.on("exit", () => fs.rmSync(work, { recursive: true, force: true }));
const docs = path.join(work, "docs"), app = path.join(work, "app");
fs.mkdirSync(docs); fs.mkdirSync(app);
const rows = ROWS.map(([name, md, kind], i) => {
  if (md.includes("web.svg")) fs.writeFileSync(path.join(docs, "web.svg"), svg(host(i)));
  return { name, kind, id: id(i), src: md.replace("SVG64", Buffer.from(svg(host(i))).toString("base64")).replace(/HOST/g, host(i)) };
});
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
fs.writeFileSync(path.join(docs, "pic.png"), Buffer.from(PNG, "base64"));

// The provider beside the resources the app carries, as build-safari.sh prepares them.
for (const f of fs.readdirSync(RES)) fs.copyFileSync(path.join(RES, f), path.join(app, f));
fs.copyFileSync(path.join(ROOT, "assets/vscode-preview-head.html"), path.join(app, "md-style.html"));
execFileSync(path.join(ROOT, "scripts/build-ql-katex"), [path.join(app, "katex.min.css")], { stdio: "ignore" });
execFileSync(path.join(ROOT, "scripts/build-ql-skin"), [path.join(app, "ql-reading.css")], { stdio: "ignore" });
fs.writeFileSync(path.join(work, "main.swift"), `import Foundation
// page <doc.md> <out.html>: the panel's page. no-file: the same with no document place.
let a = CommandLine.arguments, url = URL(fileURLWithPath: a[2])
let md = try! String(contentsOf: url, encoding: .utf8)
try! buildPreviewHTML(md, fileURL: a[1] == "page" ? url : nil, settings: [:]).html.write(to: URL(fileURLWithPath: a[3]))
`);
execFileSync("swiftc", ["-swift-version", "5", "-o", path.join(app, "host"), path.join(work, "main.swift"),
  path.join(__dirname, "Sources/MarkdownPreviewProvider.swift"), path.join(__dirname, "../shared/SpacedownSettings.swift")],
  { stdio: ["ignore", "ignore", "inherit"] });
function panelPage(md, how) {
  const doc = path.join(docs, "doc.md"), out = path.join(work, "page.html");
  fs.writeFileSync(doc, md);
  execFileSync(path.join(app, "host"), [how || "page", doc, out], { stdio: "ignore" });
  return fs.readFileSync(out, "utf8");
}
const CSP = /<meta http-equiv="Content-Security-Policy"\s+content="[^"]*">/g;
const noPolicy = (html) => {
  if ((html.match(CSP) || []).length !== 1) throw new Error("the page no longer has one CSP line");
  return html.replace(CSP, "");
};

// Open html in the browser and return the row ids of every host the listener was asked for.
// http names the host in its Host line, https in the first bytes of the handshake.
async function asked(html) {
  const seen = new Set();
  const server = net.createServer((s) => {
    s.on("error", () => {});
    s.once("data", (d) => {
      const text = d.toString("latin1");
      for (const m of text.matchAll(/\b(r\d\d)\.probe\.test/g)) seen.add(m[1]);
      if (/^GET \/page /.test(text)) {
        const b = Buffer.from(html);
        s.write("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nConnection: close\r\nContent-Length: " + b.length + "\r\n\r\n");
        s.end(b);
      } else s.end("HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
    });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port, profile = fs.mkdtempSync(path.join(work, "profile."));
  const child = spawn(browser, ["--headless=new", "--use-mock-keychain", "--no-first-run", "--disable-gpu", "--no-proxy-server",
    "--user-data-dir=" + profile, "--host-resolver-rules=MAP *.probe.test 127.0.0.1:" + port + ", MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
    "--virtual-time-budget=5000", "--dump-dom", "http://127.0.0.1:" + port + "/page"], { stdio: ["ignore", "pipe", "ignore"] });
  let dom = "";
  const drawn = await new Promise((done) => {
    const timer = setTimeout(() => done(false), 60000);
    child.stdout.on("data", (d) => { dom += d; if (dom.includes("</html>")) { clearTimeout(timer); done(true); } });
    child.on("exit", () => { clearTimeout(timer); done(dom.includes("</html>")); });
  });
  const gone = new Promise((r) => (child.exitCode !== null || child.signalCode ? r() : child.on("exit", r)));
  child.kill("SIGKILL");
  await gone;
  server.close();
  if (!drawn) throw new Error("the browser drew no page");
  return seen;
}

(async () => {
  const md = source(rows), names = (set) => rows.filter((r) => set.has(r.id)).map((r) => r.id + " " + r.name).join("; ");
  const page = panelPage(md);
  const core = loadCore();
  // Controls: the cleaner alone, and marked alone with no cleaner.
  const wrap = (body) => "<!doctype html><html><body>" + body + "</body></html>";
  const others = rows.filter((r) => r.kind === "cleaner");
  const cleaned = await asked(wrap(core.SD.render(md, {}).body));
  const raw = await asked(wrap(others.map((r) => core.marked.parse(r.src + "\n")).join("\n")));
  const panel = await asked(noPolicy(page)), bare = await asked(noPolicy(panelPage(md, "no-file")));
  console.log("panel network: controls");
  const pictures = rows.filter((r) => r.kind === "picture");
  check("without the provider's step the browser asks for all " + pictures.length + " picture rows, and for no other",
    pictures.every((r) => cleaned.has(r.id)) && cleaned.size === pictures.length,
    "not asked: " + pictures.filter((r) => !cleaned.has(r.id)).map((r) => r.id + " " + r.name).join("; ") + "\n    other: " +
    names(new Set([...cleaned].filter((x) => !pictures.some((r) => r.id === x)))));
  check("without the cleaner the browser asks for all " + others.length + " other rows", others.every((r) => raw.has(r.id)),
    "not asked: " + others.filter((r) => !raw.has(r.id)).map((r) => r.id + " " + r.name).join("; "));

  console.log("panel network: the page of the panel, its policy taken out");
  check("the browser asks nobody for any of the " + rows.length + " rows", panel.size === 0, "asked: " + names(panel));
  check("the same when the place of the document is not known", bare.size === 0, "asked: " + names(bare));

  console.log("panel network: what the reader sees");
  const text = (html) => html.replace(/<[^>]*>/g, "");
  const gone = rows.filter((r) => r.kind === "picture" || r.kind === "silent");
  check("each address stands there as text", gone.every((r) => text(page).includes(r.id + ".probe.test")),
    gone.filter((r) => !text(page).includes(r.id + ".probe.test")).map((r) => r.id + " " + r.name).join("; "));
  // The core draws the box when the place of the document is known. Without it (how "no-file") the
  // provider's own step is the net: the address as plain text.
  const WEB = "<img alt=\"x\" src=\"https://e.example/a.png?a=1&b='2'&c=<b>\">\n", esc = panelPage(WEB, "no-file"), boxed = panelPage(WEB);
  check("no picture tag in the page has an address that is not data:", !/<img[^>]*\ssrc="(?!data:|web\.svg)/.test(page));
  check("a web picture leaves the box of a picture that cannot be shown, its address escaped", !/<img/.test(boxed) &&
    /<samp class="sd-gone sd-aside">[^\n]*<b>This picture is on the web<\/b><span>e\.example\/a\.png\?a=1&amp;b=&#39;2&#39;&amp;c=&lt;b&gt;\. /.test(boxed));
  check("every web picture has its box, whatever the spelling of its address", (page.match(/<b>This picture is on the web<\/b>/g) || []).length === gone.length,
    (page.match(/<b>This picture is on the web<\/b>/g) || []).length + " of " + gone.length);
  check("with no box the address stands there small and escaped, and the picture tag is gone",
    /<small[^>]*>https:\/\/e\.example\/a\.png\?a=1&amp;b=&#39;2&#39;&amp;c=&lt;b&gt;<\/small>/.test(esc) && !/<img/.test(esc));
  const local = panelPage("![a](pic.png)\n\n![b](data:image/png;base64," + PNG + ")\n\n![c](gone.png)\n\n![d](sub/a:b.png)\n");
  check("a picture beside the document and a data: picture still show", local.split('src="data:image/png;base64,' + PNG + '"').length === 3);
  check("a local picture that is not there leaves its own box", /<b>gone\.png is not here yet<\/b>/.test(local) && /<b>a:b\.png is not here yet<\/b>/.test(local));

  const out = path.join(work, "cli.html");
  fs.writeFileSync(path.join(docs, "cli.md"), "![a](https://e.example/a.png) ![b](//e.example/b.png)\n");
  execFileSync(path.join(ROOT, "bin/spacedown"), [path.join(docs, "cli.md"), "--out", out, "--no-open"], { stdio: "ignore" });
  const cli = fs.readFileSync(out, "utf8");
  check("the page for the browser keeps web pictures", cli.includes('<img src="https://e.example/a.png"') && cli.includes('<img src="//e.example/b.png"'));

  if (fail) { console.error("panel network: FAIL (" + fail + ")"); process.exit(1); }
  console.log("panel network: PASS");
})().catch((e) => { console.error("panel network: " + e.message); process.exit(1); });
