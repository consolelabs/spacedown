// test-diagrams.js: Mermaid diagrams (Resources/diagrams.js), rule by rule. docs/contract-r1.md, "Diagrams".
// Run: node test-diagrams.js  ->  "diagrams: PASS".
// How it looks (window width, larger picture) needs a browser; the rules of the style are read here.
"use strict";
const fs = require("fs"), path = require("path"), vm = require("vm");
const { loadCore } = require("./load-core");

let fail = 0;
function check(name, cond, detail) {
  if (cond) { console.log("  ok: " + name); } else { console.error("  FAIL: " + name + (detail ? "\n" + detail : "")); fail++; }
}
const core = loadCore(), SD = core.SD, NOW = 1.7e12;
const fence = (s) => "```mermaid\n" + s + "\n```\n";
const FLOW = "flowchart LR\n  A[Pick a day] --> B{Dry?}\n  B -->|yes| C[Illa Nau]";
const show = (md, settings, facts) => SD.render(md, settings || {}, Object.assign({ now: NOW, name: "a.md" }, facts));
const body = (md, settings, facts) => show(md, settings, facts).body.replace(/<style>[\s\S]*?<\/style>/g, "");
const svgs = (html) => [...html.matchAll(/(?:src|srcset)="data:image\/svg\+xml,([^"]+)"/g)].map((m) => decodeURIComponent(m[1]));
const note = (html) => (/<samp class="sd-undrawn sd-aside">([^<]*)<\/samp>/.exec(html) || [])[1];
const alt = (html) => (/ alt="([^"]*)"/.exec(html) || [])[1];
const value = (svg, name) => (new RegExp("--pele-" + name + ":([^;}]+)").exec(svg) || [])[1];

// A diagram below a picture is no caption of it: every rule for a caption leaves it out.
[["ql-reading.css", "Resources"], ["ia-theme.css", "../../../assets"], ["paper-theme.css", "../../../assets"]].forEach(([f, dir]) => {
  const rules = fs.readFileSync(path.join(__dirname, dir, f), "utf8").match(/^p:has\(> .*only-child\) \+ p.*$/gm) || [];
  check("a diagram after a picture keeps its ink: " + f, rules.length === 1 && /\+ p:not\(\.sd-diagram[,)]/.test(rules[0]));
});

// ---- M1, M2, M3 ----
let r = show("One\n\n" + fence(FLOW) + "\nTwo"), h = r.body;
check("M1 a picture, not code", svgs(h).length === 2 && !h.includes("language-mermaid") && /<p class="sd-diagram">/.test(h));
check("M1 no frame and no ground", !/\.sd-diagram[^{]*\{[^}]*(border|background)/.test(r.css.replace(/@media screen\{[\s\S]*$/, "")));
check("M1 centred", /\.sd-draw\{[^}]*margin-left:calc\(50% - /.test(r.css));
const size = / width="([\d.]+)" height="([\d.]+)"/.exec(h), box = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svgs(h)[0]);
check("M2 it has its own size", !!size && Math.abs(size[1] - box[1]) < 1 && Math.abs(size[2] - box[2]) < 1 && h.includes("--sd-wide:" + size[1] + ";--sd-high:" + size[2]));
check("M2 never larger, smaller to fit the column", r.css.includes("min(var(--sd-own),max(100%,"));
check("M3 from one and a half columns on, up to the window", r.css.includes("(var(--sd-own) - 150%)*9999") && /--sd-window:calc\(100vw - \d+px\)/.test(r.css));
check("M3 never scrolls in the page", !/overflow(-x)?:(auto|scroll)/.test(r.css.replace(/@media screen\{[\s\S]*$/, "")));
check("M3 in a list, a quote or a table it stays in the column", /:is\([^)]*li[^)]*blockquote[^)]*td[^)]*\) \.sd-draw\{--sd-window:100%/.test(r.css));
check("M3 with wide tables off it stays in the column", show(fence(FLOW), { wideTables: false }).css.includes(".sd-draw{--sd-window:100%"));

// ---- M4 ----
check("M4 a click shows it large", /<label class="sd-pic"><input type="checkbox" aria-label="Larger picture"><picture>/.test(h) && (h.match(/class="sd-pic"/g) || []).length === 1);
check("M4 at least its own size there, and it scrolls", /@media screen\{[^@]*overflow:auto/.test(r.css) && r.css.includes("max(var(--sd-own),"));

// ---- M5, M6, M7: colours ----
// E-ink draws on the ground of a code block, the others on the paper.
const ground = (theme) => /^eink/.test(theme) ? "code" : "paper";
const css = fs.readFileSync(path.join(__dirname, "Resources", "ql-settings.css"), "utf8");
["ia", "magazine", "eink-paper", "eink", "tm", "paper", "read", "mono"].forEach((theme) => {
  const part = css.split(':root[data-sd-theme="' + theme + '"] {')[1].split("}")[0];
  const [light, dark] = svgs(body(fence(FLOW), { theme, appearance: "light" })).concat(svgs(body(fence(FLOW), { theme, appearance: "dark" })));
  check("M5 " + theme + ": ink and paper of the theme", ["l", "d"].every((k) => [light, dark][k === "l" ? 0 : 1] &&
    value([light, dark][k === "l" ? 0 : 1], "fg") === new RegExp("--sd-" + k + "-ink: (#\\w+)").exec(part)[1] &&
    value([light, dark][k === "l" ? 0 : 1], "bg") === new RegExp("--sd-" + k + "-" + ground(theme) + ": (#\\w+)").exec(part)[1]));
});
const [darkSvg, lightSvg] = svgs(h);
const grey = (c, spread = 8) => { const v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); return Math.max(...v) - Math.min(...v) <= spread; };
check("M5 boxes and lines are grey, in light and dark", [darkSvg, lightSvg].every((s) => ["surface", "surface-alt", "border", "line", "muted", "accent"].every((n) => grey(value(s, n)))));
const inEink = ["eink-paper", "eink"].flatMap((theme) => svgs(body(fence(FLOW), { theme })));
check("M5 in E-ink the boxes have the paper of the page, in light and dark", inEink.map((s) => value(s, "surface")).join() === "#191917,#f2efe7,#191917,#e8e9e4" &&
  inEink.every((s) => ["surface-alt", "border", "line", "muted", "accent"].every((n) => grey(value(s, n), 10))));
check("M5 a chart in E-ink has eight greys, no two alike", inEink.every((s) => { const v = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => value(s, "series-" + i)); return new Set(v).size === 8 && v.every((c) => grey(c)); }));
const blue = (c) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); return b > r + 40 && b > g + 20; };
check("M5 no blue, also not in charts", [1, 2, 3, 4, 5, 6, 7, 8].every((i) => value(lightSvg, "series-" + i) && !blue(value(lightSvg, "series-" + i)) && !blue(value(darkSvg, "series-" + i))));
check("M6 dark has its own colours, nothing is inverted", value(darkSvg, "fg") === "#cccccc" && !/invert/.test(r.css) && /\.sd-diagram img\{[^}]*filter:none!important/.test(r.css));
check("M7 it follows the Mac without a new render", /<source media="screen and \(prefers-color-scheme:dark\)" srcset="data:image\/svg\+xml,/.test(h));
check("M7 with Light or Dark set there is one picture", svgs(body(fence(FLOW), { appearance: "dark" })).length === 1 && value(svgs(body(fence(FLOW), { appearance: "dark" }))[0], "fg") === "#cccccc" &&
  value(svgs(body(fence(FLOW), { appearance: "light" }))[0], "fg") === "#1a1a1a");
check("M7 the browser page always follows the Mac, as its themes do", svgs(body(fence(FLOW), { surface: "cli", appearance: "dark" })).length === 2);
// The browser page has the same themes.
["ia", "magazine", "eink-paper", "eink", "tm", "paper", "read", "mono"].forEach((theme) => {
  const part = css.split(':root[data-sd-theme="' + theme + '"] {')[1].split("}")[0];
  const [d, l] = svgs(body(fence(FLOW), { surface: "cli", theme }));
  const got = [value(l, "bg"), value(d, "bg"), value(l, "fg"), value(d, "fg")];
  const want = ["l-" + ground(theme), "d-" + ground(theme), "l-ink", "d-ink"].map((n) => new RegExp("--sd-" + n + ": (#\\w+)").exec(part)[1]);
  check("M5 " + theme + " in the browser: " + got.join(" "), got.join() === want.join(), want.join());
});

// ---- M8 ----
check("M8 the font of the system", /^-apple-system,/.test(value(lightSvg, "font")) && !lightSvg.includes("iA Writer"));

// ---- M9, M10 ----
h = body(fence("flowchart LR\n  Olmeda --> Tormes -->"));
check("M9 code and one line below it", h.includes('class="language-mermaid"') && h.includes("Olmeda --&gt;") && note(h) === "Shown as code. Line 2 is not finished yet.", note(h));
check("M9 it stands straight below the code", /<\/pre><samp class="sd-undrawn/.test(h));
check("M9 no number: no line named", note(body(fence("nonsense"))) === "Shown as code.");
check("M9 an empty block has no line", note(body(fence(""))) === undefined);
const none = loadCore(); none.SD_ENGINE = () => null;
check("M9 no engine: code", note(none.SD.render(fence(FLOW), {}, {}).body) === "Shown as code.");
const LARGE = "Shown as code. This diagram is very large.";
check("M10 too long a text", note(body(fence("flowchart LR\n  A[" + "a".repeat(17000) + "]"))) === LARGE);
check("M10 too many arrows", note(body(fence("flowchart LR\n" + Array.from({ length: 501 }, (x, i) => " A" + i + "-->B").join("\n")))) === LARGE);
const slow = loadCore();
slow.SD_ENGINE = () => 'var pele = { render: function () { for (var t = Date.now(); Date.now() - t < 800;); return { svg: "<svg ></svg>", width: 1, height: 1 }; } };';
h = slow.SD.render(fence(FLOW).repeat(4), {}, {}).body;
check("M10 out of time: the rest is code", (h.match(/class="sd-diagram"/g) || []).length === 2 && note(h) === LARGE);

// ---- M11 ----
check("M11 kind and words", alt(body(fence(FLOW))) === "Flow chart: Pick a day, Dry?, Illa Nau", alt(body(fence(FLOW))));
check("M11 each word once", alt(body(fence("sequenceDiagram\n  Alice->>Bob: Ready?"))) === "Sequence diagram: Alice, Bob, Ready?", alt(body(fence("sequenceDiagram\n  Alice->>Bob: Ready?"))));
h = body(fence('flowchart LR\n  A["say & <b>y</b> onerror=alert(1)"]'));
check("M11 it is text, never HTML", alt(h) !== undefined && !/<b>|onerror=[^&]*"\s/.test(/<img[^>]*>/.exec(h)[0].replace(/ alt="[^"]*"/, "").replace(/ data-sd-code="[^"]*"/, "")));

// ---- M12, M13, M14 ----
h = body("A\n\n" + fence('flowchart LR\n  A["1 < 2 & $x"] --> B') + "\nB", { surface: "cli" });
check("M12 the code is there to copy", core.SD.plugin("reading") && (/ data-sd-code="([^"]*)"/.exec(h) || [])[1] === 'flowchart LR\n  A[&quot;1 &lt; 2 &amp; $x&quot;] --&gt; B');
const made = [];
function el(cls, code) {
  return { cls, kids: [], style: {}, on: {}, addEventListener(n, f) { this.on[n] = f; }, appendChild(k) { this.kids.push(k); }, focus() {},
    querySelector: (s) => s === "code" ? cls === "pre" && { textContent: code } : s === "[data-sd-code]" && cls !== "pre" ? { getAttribute: () => code } : null };
}
const pre = el("pre", "x\n"), diagram = el("diagram", "flowchart LR\n A-->B"), copied = [];
const none2 = { observe() {}, disconnect() {} };
const doc = { createElement: () => { const b = el("button"); made.push(b); return b; },
  querySelectorAll: (s) => s === "pre,.sd-diagram" ? [pre, diagram] : [], querySelector: () => null, addEventListener() {}, body: {}, documentElement: { classList: { add() {}, remove() {}, contains: () => false }, style: {} },
  defaultView: { navigator: { clipboard: { writeText: (t) => { copied.push(t); return Promise.resolve(); } } }, clearTimeout() {}, setTimeout() {}, addEventListener() {}, matchMedia: () => ({ matches: false, addEventListener() {} }), ResizeObserver: function () { return none2; } } };
try { SD.plugin("reading").init(doc, SD.config({ surface: "cli" }), { surface: "cli" }); } catch (e) { /* the page has more than this stand-in */ }
diagram.kids.concat(pre.kids).forEach((b) => b.on.click && b.on.click());
check("M12 a Copy button on the diagram copies its code", diagram.kids.length === 1 && copied[0] === "flowchart LR\n A-->B" && copied[1] === "x", JSON.stringify(copied));

function opened(first, second, a = {}, b = a) {
  const one = SD.render(first, a, { now: NOW, memory: null });
  return SD.render(second, b, { now: NOW + 864e5, memory: one.memory }).body.replace(/<style>[\s\S]*?<\/style>/g, "");
}
const text = (d) => "# T\n\nOne line here.\n\n" + fence(d) + "\nAnother line here.\n", changed = (s) => (s.match(/sd-new/g) || []).length;
const plain = changed(opened("# T\n\nOne line here.\n\nThis one.\n\nAnother line here.\n", "# T\n\nOne line here.\n\nThat other one.\n\nAnother line here.\n"));
check("M13 a changed diagram is one new passage", plain > 0 && changed(opened(text(FLOW), text(FLOW.replace("Nau", "Vell")))) === plain, changed(opened(text(FLOW), text(FLOW.replace("Nau", "Vell")))) + " " + plain);
check("M13 the same diagram is none, also in another theme", changed(opened(text(FLOW), text(FLOW))) === 0 && changed(opened(text(FLOW), text(FLOW), { theme: "ia" }, { theme: "paper", appearance: "dark" })) === 0);
const GANTT = "gantt\n  dateFormat YYYY-MM-DD\n  section S\n  Work :a, 2023-11-10, 30d";
check("M13 the line of today in a Gantt chart is no change", svgs(body(fence(GANTT))).length === 2 && changed(opened(text(GANTT), text(GANTT))) === 0);
check("M14 in Word it stays code", body(fence(FLOW), { surface: "cli" }, { bodyOnly: true }).includes('class="language-mermaid"') && note(body(fence("x"), { surface: "cli" }, { bodyOnly: true })) === undefined);

// ---- Safe ----
const HOSTILE = ['flowchart LR\n A["<script>alert(1)</script>"]', 'flowchart LR\n A-->B\n click A "javascript:alert(1)"', 'flowchart LR\n A-->B\n click A "https://x.example"',
  'flowchart LR\n A-->B\n style A fill:url(https://x.example/a.png)', 'flowchart LR\n A@{ img: "https://x.example/a.png" }', '%%{init: {"themeCSS": "@import url(https://x.example)"}}%%\nflowchart LR\n A-->B',
  'flowchart LR\n A["</svg><img src=x onerror=alert(1)>"]', 'flowchart LR\n A["\' onload=\'x"]'];
const bad = HOSTILE.filter((s) => svgs(body(fence(s))).some((svg) => /<script|<image|<a\b|<foreignObject|\son\w+\s*=\s*["']|url\(\s*['"]?(?!#)|@import|javascript:/i.test(svg.replace(/<text[\s\S]*?<\/text>/g, ""))) ||
  (body(fence(s)).match(/<img\b/g) || []).length > 1);
check("nothing that runs, links or loads", !bad.length, bad.join("\n"));
check("no plug-in failed", SD.errors.length === 0, SD.errors.join("\n"));

console.log(fail ? "diagrams: " + fail + " FAILED" : "diagrams: PASS");
process.exit(fail ? 1 : 0);
