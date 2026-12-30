// test-reading.js: pictures, tables, the line on top and code of the reading page (Resources/reading.js), rule by rule.
// docs/contract-r1.md. Run: node test-reading.js  ->  "reading: PASS".
// The look (sticky header, larger picture) needs a browser: docs/verification/reading-pictures-tables.md.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { loadCore } = require("./load-core"), { work } = require("./time-core");

let fail = 0;
function check(name, cond, detail) {
  if (cond) { console.log("  ok: " + name); } else { console.error("  FAIL: " + name + (detail ? "\n" + detail : "")); fail++; }
}
const count = (s, re) => (s.match(re) || []).length;
const SD = loadCore().SD;
const MB = 1024 * 1024;

// Render with one state for every picture, or a table of states by address.
function show(md, states, settings, facts) {
  const pictures = (srcs) => Object.fromEntries(srcs.map((s) => [s, typeof states === "function" ? states(s) : states]));
  return SD.render(md, settings, Object.assign(states ? { pictures } : {}, facts));
}
const words = (html) => html.replace(/<style>[\s\S]*?<\/style>/g, "").replace(/<[^>]*>/g, "|").replace(/\|+/g, "|");

// ---- A picture that is not there ----
let r = show("![The market](market.jpg)", { state: "missing" });
check("a missing picture becomes a box, no broken icon", count(r.body, /class="sd-gone /g) === 1 && !r.body.includes("<img"));
check("no file: the name and the next step",
  words(r.body).includes("market.jpg is not here yet|Put it in the same folder as this document.|"));
r = show("![x](pics/deep%20one.jpg)", { state: "missing" });
check("no file in a folder: the step names that folder", words(r.body).includes("deep one.jpg is not here yet|Put it in the folder pics to see it here."));
r = show("![x](https://pictures.example.com/market.jpg)", { state: "web" });
check("on the web: the address and the next step", words(r.body).includes(
  "This picture is on the web|pictures.example.com/market.jpg. Save it beside the document to see it here."));
check("on the web: never loaded in the preview", !r.body.includes("<img") && !r.body.includes('src="http'));
r = show("![x](https://pictures.example.com/market.jpg)", { state: "web" }, { surface: "cli" });
check("on the web: the browser page loads it as before", r.body.includes('<img src="https://pictures.example.com/market.jpg"'));
r = show("![x](https://pictures.example.com/market.jpg)", { state: "web" }, { surface: "cli" }, { offline: true });
check("on the web: the page for --offline shows the box", r.body.includes("sd-gone") && !r.body.includes("<img"));
r = show("![x](/Volumes/Trip/market.jpg)", { state: "denied" });
check("outside the home folder: the disk and the next step",
  words(r.body).includes("market.jpg is on another disk|Copy it into your home folder to see it here."));
// The App Store version has no right to read beside the document.
const alone = { documentOnly: true }, only = "The App Store version may read only the document itself.";
["denied", "missing", "unsupported"].forEach((state) => {
  r = show("![x](pics/market.jpg)", { state }, {}, alone);
  check("the App Store version, " + state + ": what it may read, and no step that cannot help",
    words(r.body).includes("|market.jpg cannot be shown here|" + only + "|") && !/another disk|home folder|Put it|Save it/.test(r.body));
});
r = show("![x](https://pictures.example.com/market.jpg)", { state: "web" }, {}, alone);
check("the App Store version, on the web: the address, and no step that cannot help",
  words(r.body).includes("This picture is on the web|pictures.example.com/market.jpg. " + only + "|"));
r = show("![x](data:image/png;base64,AA)", { state: "ok" }, {}, alone);
check("the App Store version shows a picture that is in the document", r.body.includes("<img") && !r.body.includes("sd-gone"));
r = show("![x](panorama.png)", { state: "too-large", bytes: 14 * MB });
check("over 8 MB: the size and the next step", words(r.body).includes(
  "panorama.png is 14 MB|The preview shows pictures up to 8 MB. Make a smaller copy to see it here."));
r = show("![x](p.png)", { state: "too-large", bytes: 8 * MB + 1 });
check("just over 8 MB never reads as 8 MB", words(r.body).includes("p.png is 8.1 MB"));
r = show("![x](p.png)", { state: "too-large", bytes: 3 * MB });
check("over 24 MB in one document: says so", words(r.body).includes(
  "p.png is 3 MB|The preview shows up to 24 MB of pictures in one document. Make a smaller copy to see it here."));
r = show("![x](scan.pdf)", { state: "unsupported" });
check("a type that is not shown gets a box too", words(r.body).includes("scan.pdf cannot be shown here"));
check("a host that cannot tell leaves the picture alone", !show("![x](a.png)", null).body.includes("sd-gone"));

// Names and addresses are text.
[["missing", "%3Cimg%20src=x%20onerror=alert(1)%3E.jpg"], ["missing", "%3Cscript%3E%22'&/a%3Cb%3E.png"],
  ["web", "https://e.com/%22%3E<b>x"], ["web", "https://e.com/?a=1&lt;script&gt;"], ["missing", "%E0%A4%A"]].forEach(([state, src]) => {
  const body = show("<img src=\"" + src.replace(/</g, "&lt;") + "\">", { state }).body;
  const inside = /<samp class="sd-gone sd-aside">[\s\S]*?<\/samp>/.exec(body)[0].replace(/^[\s\S]*?<\/svg>/, "");
  check("shown as text, never as HTML: " + src,
    !/<(?!\/?(span|b|samp)>)/.test(inside) && count(inside, /<b>/g) === 1 && !/["']/.test(inside));
});
r = show("![x](very-really-just.jpg)", { state: "missing" });
check("X-ray leaves the words of the box alone", !/sd-xr/.test(r.body.split("sd-gone")[1]));

// ---- Text in the paragraph of a box ----
const gone = (md) => /sd-more"/.test(show(md, { state: "missing" }).body);
check("text that goes on after a box gets the space of a paragraph", gone("![a](a.png)\nmore") && gone("![a](a.png) *more*") && gone("![a](a.png)<br>more"));
check("nothing or another picture after it: no extra space", !gone("![a](a.png)") && !gone("![a](a.png)\n\nmore") && !gone("![a](a.png)\n![b](b.png)"));

const sheet = (f) => require("fs").readFileSync(require("path").join(__dirname, "Resources", f), "utf8");

// ---- Larger picture ----
r = show("![Map](map.svg)\n\nCaption", { state: "ok" });
check("a picture gets a switch that needs no script",
  /<p><label class="sd-pic"><input type="checkbox"[^>]*><img src="map\.svg" alt="Map"><\/label><\/p>/.test(r.body));
check("open: the same picture fills the window, no second copy", count(r.body, /<img/g) === 1 &&
  /:checked\+img\{position:fixed;inset:0;[^}]*object-fit:contain/.test(r.css));
r = show("[![Map](map.svg)](https://example.com)", { state: "ok" });
check("the caption style leaves a picture and a box alone", (() => {
  // The rule for the paragraph after a picture, read as a browser does: which paragraphs does it take?
  const rule = /p:has\(> :is\(img, \.sd-pic\):only-child\) \+ p([^{]*)\{[^}]*font-size: \.82em/.exec(sheet("ql-reading.css"));
  return !!rule && rule[1].trim() === ":not(.sd-diagram, :has(> .sd-gone, > .sd-pic:only-child))" && !/only-child\)\+p/.test(show("![x](a.png)", { state: "ok" }).css);
})());
check("a picture inside a link keeps its link", /<a href="https:\/\/example\.com"><img [^>]*><\/a>/.test(r.body) && !r.body.includes("sd-pic"));
r = show("[link](x) ![Map](map.svg)", { state: "ok" });
check("a picture after a link still opens", r.body.includes("sd-pic"));
check("only our own switch opens a picture, not one a document writes",
  r.css.includes("label.sd-pic>input:checked+img{") && !/[^l]\.sd-pic>input:checked/.test(r.css));
check("an img in code or a comment is left alone",
  !/sd-pic/.test(show("`<img src=\"a.png\">`\n\n<!-- <img src=\"a.png\"> -->", { state: "ok" }).body));

// ---- Tables ----
const row = (n, cell) => "|" + Array.from({ length: n }, (_, i) => cell(i)).join("|") + "|\n";
const table = (n, head, cell, rows = 2) => row(n, head) + row(n, () => "---") + row(n, cell).repeat(rows);
const prose = "Walk around the island and back again on 12 May 2026, about 1 250 steps";
const trip = table(4, (i) => ["Day", "Leaves", "Stay", "Plan"][i], (i) => ["Thursday", "9:40 am", "Hotel Miralta by the sea", prose][i]);

r = SD.render(trip);
check("the header stays in view, also with wide tables off",
  /thead th\{position:sticky;top:0/.test(r.css) && /thead th\{position:sticky;top:0/.test(SD.render(trip, { wideTables: false }).css));
check("in the preview the header stops at the top: the tools are quiet", /\.sd-wide\) thead th\{top:0px\}/.test(r.css));
check("a wide table may use the window less 29 points on each side",
  r.body.includes('<thead class="sd-full sd-w') && r.css.includes("--sd-room:calc(100vw - 58px)") && /max-width:var\(--sd-room\)/.test(r.css));
check("a time never breaks", /<td class="sd-nb[^"]*"[^>]*>9:40 am<\/td>/.test(r.body) || /<td class="sd-tight">9:40 am/.test(r.body));
check("a date and a number inside a text never break",
  r.body.includes('<span class="sd-nb">12 May 2026</span>') && r.body.includes('<span class="sd-nb">1 250</span>'));
check("columns get narrower: the first row carries one small floor each",
  JSON.stringify((r.body.match(/sd-m\d+/g) || [])) === JSON.stringify(["sd-m8", "sd-m7", "sd-m14", "sd-m14"]));
const from = (md, s) => +/sd-w(\d+)/.exec(SD.render(md, s).body)[1];
check("still too wide: it scrolls in its own box, at most four fifths of the window high",
  /\.sd-wide\{display:block;overflow:auto;max-height:80vh/.test(r.css) && r.css.includes("@media (min-width:" + from(trip) + "px)"));
// N1: a table that needs more than the text column takes the whole window, never something between.
const natural = (md, s) => +/ sd-o(\d+)/.exec(SD.render(md, s).body)[1];
const four = (last) => table(4, () => "Name", (i) => i < 3 ? "Hotel" : last);
check("a little wider than the column: the whole window; not wider: the column", natural(four("x".repeat(70))) > 684 && natural(four("x".repeat(40))) < 684 &&
  /min-width:clamp\(100%,calc\(\(var\(--sd-natural\) - 100%\)\*999\),var\(--sd-room\)\)/.test(r.css));
check("a break in a cell starts a new line, it does not add to the width", natural(four("x".repeat(40) + "<br>" + "x".repeat(40))) === natural(four("x".repeat(40))));
const many = table(13, (i) => "Column " + i, () => "Breakfast at the bakery by the station");
check("thirteen columns do not fit the preview, four do", from(many) > 820 && from(trip) <= 820);
check("larger text needs a wider window", from(trip, { textSize: 28 }) > from(trip));
check("code in a cell never breaks, so it counts whole",
  from(trip.replace("Thursday", "`" + "a b ".repeat(20) + "c`")) > from(trip) + 300);
const whole = ["2026-05-12", "2026/5/12", "12-05-2026", "12/5/2026", "12.05.2026", "2026-05-12T09:15", "2026-05-12 09:15", "12/5/2026, 9:15 am", "9:15-10:30",
  "2024-2026", "12-14 May 2026", "2026-05-12 - 2026-05-14", "12 thg 5 2026", "12 th\u00e1ng 5, 2026", "+84 92 123 4567", "092 123 4567", "555-123-4567",
  "(555) 123-4567", "-12", "-1 250", "-5 %"];
const unkept = whole.filter((d) => {
  const body = SD.render(table(4, () => "Name", (i) => [d, "Walk on " + d + " to the station, then on", prose, prose][i])).body;
  return !body.includes('<span class="sd-nb">' + d + "</span> to the") || !new RegExp('<td class="(?:sd-nb|sd-nb sd-[a-z]+|sd-tight)[^>]*>' + d.replace(/[.+()/]/g, "\\$&") + "</td>").test(body);
});
check("dates, times, ranges, phone numbers and a minus stay whole, alone and in a text" + (unkept.length ? ": " + unkept.join(" | ") : ""), !unkept.length);
check("a word with a hyphen may still break", !SD.render(table(4, () => "Name", () => "a well-known place by the sea-side station")).body.includes("sd-nb"));
const small = "| Date | Event |\n|---|---|\n| 1960s | " + prose + " |\n";
check("a table that fits the column does not change", SD.render(small).body === SD.render(small, { wideTables: false }).body);
check("wide tables off: the body is the one of 1.2", (() => {
  const bare = loadCore();
  bare.SD.register({ id: "reading" });
  return SD.render(trip + "\n" + many, { wideTables: false }).body === bare.SD.render(trip + "\n" + many, { wideTables: false }).body;
})());
check("a row that is marked as new is treated as any other row", (() => {
  const two = loadCore().SD;
  two.register({ id: "changes", order: 20, transform: (h) => h.replace(/<tr>/g, '<tr data-sd-new="1">') });
  return two.render(trip).body.replace(/ data-sd-new="1"/g, "") === SD.render(trip).body;
})());
check("a table in its own box leaves room on its left for the bar of a new row",
  /\.sd-wide\{display:block;[^}]*padding-left:18px;margin-left:-18px/.test(SD.render(trip).css));
check("in a table that fits, a column may shrink to its longest word", new RegExp("@media \\(min-width:" + from(trip) + "px\\)\\{.*?\\.sd-full :is\\(th,td\\)\\{min-width:0!important\\}").test(r.css) &&
  SD.render(trip, { surface: "cli" }).css.includes("table:not(.sd-loose) .sd-full .sd-m14{min-width:14ch!important}"));
const inside = (css, rule) => css.slice(css.indexOf("@media (max-width:600px)")).includes(rule);
check("up to 600 points a table scrolls in its own box, so its header stops at the top of the table", [{}, { surface: "cli" }].every((s) => {
  const css = SD.render("| a | b |\n|---|---|\n| 1 | 2 |\n", s).css, own = "#sd-present:not(:checked)~.sd-slide>table:not(.sd-frontmatter):not(.sd-data) thead th";
  return inside(css, own + "{top:0}" + own + "::before{content:none}");
}));
check("in right to left text a wide table goes to the other side of its place", [{}, { surface: "cli" }].every((s) => {
  const css = SD.render(trip, s).css;
  return /left:50%;right:50%;[^}]*transform:translateX\(calc\(var\(--sd-way,-1\)\*50% - 9px\)\)/.test(css) && css.includes('[dir="rtl" i]{--sd-way:1}');
}));
const right = SD.render(trip.replace("|---|", "|---:|")).body;
check("a column keeps its alignment", /<th[^>]* align="right"/.test(right));
check("body only (Word export): nothing is added", (() => {
  const p = show(trip + "\n![x](gone.png)\n", { state: "missing" }, { surface: "cli" }, { bodyOnly: true });
  return !/sd-full|sd-gone|sd-pic|sd-nb/.test(p.body);
})());
check("print: nothing of the tables, no switch", /^@media screen\{/m.test(r.css.slice(r.css.indexOf("\n@media screen") + 1)) &&
  r.css.includes("@media print{.sd-pic>input{display:none}}"));

// ---- Line on top ----
const NOW = Date.UTC(2026, 11, 26, 12), MIN = 60000, DAY = 1440 * MIN;
const text = (n) => "# T\n\n" + "word ".repeat(n - 1) + "\n";
// In the preview the line rests in the toolbar, in the browser it stands over the text.
const lineOf = (p) => (/<p class="sd-line"[\s\S]*?<\/p>/.exec(p.top + p.chrome) || [""])[0];
const line = (md, facts, settings) => words(lineOf(SD.render(md, settings, Object.assign({ now: NOW, modified: NOW - 10 * MIN }, facts)))).replace(/\|/g, "").trim();
check("the line: reading time, last change, open tasks",
  line(text(230) + "\n- [x] a\n- [ ] b\n- [ ] c\n") === "1 min read \u00B7 changed 10 min ago \u00B7 2 open tasks");
check("in the preview the line is in the toolbar, not over the text", (() => {
  const p = SD.render(text(300), {}, { now: NOW });
  return p.top === "" && p.chrome.indexOf('class="sd-line"') > p.chrome.indexOf('class="sd-ql-toolbar"');
})());
check("the line stands above the frontmatter", (() => {
  const p = SD.render("---\ntitle: x\n---\n" + text(300), { surface: "cli" }, { now: NOW });
  return p.top.includes("sd-line") && !p.top.includes("sd-frontmatter") && p.body.includes("sd-frontmatter");
})());
check("reading time: under 30 seconds", /^Under a minute/.test(line(text(100))));
check("reading time: 30 seconds and more is a minute", /^1 min read/.test(line(text(116))));
check("reading time: 60 minutes stay minutes, more are hours",
  /^60 min read/.test(line(text(230 * 60))) && /^1 h 20 min read/.test(line(text(230 * 80))) && /^2 h read/.test(line(text(230 * 120))));
check("reading time does not count code, math and frontmatter", /^Under a minute/.test(
  line("---\nabout: " + "x ".repeat(900) + "\n---\n" + text(100) + "\n```\n" + "code ".repeat(900) + "\n```\n\n`" + "a ".repeat(900) + "`\n")));
[[0, "just now"], [59 * MIN, "59 min ago"], [60 * MIN, "1 hour ago"], [5 * 60 * MIN, "5 hours ago"], [DAY, "1 day ago"],
  [2 * DAY + MIN, "2 days ago"], [-DAY, "just now"]].forEach(([ago, says]) => {
  check("last change: " + says + " (" + ago / MIN + ")", line(text(60), { modified: NOW - ago }).endsWith("changed " + says));
});
check("last change: after 30 days a date", /changed \d{1,2} (Oct|Nov) 2026$/.test(line(text(60), { modified: NOW - 40 * DAY })));
check("last change not known: left out", line(text(60), { modified: null }) === "Under a minute");
check("no tasks: no task part", !/task/.test(line(text(60))));
check("one open task", line(text(60) + "\n- [ ] a\n").endsWith("1 open task"));
check("all tasks done", line(text(60) + "\n- [x] a\n- [x] b\n").endsWith("all tasks done"));
check("a picture is no task", !/task/.test(words(show(text(60) + "\n![a](a.png)\n", { state: "ok" }, {}, { now: NOW }).chrome)));
check("a task marked as new still counts", (() => {
  const two = loadCore().SD;
  two.register({ id: "changes", order: 20, transform: (h) => h.replace(/(<li class="task-list-item">)(.*)/g, '$1<div data-sd-new="1">$2</div>') });
  return lineOf(two.render(text(60) + "\n- [ ] a\n", {}, { now: NOW })).includes("1 open task");
})());
check("under 50 words: no line", line(text(30)) === "" && line(text(49)) === "" && line(text(50)) !== "");
const changed = (md, changes, settings) => {
  const two = loadCore().SD;
  two.register({ id: "changes", order: 20, transform: (h, cfg, page) => { page.changes = changes; return h; } });
  return lineOf(two.render(md, settings, { now: NOW }));
};
check("new passages: the number goes to the first one",
  changed(text(60), { count: 4, mostly: false, firstId: "sd-n-1" }).includes('<a href="#sd-n-1">4 new passages</a>'));
check("one new passage, also in a short document", /1 new passage</.test(changed(text(9), { count: 1, mostly: false, firstId: "a" })));
check("mostly new text", /mostly new text/.test(changed(text(60), { count: 90, mostly: true, firstId: "a" })));
check("no new passages: no part", !/new/.test(changed(text(60), { count: 0, mostly: false, firstId: null })));
check("the id in the link is escaped", !changed(text(60), { count: 2, mostly: false, firstId: '"><b>' }).includes("<b>"));
check("line off: nothing on top", changed(text(60), { count: 4, mostly: false, firstId: "a" }, { topLine: false }) === "");
check("the same text on both surfaces", line(text(300)) === line(text(300), {}, { surface: "cli" }));
check("page: a short document keeps a hidden line for new passages",
  /<p class="sd-line" hidden>/.test(SD.render(text(9), { surface: "cli" }, { now: NOW }).top));

check("tags without an end take one pass", ["<pre>", "<code ", "<!--", "<math>"].every((tag) => {
  const from = work();
  SD.plugin("reading").transform(tag.repeat(100000), SD.config({ wrapCode: false, wideTables: false }), { facts: {}, pictures: () => ({}) });
  return work() - from < 1000;
}));

// Many start tags and no end: about as fast as the page without these parts. Processor time, the
// machine may be busy; before, each of these took over 20 times as long.
[["tables", '<table class="sd-wide">'], ["rows", "<tr><td>x", '<table class="sd-wide">'], ["cells", "<th>", '<table class="sd-wide"><tr>', "</td></tr></table>"],
  ["code", "<pre><code>"]].forEach(([name, tag, before = "", after = ""]) => {
  const src = before + tag.repeat(Math.ceil(2e5 / tag.length)) + after, cfg = SD.config({}), page = { facts: {}, reading: {}, pictures: () => ({}) };
  const from = work();
  SD.plugin("reading").transform(src, cfg, page);
  SD.plugin("opening").height(src, cfg, page);
  const ms = Math.round(work() - from);
  check(name + " without an end take one pass (" + ms + " ms)", ms < 700);
});
check("a very long cell of numbers does not grow", SD.render(trip.replace("Thursday", "1 000 ".repeat(5000))).body.length < 40000);

// ---- Long lines of code ----
const codeOf = (html) => /<code[^>]*>([\s\S]*?)<\/code>/.exec(html)[1];
const plain = (html) => html.replace(/<[^>]*>/g, "");
const src = "```js\n/* a comment that is long enough to go on below\n   over three\n   lines */\nfunction f() {\n\n    return `x\n  y`;\n}\n```";
const wrapped = SD.render(src).body, flat = SD.render(src, { wrapCode: false }).body;
check("one span for each line of code", count(codeOf(wrapped), /<span class="sd-cl/g) === 8);
check("the text of the code stays the same, no arrow, no extra break", plain(codeOf(wrapped)) === plain(codeOf(flat)) && !wrapped.includes("\u21B3"));
check("colours that run over a line end are closed and opened again", codeOf(wrapped).split("\n").every((l) => {
  let depth = 0;
  (l.match(/<\/?span/g) || []).forEach((t) => { depth += t === "<span" ? 1 : -1; if (depth < -1) depth = NaN; });
  return !Number.isNaN(depth);
}) && count(wrapped, /hljs-comment/g) === 3);
check("a long line goes on three characters in, from where it starts",
  codeOf(wrapped).includes('style="--sd-in:4">') && /--sd-by:3;[^}]*padding-left:calc\(\(var\(--sd-in,0\) \+ var\(--sd-by\)\)\*1ch\)/.test(SD.render(src).css));
check("a drawing never wraps", ["```\n\u250C\u2500\u2510\n\u2514\u2500\u2518\n```", "```\n+---+\n| a |\n+---+\n```", "```\n| a | b |\n|---|---|\n```"]
  .every((d) => !SD.render(d).body.includes("sd-cl")));
check("a pipe in a command is no drawing", SD.render("```sh\ncat a | sort | uniq -c | sort -rn | head -20 | tee out.txt\nls | wc\n```").body.includes("sd-cl"));
check("the arrow stands only on lines that can go on below", (() => {
  const c = codeOf(SD.render("```\n" + "short\n" + "word ".repeat(12) + "\n" + "word ".repeat(100) + "\n```").body);
  return count(c, /"sd-cl"/g) === 1 && count(c, /sd-cl sd-long/g) === 1 && count(c, /sd-cl sd-far/g) === 1;
})());
check("short lines only: nothing to wrap", !SD.render("```js\nvar a = 1;\n```").body.includes("sd-cl"));
check("wrap off: the code is the one of 1.2", !flat.includes("sd-cl") && !SD.render(src, { wrapCode: false }).css.includes(".sd-cl"));

// ---- Copy ----
check("no copy button in the preview", !/sd-copy-code|Copy/.test(SD.render(src).body + SD.render(src).css + SD.render(src).chrome));

// ---- The browser page: --shot warns about a table that has to scroll, not about one that fits ----
const browser = spawnSync("/bin/bash", [path.join(__dirname, "../../../tests/browser-ok.sh")], { encoding: "utf8" });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sd-reading-"));
fs.writeFileSync(path.join(dir, "shot.md"), table(5, (i) => "Column " + i, (i) => i < 4 ? "Hotel Miralta" : prose) + "\n\n" + many + "\n\n" + small);
const shot = browser.status === 0 && spawnSync("bash", [path.join(__dirname, "..", "..", "..", "bin", "spacedown"), path.join(dir, "shot.md"), "--out", path.join(dir, "shot.html"),
  "--shot", path.join(dir, "shot.png")], { encoding: "utf8" });
fs.rmSync(dir, { recursive: true, force: true });
if (!shot) console.log("  " + browser.stdout.trim());
else if (process.platform !== "darwin" || shot.status === 4) console.log("  skip: no headless Chromium-family browser found");
else check("--shot: no warning for a wide table that fits the window, one for the table that scrolls",
  (shot.stderr.match(/WARN wide table #\d+/g) || []).join() === "WARN wide table #2", shot.stderr);

check("no hook errors", SD.errors.length === 0);
if (fail) { console.error("\nreading: " + fail + " FAILED"); process.exit(1); }
console.log("\nreading: PASS");
