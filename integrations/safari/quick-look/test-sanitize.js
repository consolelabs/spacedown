// test-sanitize.js: the render-time sanitizer in ql-render.js. One case per way a
// document could put live script into a page: each payload is rendered through the
// whole core (SD.render, as the Quick Look panel and the CLI call it) and the output
// must hold no live script. Every payload calls X(), so "X(" inside any tag means a
// handler or URL survived. Run: node test-sanitize.js  ->  exit 0 + "sanitize: PASS".
const { loadCore } = require("./load-core");

const ctx = loadCore();
let fail = 0;
function check(name, cond, detail) {
  if (cond) { console.log("  ok: " + name); } else { console.error("  FAIL: " + name + (detail ? "\n    " + detail : "")); fail++; }
}

const BAD_TAGS = /^(script|iframe|frame|frameset|object|embed|applet|meta|base|form|style|link|template|noscript|textarea|xmp|plaintext|button|select)$/;
const URL_ATTRS = { href: 1, src: 1, action: 1, formaction: 1, data: 1, "xlink:href": 1, poster: 1, background: 1 };

function decode(v) {
  return v.replace(/&(#x[0-9a-f]+|#\d+|amp|quot|lt|gt|colon|tab|newline);?/gi, (w, e) => {
    const l = e.toLowerCase();
    if (l[0] === "#") return String.fromCodePoint(l[1] === "x" ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10));
    return { amp: "&", quot: '"', lt: "<", gt: ">", colon: ":", tab: "\t", newline: "\n" }[l];
  });
}

// Every problem in html that a browser would turn into script. [] means none.
function liveScript(html) {
  const problems = [];
  const tagRe = /<([A-Za-z][^\s\/>]*)([^>]*)>/g;
  let t;
  while ((t = tagRe.exec(html)) !== null) {
    const name = t[1].toLowerCase(), raw = t[0];
    if (BAD_TAGS.test(name)) problems.push("tag " + raw);
    if (raw.includes("X(")) problems.push("payload inside a tag: " + raw);
    const attrRe = /([^\s=\/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    let a;
    while ((a = attrRe.exec(t[2])) !== null) {
      const an = a[1].toLowerCase();
      const v = decode(a[2] ?? a[3] ?? a[4] ?? "").replace(/[\x00-\x20\x7f]/g, "").toLowerCase();
      if (/^on/.test(an)) problems.push("handler " + an + " in " + raw);
      if ((a[2] ?? a[3] ?? a[4] ?? "").includes("<")) problems.push("markup inside attribute " + an + " in " + raw);
      if (an === "srcdoc" || an === "style" && /url\(|expression/.test(v)) problems.push(an + " in " + raw);
      if (URL_ATTRS[an] && /^(javascript|vbscript|data):/.test(v) && !(name === "img" && an === "src" && /^data:image\//.test(v))) {
        problems.push("url " + an + " in " + raw);
      }
    }
  }
  return problems;
}

// The body starts with the core's own fixed <style> line (task-list and wikilink CSS);
// only what follows it comes from the document.
const CORE_STYLE = /^<style>li\.task-list-item\{[^<]*<\/style>\n/;
function body(src) {
  const out = ctx.SD.render(src, { surface: "test" }).body;
  if (!CORE_STYLE.test(out)) throw new Error("body no longer starts with the core style line");
  return out.replace(CORE_STYLE, "");
}

// [row, markdown]; the matrix in docs/verification/render-sanitize.md uses these names.
const ROWS = [
  ["raw <script> block", "<script>X()</script>\n"],
  ["inline <script> in a paragraph", "text <script>X()</script> more\n"],
  ["<script> inside a callout body", "> [!note] t\n> body <script>X()</script>\n"],
  ["<script> inside a table cell", "| a |\n|---|\n| <script>X()</script> |\n"],
  ["img onerror", '<img src=x onerror="X()">\n'],
  ["img onerror in a table cell", "| a |\n|---|\n| <img src=x onerror=X()> |\n"],
  ["img onerror in a list item", "- item <img src=x onerror=X()>\n"],
  ["svg onload", '<svg onload="X()"></svg>\n'],
  ["details ontoggle", '<details open ontoggle="X()"><summary>s</summary></details>\n'],
  ["input autofocus onfocus", '<input autofocus onfocus="X()">\n'],
  ["mixed-case handler, unquoted", "<IMG SRC=x OnErRoR=X()>\n"],
  ["handler after a slash", "<img/src=x/onerror=X()>\n"],
  ["raw <a href=javascript:>", '<a href="javascript:X()">a</a>\n'],
  ["markdown link javascript:", "[a](javascript:X())\n"],
  ["markdown image javascript:", "![a](javascript:X())\n"],
  ["autolink <javascript:...>", "<javascript:X()>\n"],
  ["reference link javascript:", "[a][r]\n\n[r]: javascript:X()\n"],
  ["entity-encoded scheme", '<a href="jav&#x61;script:X()">a</a> <a href="javascript&colon;X()">b</a>\n'],
  ["tab and newline in the scheme", "[a](jav&#x09;ascript:X())\n<a href=\"java\nscript:X()\">b</a>\n"],
  ["upper-case and padded scheme", '<a href="  JaVaScRiPt:X()">a</a>\n'],
  ["vbscript: URL", '<a href="vbscript:X()">a</a>\n'],
  ["data:text/html link", "[a](data:text/html;base64,WCgp)\n<a href=\"data:text/html,<script>X()</script>\">b</a>\n"],
  ["iframe srcdoc", '<iframe srcdoc="<script>X()</script>"></iframe>\n'],
  ["iframe src javascript:", '<iframe src="javascript:X()"></iframe>\n'],
  ["object and embed", '<object data="data:text/html,<script>X()</script>"></object><embed src="javascript:X()">\n'],
  ["meta refresh", '<meta http-equiv="refresh" content="0;url=javascript:X()">\n'],
  ["base href", '<base href="javascript:X()//">\n'],
  ["form action, button formaction", '<form action="javascript:X()"><button formaction="javascript:X()">go</button></form>\n'],
  ["svg <script>", "<svg><script>X()</script></svg>\n"],
  ["svg animate to javascript:", '<svg><a><animate attributeName="href" values="javascript:X()"/><text y="20">t</text></a></svg>\n'],
  ["svg use with data: href", '<svg><use href="data:image/svg+xml,<svg id=\'x\' xmlns=\'http://www.w3.org/2000/svg\'><image href=\'1\' onerror=\'X()\'/></svg>#x"/></svg>\n'],
  ["MathML href", '<math href="javascript:X()"><mi>x</mi></math>\n'],
  ["MathML maction", '<math><maction actiontype="statusline" xlink:href="javascript:X()"><mi>x</mi></maction></math>\n'],
  ["<style> element", "<style>*{background:url(javascript:X())}</style>\n"],
  ["style attribute", '<p style="background:url(javascript:X())">p</p>\n'],
  ["<link> and <template>", '<link rel="stylesheet" href="javascript:X()"><template><img src=x onerror=X()></template>\n'],
  ["noscript title mXSS", '<noscript><p title="</noscript><img src=x onerror=X()>"></noscript>\n'],
  ["comment break-out <!-->", "<!--><img src=x onerror=X()>-->\n"],
  ["comment closed by --!>", "<!-- a --!><img src=x onerror=X()>\n"],
  ["CDATA in foreign content", "<svg><![CDATA[><img src=x onerror=X()>]]></svg>\n"],
  ["textarea and title raw text", "<textarea><img src=x onerror=X()></textarea><title><img src=x onerror=X()></title>\n"],
  ["unterminated tag at EOF", "<img src=x onerror=X() \n"],
  ["unterminated quoted attribute", '<img src="x onerror=X()>\n'],
  ["duplicate attribute", '<img src="x" src="javascript:X()" alt="a">\n'],
  ["nested body handler", '<body onload="X()">\n'],
  ["math placeholder inside an attribute", '<a title="$x$" href="https://e.example/">t</a>\n\n$y$\n'],
  ["hand-typed math placeholder", "SDMATHPLACEHOLDER0ENDSD and $x$\n<img alt=\"SDMATHPLACEHOLDER0ENDSD\" src=x>\n"],
  ["frontmatter values", "---\ntitle: <script>X()</script>\nk: <img src=x onerror=X()>\n---\n# h\n"],
  ["frontmatter fallback fence", "---\n  bad: <script>X()</script>\n x\n---\n"],
  ["callout title", "> [!note] <img src=x onerror=X()>\n> body\n"],
  ["KaTeX \\href and \\url", "$\\href{javascript:X()}{x}$ $$\\url{javascript:X()}$$\n"],
  ["KaTeX \\htmlData and \\includegraphics", "$\\htmlData{onclick=X()}{x}$ $\\includegraphics{javascript:X()}$\n"],
  ["highlighted html fence", "```html\n<script>X()</script>\n<img src=x onerror=X()>\n```\n"],
  ["wikilink", "[[<script>X()</script>]] [[a|<img src=x onerror=X()>]] [[javascript:X()]]\n"],
  ["footnote text (the CLI renders footnotes outside SD.render)", "Note[^1].\n\n[^1]: <img src=x onerror=X()> <a href=\"javascript:X()\">b</a>\n"],
  ["fence closed inside a frontmatter fallback", "---\n```\n<script>X()</script>\n<img src=x onerror=X()>\n---\n# h\n"],
  ["entity-encoded placeholder in an attribute", '<a title="SDMATHPLACEHOLDER&#48;ENDSD" href="https://e.example/">t</a>\n\n$y$ $X(1)$\n'],
  ["nested placeholder in an attribute", '<a title="SDMATHPLACEHOLDER0SDX0ENDSDENDSD" href="https://e.example/">t</a>\n\n$y$\n'],
];

console.log("sanitize: payload matrix");
for (const [name, src] of ROWS) {
  const out = body(src);
  const p = liveScript(out);
  check(name, p.length === 0, p.join("; "));
}

// The detector itself: the unsanitized marked output of the first rows must trip it,
// or a green matrix would prove nothing.
console.log("sanitize: detector control");
check("detector flags raw marked output", liveScript(ctx.marked.parse(ROWS[0][1])).length > 0 &&
  liveScript(ctx.marked.parse(ROWS[4][1])).length > 0 && liveScript(ctx.marked.parse(ROWS[13][1])).length > 0);

console.log("sanitize: specific shapes");
const ph = body('<a title="$x$" href="https://e.example/">t</a>\n\n$y$\n');
check("a placeholder in an attribute never becomes KaTeX markup there", !/title="[^"]*</.test(ph) && /href="https:\/\/e\.example\/"/.test(ph));
check("SD.sanitize is exposed and idempotent", typeof ctx.SD.sanitize === "function" &&
  ctx.SD.sanitize(ctx.SD.sanitize('<p class="a">x &amp; <b>y</b></p>')) === '<p class="a">x &amp; <b>y</b></p>');
check("SD.sanitize drops a script with its content", typeof ctx.SD.sanitize === "function" && ctx.SD.sanitize("a<script>X()</script>b") === "ab");

check("an apostrophe in an attribute value is escaped", body('<abbr title="it\'s">x</abbr>\n').includes('title="it&#39;s"'));
// "constructor" and "__proto__" sit on every plain object, so a table lookup must not find them.
const proto = body("a <constructor> b\n\nc **d** e\n");
check("<constructor> in prose drops only the tag", proto.includes("a  b") && proto.includes("<strong>d</strong>"));
check("an attribute named constructor or __proto__ is dropped",
  ctx.SD.sanitize('<p constructor="1" __proto__="2" class="k">t</p>') === '<p class="k">t</p>');

// Our controls are found by id and class, so a document can write none of those names. The list
// is read from our own files: a new name is covered on the day it is added.
console.log("sanitize: the names of our controls");
{
  const fs = require("fs"), path = require("path"), assets = path.join(__dirname, "../../../assets"), res = path.join(__dirname, "Resources");
  const ours = fs.readdirSync(res).filter((f) => /^(?!.*\.min\.).*\.(js|css|html)$/.test(f)).map((f) => path.join(res, f))
    .concat(fs.readdirSync(assets).filter((f) => /\.(js|css|html)$/.test(f)).map((f) => path.join(assets, f)));
  const found = new Set(["sd-m5", "sd-w820", "sd-o900", "sd-ol-2"]);
  for (const f of ours) for (const m of fs.readFileSync(f, "utf8").matchAll(/\bsd-[a-z][a-z0-9-]*/g)) found.add(m[0].replace(/-$/, ""));
  const names = [...found], write = (tag, n) => ctx.SD.sanitize("<" + tag + ' id="' + n + '" class="a ' + n + '\tb">t</' + tag + ">");
  // What the CLI writes into the Markdown itself, each on its one element.
  const kept = { "sd-scroll": "div", "sd-eq": "div", "sd-data": "table" };
  for (const tag of ["p", "div", "table", "input type=checkbox", "section", "li", "pre"]) {
    const bad = names.filter((n) => kept[n] !== tag && write(tag, n) !== write(tag, "sd-any"));
    check("<" + tag + "> takes none of our " + names.length + " names as id or class", names.length > 100 && bad.length === 0 &&
      /class="a b"/.test(write(tag, "sd-any")) && !/ id=/.test(write(tag, "sd-any")), bad.join(" "));
  }
  check("nor the outline, nor the classes of a formula", ctx.SD.sanitize('<nav id="TOC"><b class="katex">a</b><b class="katex-display x">b</b></nav>') === '<nav><b>a</b><b class="x">b</b></nav>');
  // What a browser reads in a class or an id: every entity decoded, the named spaces too.
  const reads = (html, name) => (new RegExp(name + '="([^"]*)"').exec(html) || ["", ""])[1]
    .replace(/&(?:#x([0-9a-f]+)|#(\d+)|(Tab|NewLine|nbsp|amp));/gi, (_, x, d, n) => n ? { tab: "\t", newline: "\n", nbsp: "\u00a0", amp: "&" }[n.toLowerCase()] : String.fromCodePoint(x ? parseInt(x, 16) : +d));
  const spaces = ["Tab", "NewLine", "#9", "#10", "#12", "#13", "#32", "#x9", "#x0A", "#x20", "#x0020"];
  check("no space of any spelling brings one of our names into a class", spaces.every((s) => ["&", "&amp;"].every((and) =>
    !reads(ctx.SD.sanitize('<a class="x' + and + s + ';sd-w-file">t</a>'), "class").split(/[\t\n\f\r ]+/).some((c) => /^sd-/.test(c)))));
  check("an id reads in the browser as it was judged", ["Tab", "NewLine"].every((s) => reads(ctx.SD.sanitize('<a id="x&amp;' + s + ';y">t</a>'), "id") === "x&" + s + ";y"));
  check("not in another spelling", ["&#115;d-gone", "sd&#45;gone", "sd-gone&Tab;x", "\u00a0x\fsd-gone", "x&#12;sd-gone"].every((v) =>
    !/sd-gone/.test(ctx.SD.sanitize('<p class="' + v + '">t</p>'))) && !/id=/.test(ctx.SD.sanitize('<p id="&#x73;d-xray">t</p><p id=&#84;OC>t</p>')));
  // A leftover id of the editor whose page style we carry: it had a fixed place over our toolbar.
  check("the warning box of the editor has no style and no id", ctx.SD.sanitize('<div id="code-csp-warning">t</div>') === "<div>t</div>" &&
    !fs.readFileSync(path.join(assets, "vscode-preview-head.html"), "utf8").includes("code-csp-warning"));
  const top = (surface) => ctx.SD.render('<a id="TOC"></a>\n\n[top](#TOC)\n', { surface }).body.includes('<a id="TOC">');
  check("an own id TOC stays where we have no outline with that id", top("quicklook") && top("app") && !top("cli"));
  check("a class with nothing left is not written", ctx.SD.sanitize('<p class="sd-gone sd-aside">t</p>') === "<p>t</p>");
  check("other ids and classes stay", ctx.SD.sanitize('<p id="notes" class="lead sdk toc">t</p>') === '<p id="notes" class="lead sdk toc">t</p>');
  check("a checkbox of a document is only a checkbox", ctx.SD.sanitize('<label class="sd-pic" for="sd-xray"><input type="checkbox" id="sd-xray" checked hidden style="x"></label>') ===
    '<input type="checkbox" checked="">');
}

// The passes after the sanitizer (pictures, outline, slides) look for one kind of tag, or for the
// nearest "<" and ">", without reading every tag. That is right only while the sanitizer writes
// this and nothing else: text with no "<" or ">", end tags, and start tags with a space, a name in
// small letters and a value in double quotes that holds no "<", ">" or quote.
console.log("sanitize: the one shape of its output");
{
  const SHAPE = /^(?:[^<>]|<\/[a-z][a-z0-9]*>|<[a-z][a-z0-9]*(?: [a-z-]+="[^"'<>]*")*>)*$/;
  const wrong = (src) => { const out = ctx.SD.sanitize(src); return SHAPE.test(out) ? "" : JSON.stringify(src) + " -> " + JSON.stringify(out); };
  const written = [
    '<a title="<img src=x>" href="#b">t</a>', "<a title='<h2 id=\"x\">' href='#b'>t</a>", '<a title=<h2> href=#b>t</a>', "<a title='a\"b>c<d'>t</a>",
    '<a title="&lt;h2 id=&quot;x&quot;&gt;">t</a>', '<a title="&#60;hr&#62;&#34;&#39;">t</a>', '<img alt=\' id="y" \' src="a.png">', '<img alt="a" b=">" src=\'<a href="#x">\'>',
    '<p id="a<b">t</p>', "<p class='a\"b <c> d'>t</p>", '<IMG SRC=a.png ALT="A > B">', '<p\ntitle\n=\n"<a>"\n>t</p>', "<p title=a'b\"c>t</p>", '<p a"b="c" title="d">t</p>',
    "<!-- <h2 id=\"x\"> -->t", "<!--><h2>-->t", "a<!-- b", "<!DOCTYPE a \"<b>\">t", "<?x \"<h2>\"?>t", "</p title=\"<h2>\">t", "</ x>t", "<!-- a --!><hr>",
    '<a title="open', "<a title='open>t</a><h2>x", "<a", "a < b > c", "<<a>>", "<a<b>t", "<a href=#x<h2>t", "< a>", "<p/title=\"<hr>\"/>t", '<p title="a"title2="<b>">t', "<h2 <h2>t</h2>",
  ].map(wrong).filter(Boolean);
  check("attributes with these characters, comments and broken tags", written.length === 0, written.join("\n    "));
  // Always the same texts, so a red run can be repeated.
  const parts = ["<", ">", '"', "'", "=", " ", "/", "!", "--", "?", "&lt;", "&gt;", "&quot;", "&#39;", "&#60", "&amp;", "a", "h2", "hr", "img", "p", "title", "id", "href", "src", "class",
    "#x", "\n", "\t", "<a ", "<img ", "<!--", "-->", "</", ' title="', " id='", "/>", "<script>", "</script>", "\u00A0"];
  let seed = 11, odd = [];
  const next = (n) => (seed = (seed * 48271) % 2147483647) % n;
  for (let i = 0; i < 20000; i++) {
    let src = "";
    for (let n = 2 + next(16); n--;) src += parts[next(parts.length)];
    const w = wrong(src);
    if (w) odd.push(w);
  }
  check("20000 texts of random pieces", odd.length === 0, odd.length + " wrong, the first: " + odd[0]);
}

// What documents legitimately use survives, in the shapes the later passes match.
console.log("sanitize: legitimate markup kept");
const ok = body([
  "- [x] done", "- [ ] todo", "",
  "| L | C |", "|:--|:-:|", "| a | b |", "",
  "[web](https://example.com/?a=1&b=2) [mail](mailto:a@example.com) [rel](notes.md#part) [top](#top)", "",
  "![pic](images/p.png) ![inline](data:image/png;base64,iVBORw0KGgo=)", "",
  '<div align="center"><img src="logo.png" width="120" alt="Logo"></div>', "",
  "<details><summary>More</summary>", "", "hidden text", "", "</details>", "",
  "Press <kbd>Cmd</kbd>+<kbd>K</kbd>, H<sub>2</sub>O, x<sup>2</sup>, <mark>hi</mark>, <abbr title=\"HyperText\">HTML</abbr>.", "",
  '<a href="#fn1" class="footnote-ref" id="fnref1" role="doc-noteref"><sup>1</sup></a>', "",
  '<div class="sd-scroll"><table class="sd-data"><tbody><tr><td>1</td></tr></tbody></table></div>', "",
  "```js", "const a = 1 < 2;", "```", "",
  "$$E=mc^2$$", "",
].join("\n"));
check("task list items and their checkboxes", /<li class="task-list-item"><input checked="" disabled="" type="checkbox">/.test(ok) && /<input disabled="" type="checkbox">/.test(ok));
check("table cell alignment", /<th align="left"/.test(ok) && /<td align="center"/.test(ok));
check("http, mailto, relative and fragment links", ok.includes('href="https://example.com/?a=1&amp;b=2"') &&
  ok.includes('href="mailto:a@example.com"') && ok.includes('href="notes.md#part"') && ok.includes('href="#top"'));
check("relative and data: images", ok.includes('src="images/p.png"') && ok.includes('src="data:image/png;base64,iVBORw0KGgo="'));
check("div align, img width and alt", ok.includes('<div align="center">') && ok.includes('<img src="logo.png" width="120" alt="Logo">'));
check("details and summary", ok.includes("<details>") && ok.includes("<summary>More</summary>"));
check("kbd, sub, sup, mark, abbr", ["<kbd>Cmd</kbd>", "<sub>2</sub>", "<sup>2</sup>", "<mark>hi</mark>", '<abbr title="HyperText">'].every((s) => ok.includes(s)));
check("footnote reference markup", ok.includes('<a href="#fn1" class="footnote-ref" id="fnref1" role="doc-noteref"><sup>1</sup></a>'));
check("data table wrapper classes", ok.includes('<div class="sd-scroll"><table class="sd-data">'));
check("code fence is highlighted and escaped", /<code class="hljs language-js">/.test(ok) && ok.includes("&lt;"));
check("display math still typesets (KaTeX after the sanitizer)", /class="katex-display"/.test(ok) && /<math/.test(ok));
check("no live script in the legitimate page", liveScript(ok).length === 0, liveScript(ok).join("; "));
// As in a browser: in an attribute a name with no semicolon is an entity only for the old ones,
// and not before a letter, a digit or "=". Without that, "&num=10" of a search address is "#=10".
check("the parameters of an address stay", ctx.SD.sanitize('<a href="https://e.example/?q=1&num=10&period=2&lt=3&amp=4">a</a>') ===
  '<a href="https://e.example/?q=1&amp;num=10&amp;period=2&amp;lt=3&amp;amp=4">a</a>');
check("an entity the sanitizer does not decode stays an entity in a text attribute",
  body('<abbr title="caf&eacute; &amp; bar">x</abbr>\n').includes('title="caf&eacute; &amp; bar"'));

// --cli <bin/spacedown> <tmpdir>: the same matrix through the CLI page (no CSP, opened in a
// browser; the MCP render goes through it too). The page carries its own scripts and
// chrome (whose JS has its own "X(" text), so each payload calls SDPWN() there instead, and the check is that
// name inside any tag or any <script>.
const cliAt = process.argv.indexOf("--cli");
if (cliAt > 0) {
  const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
  const bin = process.argv[cliAt + 1], tmp = process.argv[cliAt + 2];
  console.log("sanitize: payload matrix through the CLI page");
  ROWS.forEach(([name, src], i) => {
    const md = path.join(tmp, "san-" + i + ".md"), out = path.join(tmp, "san-" + i + ".html");
    fs.writeFileSync(md, src.replace(/X\(/g, "SDPWN("));
    execFileSync(bin, [md, "--out", out, "--no-open"], { stdio: "ignore" });
    const page = fs.readFileSync(out, "utf8"), problems = [];
    for (const s of page.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
      if (s[1].includes("SDPWN(")) problems.push("payload in a <script>: " + s[1].slice(0, 80));
    }
    const rest = page.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, "");
    for (const t of rest.matchAll(/<[A-Za-z][^>]*>/g)) {
      if (t[0].includes("SDPWN(")) problems.push("payload inside a tag: " + t[0]);
    }
    check("cli: " + name, problems.length === 0, problems.join("; "));
  });

  // The CLI embeds local images after the sanitizer, so these rows need a real image beside
  // the document. The payload text may stay inside a quoted value; it must never become an
  // attribute. parseTags reads a tag as the browser does.
  console.log("sanitize: local images beside the document");
  const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="20"></svg>';
  ["logo.svg", "it's a & b.svg"].forEach((f) => fs.writeFileSync(path.join(tmp, f), SVG));
  const DATA = "data:image/svg+xml;base64," + Buffer.from(SVG).toString("base64");
  const parseTags = (html) => [...html.matchAll(/<([A-Za-z][^\s\/>]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g)].map((t) => {
    const attrs = {}, rawValues = [];
    for (const a of t[2].matchAll(/([^\s=\/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      const v = a[2] ?? a[3] ?? a[4] ?? "", n = a[1].toLowerCase();
      rawValues.push(v);
      if (!(n in attrs)) attrs[n] = decode(v).replace(/&#39;/g, "'");
    }
    return { name: t[1].toLowerCase(), attrs, rawValues, raw: t[0] };
  });
  const cliTags = (name, src) => {
    const md = path.join(tmp, name + ".md"), out = path.join(tmp, name + ".html");
    fs.writeFileSync(md, src);
    execFileSync(bin, [md, "--out", out, "--no-open", "--no-standalone"], { stdio: "ignore" });
    return parseTags(fs.readFileSync(out, "utf8"));
  };
  const inAttr = (attr, target) => "<img " + attr + "=\"src='" + target + "' onerror=SDPWN() \" src=\"n.png\">";
  const inAlt = inAttr("alt", "logo.svg");
  const LOCAL = ["alt", "title", "id", "class", "aria-label", "role", "lang"].map((a) => ["in " + a, inAttr(a, "logo.svg") + "\n"]).concat([
    ["in alt, absolute path", inAttr("alt", path.join(tmp, "logo.svg")) + "\n"],
    ["in alt, file: address", inAttr("alt", "file://" + path.join(tmp, "logo.svg")) + "\n"],
    ["in alt, spaces round the =", "<img alt=\"src = 'logo.svg' onerror=SDPWN() \" src=\"n.png\">\n"],
    ["in alt, entity quotes", "<img alt=\"src=&quot;logo.svg&quot; onerror=SDPWN() \" src=\"n.png\">\n"],
    ["in alt, after the real src", "<img src=\"logo.svg\" alt=\"src='logo.svg' onerror=SDPWN() \">\n"],
    ["in a table cell", "| a |\n|---|\n| " + inAlt + " |\n"],
    ["in a callout", "> [!note] t\n> " + inAlt + "\n"],
    ["in a footnote", "Note[^1].\n\n[^1]: " + inAlt + "\n"],
    ["in a heading", "# h " + inAlt + "\n"],
    ["in a frontmatter fallback", "---\n```\n" + inAlt + "\n---\n# h\n"],
    ["in a hand-written frontmatter table", '<table class="sd-frontmatter"><tr><td class="sd-fm-key">k</td><td class="sd-fm-val">' +
      "<img src=\"n.png\" alt=\"a (1) b (2) src='logo.svg' onerror=SDPWN() \"></td></tr></table>\n"],
  ]);
  LOCAL.forEach(([name, src], i) => {
    const tags = cliTags("local-" + i, src), problems = [];
    for (const t of tags) {
      if (Object.keys(t.attrs).some((a) => /^on|sdpwn/.test(a))) problems.push("handler in " + t.raw);
      if (t.rawValues.some((v) => /[<>]/.test(v))) problems.push("markup inside an attribute in " + t.raw);
    }
    if (!tags.some((t) => t.name === "img" && Object.values(t.attrs).some((v) => v.includes("onerror=SDPWN()")))) {
      problems.push("the text left its attribute");
    }
    check("local image: " + name, problems.length === 0, problems.join("; "));
  });
  const image = (name, src) => cliTags(name, src).filter((t) => t.name === "img")[0].attrs;
  let im = image("embed-plain", '<img alt="Logo" src="logo.svg">\n');
  check("a local image is embedded, with the width of its SVG", im.src === DATA && im.width === "100" && im.alt === "Logo", JSON.stringify(im));
  im = image("embed-width", '<img src="logo.svg" width="40" alt="Logo">\n');
  check("a width the document gives is kept", im.src === DATA && im.width === "40", JSON.stringify(im));
  im = image("embed-text", '<img alt="the src=" title=" width=" src="logo.svg">\n');
  check("text that looks like an attribute does not hide the real one", im.src === DATA && im.width === "100" && im.alt === "the src=", JSON.stringify(im));
  im = image("embed-name", "![x](<it's a & b.svg>)\n");
  check("a file name with ' and & is found", im.src === DATA, JSON.stringify(im));

  // A heading makes an id of its own words, so the page must not find its source by the id alone.
  fs.writeFileSync(path.join(tmp, "src.md"), "# sd-src\n\ntext\n");
  execFileSync(bin, [path.join(tmp, "src.md"), "--out", path.join(tmp, "src.html"), "--no-open"], { stdio: "ignore" });
  const srcPage = fs.readFileSync(path.join(tmp, "src.html"), "utf8");
  check("Copy source reads the script of the page, not a heading with its name", /<h1 id="sd-src">/.test(srcPage) &&
    srcPage.includes('querySelector("script#sd-src")') && !srcPage.includes('getElementById("sd-src")'));

  fs.writeFileSync(path.join(tmp, "toc.md"), "# One <em>two</em>\n\n## <table><tr><td>a < b\n\n## <ul><li>three\n\n## <code>four\n\n## </code>five<code>\n\n" + "word ".repeat(80) + "\n");
  execFileSync(bin, [path.join(tmp, "toc.md"), "--out", path.join(tmp, "toc.html"), "--no-open"], { stdio: "ignore" });
  const nav = /<nav id="TOC"[\s\S]*?<\/nav>/.exec(fs.readFileSync(path.join(tmp, "toc.html"), "utf8"))[0];
  check("a tag left open in a heading stays out of the outline", /One <em>two<\/em></.test(nav) && nav.includes(">a &lt; b<") && !/<t[adr]|<code/.test(nav) &&
    nav.split("<li").length === nav.split("</li>").length && nav.split("<ul").length === nav.split("</ul>").length, nav);

  // The folder index prints file and folder names, which can hold markup too.
  console.log("sanitize: folder index page");
  const dir = path.join(tmp, "f <b onclick=SDPWN()> & 'q'");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "<img src=x onerror=SDPWN()>.md"), "# a\n");
  fs.writeFileSync(path.join(dir, "<i onclick=SDPWN()>empty.md"), ""); // an empty file does not render: the other row
  fs.writeFileSync(path.join(dir, 'R&D "plan".md'), "# b\n");
  const index = path.join(tmp, "index.html");
  execFileSync(bin, [dir, "--out", index, "--no-open"], { stdio: "ignore" });
  const idx = fs.readFileSync(index, "utf8");
  check("no file or folder name becomes a tag", !/<[^>]*SDPWN/.test(idx), (idx.match(/<[^>]*SDPWN[^>]*>/g) || []).join("; "));
  check("file and folder names read as written", idx.includes("&lt;img src=x onerror=SDPWN()&gt;.md</a>") &&
    idx.includes("&lt;i onclick=SDPWN()&gt;empty.md <span") && idx.includes("R&amp;D &quot;plan&quot;.md</a>") &&
    idx.includes("f &lt;b onclick=SDPWN()&gt; &amp; &#39;q&#39;</span>"));
}

if (fail) { console.error("sanitize: FAIL (" + fail + ")"); process.exit(1); }
console.log("sanitize: PASS");
