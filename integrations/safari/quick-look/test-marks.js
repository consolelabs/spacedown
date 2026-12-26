// test-marks.js: the line marks of "Copy with place" (docs/contract-r1.md, "Line marks").
// Without its marks a page is the page of before, a mark names the line its words stand on, and no
// folder and no document can get into one.
// Run: node integrations/safari/quick-look/test-marks.js [Resources folder of an older version]
"use strict";
const fs = require("fs"), path = require("path"), cp = require("child_process");
const { loadCore } = require("./load-core");
const ROOT = path.join(__dirname, "../../..");
let failed = 0;
function ok(name, pass, more) {
  console.log((pass ? "  ok   " : "  FAIL ") + name + (pass || !more ? "" : "\n       " + more));
  if (!pass) failed++;
}
const core = loadCore(), before = process.argv[2] ? loadCore(path.resolve(process.argv[2])) : core;
const NAME = "a note.md", NOW = 1.7e12;
function page(src, settings, name = NAME) { return core.SD.render(src, settings || {}, { now: NOW, name }); }

// The html without its marks, and the marks: [{ line, text }]. A mark on a real link stays a link.
function split(html) {
  const marks = [], open = [];
  let nested = 0;
  const out = html.replace(/<a data-l="([^"]*):(\d+)(?:-(\d+))?"([^>]*)>|<a\b[^>]*>|<\/a>|<[^>]*>|[^<]+|</g, (all, name, line, last, rest) => {
    if (all === "</a>") { const m = open.pop(); return m && m.ours ? "" : all; }
    if (line === undefined) {
      if (/^<a\b/.test(all)) open.push({});
      else open.forEach((m) => { m.text = (m.text || "") + (all === "<" ? "" : all); });
      return all;
    }
    if (open.length) nested++;
    const m = { name, line: +line, last: +(last || line), text: "", ours: !rest };
    marks.push(m);
    open.push(m);
    return rest ? "<a" + rest + ">" : "";
  });
  return { html: out, marks, nested, open: open.length };
}
const plain = (s) => s.replace(/<[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

const docs = cp.execFileSync("git", ["ls-files", "*.md"], { cwd: ROOT, encoding: "utf8" }).trim().split("\n")
  .map((f) => path.join(ROOT, f)).filter(fs.existsSync);
const OFF = {};
core.SD.READING_KEYS.forEach((k) => { OFF[k] = false; });
const SETTINGS = [["as it comes", {}], ["X-ray on", { xrayEnabled: true }], ["outline and the rest of Reading off", OFF],
  ["X-ray rules off", { xrayDashes: false, xrayLongSentences: false, xrayFillers: false, xrayTicketIds: false }], ["in the browser", { surface: "cli" }]];
let total = 0;
for (const [label, settings] of SETTINGS) {
  const differ = [], nests = [];
  for (const f of docs) {
    const src = fs.readFileSync(f, "utf8"), now = page(src, settings), old = before.SD.render(src, settings, { now: NOW });
    const got = split(now.body);
    total += got.marks.length;
    if (got.html !== old.body || now.chrome !== old.chrome || now.top !== old.top || now.height !== old.height || now.memory !== old.memory || now.attrs !== old.attrs) differ.push(path.relative(ROOT, f));
    // The look of the marks, and in the browser that of the button (place.js).
    if (now.css.replace(/\n?a\[data-l\][^\n]*$/, "").replace(/\n?\.sd-place\{[^\n]*$/, "") !== old.css) differ.push(path.relative(ROOT, f) + " (css)");
    if (got.nested || got.open) nests.push(path.relative(ROOT, f));
  }
  ok(`${docs.length} documents, ${label}: without the marks the page of before`, docs.length > 50 && !differ.length, differ.join(", "));
  ok(`${docs.length} documents, ${label}: no link in a link`, !nests.length, nests.join(", "));
}
ok("no plug-in failed", core.SD.errors.length === 0, core.SD.errors.join("; "));

// The words of a mark stand on its line.
const wrong = [], bare = [];
for (const f of docs) {
  const src = fs.readFileSync(f, "utf8"), lines = src.split("\n"), marks = split(page(src).body).marks, seen = new Set(marks.map((m) => m.line));
  for (const m of marks) {
    if (/class="katex/.test(m.text)) continue;
    const words = (plain(m.text).replace(/&#?\w+;/g, " ").match(/[\p{L}\p{N}]+/gu) || []).slice(0, 4);
    if (!words.every((w) => (lines[m.line - 1] || "").toLowerCase().includes(w.toLowerCase()))) wrong.push(`${path.relative(ROOT, f)}:${m.line} ${m.text.slice(0, 60)}`);
  }
  // Prose without a mark: a line that starts with a letter, outside HTML, formulas and front
  // matter. Beside a picture and in a diagram there is none.
  if (!/^---|<[a-z]|\$\$|^```mermaid/m.test(src)) lines.forEach((l, i) => { if (/^\p{L}/u.test(l) && !/!\[/.test(l) && !/^\[[^\]]*\]:/.test(l) && !seen.has(i + 1)) bare.push(`${path.relative(ROOT, f)}:${i + 1} ${l.slice(0, 60)}`); });
}
ok(`${total} marks, each names the line of its words`, total > 10000 && !wrong.length, wrong.slice(0, 5).join("\n       ") + `\n       ${wrong.length} in all`);
ok("every line of plain prose has a mark", !bare.length, bare.slice(0, 5).join("\n       ") + `\n       ${bare.length} in all`);

// The same with random texts, always the same ones: every word is there once, so its line is known.
let seed = 11;
const next = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
const PIECES = ["W", "W", "W W", "**W**", "**W\nW**", "`W`", "`W\nW`", "[W](x)", "[W\nW](x)", "[[W]]", "\n", "\n", "\n", "\n\n", "\n\n", "\n- W", "\n  - W", "\n    W", "\n  W", "\n1. W", "\n> W",
  "\n> > W", "\n>\n", "\n# W\n", "\nW\n===\n", "\n---\n", "\n```js\nW\n```\n", "\n```\nW\nW\n", "\n```\n", "\n| W | W |\n|---|---|\n| W | W |\n", "\n[W]: x\n", "\n\n[W]: x\n", "\n$$\nx\n$$\n", "$$\nx$$", "\\\n", "  \n", "\t", "\r\n",
  "\n> [!note] W\n> W", "<b>", "</b>", "<!-- W\n -->", "\n<div>\nW\n</div>\n", "![W](x)", "\n- [ ] W", "\\*", "_W W_", "~~W~~", "&amp;"];
const off = [];
for (let i = 0; i < 8000; i++) {
  let src = "", n = 0;
  for (let k = 2 + next(14); k--;) src += PIECES[next(PIECES.length)].replace(/W/g, () => "w" + n++ + "w") + (next(3) ? "" : " ");
  const now = split(page(src).body), at = src.split(/\r\n|\n|\r/);
  if (now.html !== before.SD.render(src, {}, { now: NOW }).body) off.push("page: " + JSON.stringify(src));
  for (const m of now.marks) {
    const words = plain(m.text).match(/w\d+w/g) || [], over = at.slice(m.line - 1, m.last).join("\n");
    const w = words.find((x) => !over.includes(x)) || (words[0] && !(at[m.line - 1] || "").includes(words[0]) && words[0]);
    if (w) { off.push(`lines ${m.line} to ${m.last} for ${w}: ${JSON.stringify(src)}`); break; }
  }
}
ok("8000 random texts: the page of before, and each mark on the lines of its words", !off.length, off.sort((a, b) => a.length - b.length).slice(0, 6).join("\n       ") + `\n       ${off.length} in all`);

function lines(src, settings) { return split(page(src, settings).body).marks.map((m) => m.line + (m.last > m.line ? "-" + m.last : "") + " " + plain(m.text).trim()).join(" / "); }
[
  ["a paragraph of three lines", "one\ntwo\n**three\nfour** five", "1 one / 2 two / 3 three / 4 four / 4 five"],
  ["front matter", "---\ntitle: x\n---\n\nwords", "5 words"],
  ["front matter that is no table", "---\n- odd\n---\nwords", "4 words"],
  ["Windows line ends", "one\r\n\r\ntwo\r\n", "1 one / 3 two"],
  ["a formula of four lines", "one\n\n$$\na\n$$\n\ntwo", "1 one / 3-5 aaa / 7 two"],
  ["a list in a list", "- one\n\n  two\n- three\n  - four\n  - five", "1 one / 3 two / 4 three / 5 four / 6 five"],
  ["open tasks", "- [ ] one\n- [x] two\n\n- [ ] three", "1 one / 2 two / 4 three"],
  ["a table", "a\n\n| b | c |\n|---|---|\n| d | e |\n| f |  |", "1 a / 3 b / 3 c / 5 d / 5 e / 6 f"],
  ["code with a coloured text over two lines", "```js\nlet a = `x\ny`;\n\nb()\n```", "2 let / 2  a = / 2 `x / 3 y` / 3 ; / 5 b()".replace("2  a", "2 a")],
  ["code in a quote in a list", "- a\n\n  > ```\n  > b\n  > ```", "1 a / 4 b"],
  ["indented code", "a\n\n    b\n    c", "1 a / 3 b / 4 c"],
  ["a callout", "> [!note] Title\n> one\n> two", "1 Note · Title / 2 one / 3 two"],
  ["a link keeps its address and gets the place", "see [this\npage](https://a.example) now", "1 see / 1-2 thispage / 2 now"],
  ["code words over two lines", "one `two\nthree` four", "1-2 one two three / 2 four"],
  ["a definition and a comment take their lines", "[a]: https://b.example\n<!-- x\ny -->\n\none", "5 one"],
  ["words beside a picture", "![a](b.png) one\ntwo", "2 two"],
  ["words in a link written as HTML", "<a href=\"x\">one</a> two", "1 two"],
  ["a link written as HTML without an end", "one\n\n<a name=\"x\">\n\ntwo\n\n</a>\n\nthree", "1 one / 9 three"]
].forEach(([label, src, want]) => { const got = lines(src); ok(label, got === want, `${JSON.stringify(got)}\n       ${JSON.stringify(want)}`); });

ok("no name, no marks", !/data-l/.test(page("words", {}, "").body + page("words", {}, "").css));
const long = "word ".repeat(39999);
ok("marks up to 200,000 characters, none above", /data-l/.test(page(long + "12345").body) && !/data-l/.test(page(long + "123456").body));
// The browser page changes some lines before the core gets them, so it says which line each one was.
function told(src, list) { return split(core.SD.render(src, {}, { now: NOW, name: NAME, lines: list }).body).marks.map((m) => m.line + (m.last > m.line ? "-" + m.last : "") + " " + m.text).join(" / "); }
[
  ["the lines the host tells", "one\n\ntwo\nthree\n\n```\na\n\nb\n```", [1, 2, 7, 8, 9, 10, 11, 12, 13, 14], "1 one / 7 two / 8 three / 11 a / 13 b"],
  ["with front matter", "---\ntitle: x\n---\n\nwords", [1, 2, 3, 4, 9], "9 words"],
  ["a link over told lines", "[a\nb](c)", [4, 6], "4-6 a<br>b"],
  ["a line the host does not name gets no number", "one\n\ntwo", [5], "5 one / 0 two"],
  ["a list that is none", "one\n\ntwo", "no list", "1 one / 3 two"],
  ["a list with other things in it", "one\n\ntwo", [1, "2", 3], "1 one / 3 two"]
].forEach(([label, src, list, want]) => { const got = told(src, list); ok(label, got === want, `${JSON.stringify(got)}\n       ${JSON.stringify(want)}`); });

{
  // Both at once: the page changed the lines, and the .mdx rewrite takes some out.
  const body = core.SD.render("import A from 'a'\n\n<Note>\nwords\n</Note>\n\nend", {}, { now: NOW, name: "n.mdx", lines: [4, 5, 6, 17, 18, 19, 20] }).body;
  const got = [...body.matchAll(/data-l="n\.mdx:(\d+)">([^<]*)/g)].map((m) => m[1] + " " + m[2]).join(" / ");
  ok("told lines in an .mdx file", got === "6 Note / 17 words / 20 end", got);
}

ok("a bare body has none", !/data-l/.test(core.SD.render("words", {}, { name: NAME, bodyOnly: true }).body));
ok("only the last part of a path", /data-l="n\.md:1"/.test(page("words", {}, "/Volumes/Disk/Secret folder/n.md").body) && !/Secret/.test(JSON.stringify(page("words", {}, "/Volumes/Disk/Secret folder/n.md"))));
ok("a name with signs of HTML stays a name", page("words", {}, 'a" onclick="x<b>&.md').body.includes('<a data-l="a&quot; onclick=&quot;x&lt;b&gt;&amp;.md:1">words</a>'));
ok("a document with a sign in it gets no marks", !/data-l/.test(page("one \x01 two\x02 three").body));
[["&#1;9&#2;", "an entity"], ["\n\none\n\n", "an attribute over a paragraph"]].forEach(([value, label]) => {
  const body = page(`<div title="${value}">x</div>\n\ntwo`).body;
  ok(label + " leaves no mark in an attribute", !/<[^>]*[\x01-\x05]/.test(body) && !/title="[^"]*<a/.test(body), body);
});
// An address keeps its place, as a browser reads it: such characters go at its start, and are %01 in it.
const signs = page('<img src="&#1;&#31;//e.example/a&#2;.png"> <a href="&#3;b.md">x</a> <a href="&#1;java&#2;script:alert(1)">y</a>').body;
ok("an address with a sign in it stays an address", signs.includes("e.example/a%02.png") && signs.includes('href="b.md"') && !/script:/.test(signs) && !/[\x01-\x05]/.test(signs), signs);
process.exit(failed ? 1 : 0);
