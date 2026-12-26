// test-mdx.js: .mdx files (Resources/mdx.js), rule by rule. docs/contract-r1.md, "MDX files".
// Run: node test-mdx.js  ->  "mdx: PASS".
"use strict";
const vm = require("vm");
const { loadCore } = require("./load-core");

let fail = 0;
function check(name, cond, detail) {
  if (cond) { console.log("  ok: " + name); } else { console.error("  FAIL: " + name + (detail ? "\n" + detail : "")); fail++; }
}
const SD = loadCore().SD;
const NOW = 1.7e12;
function show(md, settings, facts) { return SD.render(md, settings || {}, Object.assign({ now: NOW, name: "page.mdx" }, facts)); }
// The body without styles and line marks.
const body = (md, settings, facts) => show(md, settings, facts).body.replace(/<style>[\s\S]*?<\/style>/g, "")
  .replace(/<a data-l="[^"]*">([\s\S]*?)<\/a>/g, "$1");
const words = (html) => html.replace(/<[^>]*>/g, "|").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim().replace(/(\| ?)+\|/g, "|").replace(/^\|? ?/, "|").replace(/\|?$/, "|");
const count = (s, re) => (s.match(re) || []).length;
const BOX = /<div class="sd-mdx/g;
const WHY = "Runs only on the finished page";

// ---- X1: only .mdx ----
const SAMPLE = "import A from 'a'\n\n<Chart />\n\n<Note>\n**b**\n</Note>\n\n{/* c */}\n\n{year + 1}\n";
const md = (name) => SD.render(SAMPLE, {}, { now: NOW, name }).body.replace(/ data-l="[^"]*"/g, "");
check("X1 a .md file has none of it", !md("page.md").includes("sd-mdx") && md("page.md").includes("import A from"));
check("X1 the same as a file without a name of its kind", md("page.md") === md("page.mdx.md") && md("page.md") === md("mdx"));
check("X1 .MDX counts too", md("PAGE.MDX") === md("page.mdx") && md("page.mdx").includes("sd-mdx"));
check("X1 a host without a name can say it", SD.render(SAMPLE, {}, { now: NOW, mdx: true }).body.includes("sd-mdx"));
check("X1 plain Markdown in .mdx is the page of .md", body("# T\n\nA *b* `c`\n\n- x\n  - y\n\n> [!note] N\n> t\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n    code\n\n$$\na\n$$\n") ===
  SD.render("# T\n\nA *b* `c`\n\n- x\n  - y\n\n> [!note] N\n> t\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n    code\n\n$$\na\n$$\n", {}, { now: NOW }).body.replace(/<style>[\s\S]*?<\/style>/g, ""));
check("X1 no style on a page without a component", !show("# T\n\nimport this").css.includes("sd-mdx") && show("<A />").css.includes("sd-mdx"));

// ---- X2: import and export ----
const esm = [
  "import A from 'a'", "import { a, b } from \"./x\"", "import * as x from 'x'", "import 'style.css'", "import type { T } from 't'",
  "import {\n  a,\n  b\n} from 'x'", "export const meta = {\n  title: 'x',\n\n  tags: ['a']\n}", "export default function L({ children }) {\n\n  return <Foo>{children}</Foo>\n}",
  "export const a = 1\nexport const b = 2", "export { a } from 'b'", "export * from 'b'", "export const f = (x) =>\n  x + 1", "export const list = [\n  1,\n\n  2\n]",
  "import A, { b } from 'a';\nimport c from 'c';", "export const s = 'it'\n  .trim()"
];
const shown = esm.filter((e) => words(body(e + "\n\nText")) !== "|Text|" || words(body("One\n\n" + e + "\n\nText")) !== "|One|Text|");
check("X2 import and export lines are not shown", !shown.length, shown.join("\n--\n"));
check("X2 in a block of code they stay", body("```js\nimport A from 'a'\n```\n").includes("import"));
["import taxes rise this year", "export of tea is up", "import goods from China", "Text\nimport A from 'a'", "- import A from 'a'", "  import A from 'a'"].forEach((s) =>
  check("X2 words stay: " + JSON.stringify(s), /import|export/.test(words(body(s)))));
check("X2 text straight below stays", words(body("import A from 'a'\nHello there")).includes("Hello there"));
check("X2 never closed: the text below stays", words(body("export const a = {\n\nHello there")).includes("Hello there"));
check("X2 inside a component they stay", words(body("<A>\n\nimport x from 'y'\n\n</A>")).includes("import x from 'y'"));

// ---- X3: a component alone ----
let h = body("One\n\n<Chart data={x} title=\"Sales > 3\" />\n\nTwo");
check("X3 one box with name and sentence", count(h, BOX) === 1 && words(h) === "|One|Chart|" + WHY + "|Two|", words(h));
check("X3 its properties are not shown", !/data=|Sales/.test(h));
h = body("<Chart\n  data={[{ a: 1 },\n\n { b: '>' }]}\n  onClick={() => a > b}\n/>\n\nTwo");
check("X3 properties on several lines", words(h) === "|Chart|" + WHY + "|Two|", words(h));
check("X3 between lines of text", words(body("One\n<Chart />\nTwo")) === "|One|Chart|" + WHY + "|Two|");
check("X3 a name with a dot", words(body("<Tabs.Item />")).startsWith("|Tabs.Item|"));
check("X3 open and closed with nothing inside", words(body("<Chart></Chart>")) === "|Chart|" + WHY + "|" && words(body("<Chart>\n\n</Chart>")) === "|Chart|" + WHY + "|");

// ---- X4: around text ----
h = body("<Note type=\"warn\">\n  Read **this** first.\n\n  - one\n  - two\n</Note>\n\nAfter");
check("X4 one box, the name on top", count(h, BOX) === 1 && words(h).startsWith("|Note|Read |this| first.|one|two|After"), words(h));
check("X4 the text is Markdown", h.includes("<strong>this</strong>") && count(h, /<li>/g) === 2);
check("X4 no sentence there", !h.includes(WHY));
check("X4 the text after it is outside", /<\/div>\s*<p>After/.test(h));
h = body("<Note>Read **this**</Note>");
check("X4 on one line", count(h, BOX) === 1 && h.includes("<strong>this</strong>"));
h = body("<Tabs>\n    <Tab title=\"a\">\n\n        Deep **text**\n\n        ```js\n        let a = 1\n          b\n        ```\n\n    </Tab>\n</Tabs>");
check("X4 far to the right is still text", h.includes("<strong>text</strong>") && /<code[^>]*>(<[^>]*>)*let/.test(h), h);
check("X4 code in it keeps its own spaces", words(h).includes("|= |1| b|") || /\n {2}b/.test(h), h);
h = body("- one\n\n  <Note>\n  text\n  </Note>\n\n- two");
check("X4 in a list", count(h, /<li>/g) === 2 && /<li>[\s\S]*sd-mdx[\s\S]*text[\s\S]*<\/li>\s*<li>/.test(h), h);
h = body("<>\n**a**\n</>");
check("X4 a pair without a name gets no box", !count(h, BOX) && words(h).trim() === "|a|", words(h));

// ---- X5: inside a sentence ----
h = body("Press <Key color=\"red\">**Esc**</Key> to go.");
check("X5 its text stays, no box", !count(h, BOX) && words(h) === "|Press |Esc| to go.|" && h.includes("<strong>"), words(h));
h = body("An <Icon name=\"x\" /> here, and <Icon></Icon> too");
check("X5 without text: the name as code", count(h, /<code>Icon<\/code>/g) === 2 && !count(h, BOX));
h = body("| a | b |\n|---|---|\n| <Yes /> | <B>x</B> |\n\n## The <New /> one");
check("X5 in a table and a heading", h.includes("<td><code>Yes</code></td>") && h.includes("<td>x</td>") && /<h2[^>]*>The <code>New<\/code> one/.test(h), h);

// ---- X6: small letters ----
const HTML = "<div align=\"center\">\n  <b>x</b>\n</div>\n\nA <kbd>K</kbd> <br/> b\n\n<details>\n<summary>S</summary>\n\n**t**\n\n</details>\n";
check("X6 ordinary HTML as in .md", body(HTML) === SD.render(HTML, {}, { now: NOW }).body.replace(/<style>[\s\S]*?<\/style>/g, ""));

// ---- X7: braces and comments ----
[["{year + 1}", "|{year + 1}|"], ["In {a * b * c} we", "|In {a * b * c} we|"], ["{`a ${b}`}", "|{`a ${b}`}|"], ["{'{'} open", "|{'{'} open|"],
  ["{list.map((x) => <Item key={x} />)}", "|{list.map((x) => <Item key={x} />)}|"], ["{a} and {b", "|{a} and {b|"], ["x } y", "|x } y|"],
  ["don't {a} isn't", "|don't {a} isn't|"]].forEach(([src, want]) => check("X7 as written: " + src, words(body(src)) === want, words(body(src))));
check("X7 as written in a block of HTML", words(body("<div className={a > b}>\n  {children}\n</div>")) === "|{children} |");
check("X7 braces of a formula are a formula", body("$\\frac{a}{b}$ and\n\n$$\n\\frac{a}{b}\n$$").match(/class="katex"/g).length === 2);
check("X7 braces in code", body("`{a}` {b}").includes("<code>{a}</code> {b}"));
check("X7 comments are not shown", words(body("One\n\n{/* a\n\n <Chart /> */}\n\nTwo {/* b */} three")) === "|One|Two three|", words(body("One\n\n{/* a\n\n <Chart /> */}\n\nTwo {/* b */} three")));
check("X7 a comment between two lines does not part them", count(body("one\n{/* c */}\ntwo"), /<p>/g) === 1);
check("X7 a comment never closed stays", words(body("{/* a\n\nHello")).includes("Hello"));

// ---- X8: nothing runs, nothing loads ----
const hostile = ["<Chart src=\"https://x.example/a.js\" />", "<Script>alert(1)</Script>", "<A.script src=x />", "<img src=x onerror={alert(1)} />", "<X><script>alert(1)</script></X>",
  "{`<script>alert(1)</script>`}", "<N\"><script>alert(1)</script>", "<A b=\"</A><script>alert(1)</script>\" />", "import x from 'y' // <script>alert(1)</script>", "<Note>\n<iframe src=x>\n</Note>\n\nz"];
const bad = hostile.filter((s) => /<(script|iframe|object|link)\b|\son\w+=|https:/i.test(body(s)));
check("X8 nothing that runs or loads", !bad.length, bad.join("\n"));

// ---- X9: never closed ----
h = body("<Note type=\"x\">\n\nText **one**\n\n# Two");
check("X9 the rest is plain Markdown", !count(h, BOX) && h.includes("<strong>one</strong>") && h.includes("<h1"), h);
check("X9 a type in a sentence stays", words(body("An Array<String> of 3")) === "|An Array<String> of 3|", words(body("An Array<String> of 3")));
check("X9 an end without a start stays", words(body("Text </Note> more")) === "|Text </Note> more|");
check("X9 crossed tags lose no words", ["one", "two", "three"].every((w) => words(body("<A>\none\n<B>\ntwo\n</A>\nthree\n</B>")).includes(w)));
check("X9 not a tag: a <B and c", words(body("a <B and c")).includes("a <B and c"));

// No text is ever lost: random documents, every word is there again in its order.
let seed = +(process.env.SEED || 7);
const ROUNDS = +(process.env.ROUNDS || 4000);
const rnd = (n) => { // mulberry32
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) % n;
};
const PARTS = ["<Note>", "</Note>", "<Tab a={1}>", "</Tab>", "<Chart />", "<>", "</>", "\n", "\n", "\n\n", "\n\n", "  ", "    ", "- ", "1. ", "> ", "**", "`", "{", "}", "{/* no */}", "\"", "'",
  "\n<Note>\n", "\n</Note>\n", "\n<Note>\n", "\n</Note>\n", "\n  <Tab a={1}>\n", "\n  </Tab>\n", "\n<Chart />\n", "# ", "| ", "import a from 'b'\n\n", "<div>", "</div>", "$", "\n```\n", "{a: '}'}", "<", ">", "\\"];
let lost = [], boxes = 0;
for (let n = 0; n < ROUNDS; n++) {
  let src = "", want = [];
  for (let i = 0, k = 3 + rnd(22); i < k; i++) {
    src += PARTS[rnd(PARTS.length)];
    if (rnd(2)) { const w = "w" + want.length + "w"; want.push(w); src += rnd(2) ? w + " " : w; }
  }
  // What .md itself does not show (a word in a tag) and what this file hides on purpose is not counted.
  const now = body(src), all = words(now);
  boxes += count(now, BOX);
  const plain = SD.render(src.replace(/<\/?(Note|Tab|Chart)?( a=\{1\})?( \/)?>/g, "").replace(/\{\/\* no \*\/\}/g, ""), {}, { now: NOW, name: "x.md" }).body;
  // Left out: words in a formula, and "\<" in a block of HTML, which .md loses too.
  const gone = /\$[^$\n|]*\$/.test(src) || /\\</.test(src) ? [] : want.filter((w) => !all.includes(w) && plain.includes(w) && !/import a|export/.test(src) && src.split("<").every((p) => !p.includes(w) || p.indexOf(">") >= 0 && p.indexOf(">") < p.indexOf(w)));
  if (gone.length) lost.push(JSON.stringify(src) + " " + gone);
  if (/SDMDX/.test(now) || count(now, /<div\b/g) < count(now, BOX)) lost.push("sign left: " + JSON.stringify(src));
}
check("X9 4,000 random documents lose no word (" + boxes + " boxes)", !lost.length && boxes > 500, lost.length + "\n" + lost.slice(0, 5).join("\n"));

// ---- X10: boxes in boxes ----
const css = show("<A />").css;
check("X10 only the outermost has a border", /\.sd-mdx \.sd-mdx\{[^}]*border:0/.test(css));
h = body("<A>\n<B>\ntext\n</B>\n<C />\n</A>");
check("X10 they stand in each other", /sd-mdx">[\s\S]*sd-mdx">[\s\S]*text[\s\S]*<\/div>[\s\S]*sd-mdx sd-mdx-alone">[\s\S]*<\/div>\s*<\/div>/.test(h), h);

// ---- Lines, Word, time ----
const marks = {};
show("---\nt: 1\n---\nimport a from 'b'\n\nOne\n\n<Note>two</Note>\n\n{/* x\n*/}\n\n<Chart\n a={1}\n/>\n\nSee <B\n c=\"d\">three</B> four\n\n```js\nfive\n```\n").body
  .replace(/<a data-l="page\.mdx:(\d+)">([\s\S]*?)<\/a>/g, (all, line, text) => { words(text).split(/[^\w]+/).forEach((w) => { if (w) marks[w] = +line; }); });
check("the line marks name the line in the file", JSON.stringify(marks) === JSON.stringify({ One: 6, Note: 8, two: 8, Chart: 13, See: 17, three: 17, four: 17, five: 21 }), JSON.stringify(marks));
h = body("One\n\n<Chart />\n\n<Note>\n**b**\n</Note>", { surface: "cli" }, { bodyOnly: true });
check("the body alone (Word) gets no box", !h.includes("sd-mdx") && h.includes("<code>Chart</code>") && h.includes("<strong>b</strong>"), h);
check("words that look like our signs stay", words(body("SDMDX0AENDSD\n\n<A />\n\nSDMDXX1OENDSD")).startsWith("|SDMDX0AENDSD|A|"));
const big = { open: "<A>\n", "open in a line": "<A ", braces: "{", quotes: "{'", ticks: "` `` ", ends: "</A>", pairs: "<A>x</A> ", comment: "{/*", exports: "export const a = {\n\n", deep: null };
Object.keys(big).forEach((k) => {
  const src = k === "deep" ? "<A>\n".repeat(2000) + "x\n" + "</A>\n".repeat(2000) : big[k].repeat(Math.floor(60000 / big[k].length));
  const t = Date.now(); show(src); const ms = Date.now() - t;
  check("60 KB of " + k + " in " + ms + " ms", ms < 1500);
});
// Texts that took seconds or minutes at 0.1 MB. Each in its own core that is stopped after 2
// seconds, so that a red run ends too.
const many = (s, bytes = 1e5) => s.repeat(Math.floor(bytes / s.length)), room = " ".repeat(1e5);
[["import and spaces", "import 'a'" + room + "!"], ["export function and spaces", "export function" + room + "!"], ["export class and empty lines", "export class" + "\n".repeat(1e5) + "!"],
  ["open braces in tags", many("<a \\{", 5e4) + many("}", 1e4)], ["open braces, then attributes", many("<a {", 5e4) + many("}", 12500) + many(' b="x"', 4e4)],
  ["no-break spaces between imports", many("import 'a'\n\u00a0\n")], ["comments never closed", many("{/*")], ["comments never closed in an import", "import 'a'\n" + many("/*")],
  ["slashes in an import", "import 'a'\n" + many("//")]].forEach(([name, src]) => {
  const own = loadCore(), t = Date.now();
  own.SRC = src;
  let done = true;
  try { vm.runInContext("SD.render(SRC, {}, { now: 1, name: 'a.mdx' })", own, { timeout: 2000 }); } catch (e) { done = false; }
  check("0.1 MB of " + name + " in " + (Date.now() - t) + " ms", done && !own.SD.errors.length);
});
check("no plug-in failed", SD.errors.length === 0, SD.errors.join("\n"));

console.log(fail ? "mdx: " + fail + " FAILED" : "mdx: PASS");
process.exit(fail ? 1 : 0);
