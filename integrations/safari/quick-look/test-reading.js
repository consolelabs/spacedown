// test-reading.js: pictures and tables of the reading page (Resources/reading.js), rule by rule.
// docs/contract-r1.md. Run: node test-reading.js  ->  "reading: PASS".
// The look (sticky header, larger picture) needs a browser: docs/verification/reading-pictures-tables.md.
const { loadCore } = require("./load-core");

let fail = 0;
function check(name, cond) {
  if (cond) { console.log("  ok: " + name); } else { console.error("  FAIL: " + name); fail++; }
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

// ---- Larger picture ----
r = show("![Map](map.svg)\n\nCaption", { state: "ok" });
check("a picture gets a switch that needs no script",
  /<p><label class="sd-pic"><input type="checkbox"[^>]*><img src="map\.svg" alt="Map"><\/label><\/p>/.test(r.body));
check("open: the same picture fills the window, no second copy", count(r.body, /<img/g) === 1 &&
  /:checked\+img\{position:fixed;inset:0;[^}]*object-fit:contain/.test(r.css));
r = show("[![Map](map.svg)](https://example.com)", { state: "ok" });
check("a picture inside a link keeps its link", /<a href="https:\/\/example\.com"><img [^>]*><\/a>/.test(r.body) && !r.body.includes("sd-pic"));
r = show("[link](x) ![Map](map.svg)", { state: "ok" });
check("a picture after a link still opens", r.body.includes("sd-pic"));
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
check("in the preview the header stops under the toolbar", /\.sd-wide\) thead th\{top:37px\}/.test(r.css));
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
const many = table(13, (i) => "Column " + i, () => "Breakfast at the bakery by the station");
check("thirteen columns do not fit the preview, four do", from(many) > 820 && from(trip) <= 820);
check("larger text needs a wider window", from(trip, { textSize: 28 }) > from(trip));
check("code in a cell never breaks, so it counts whole",
  from(trip.replace("Thursday", "`" + "a b ".repeat(20) + "c`")) > from(trip) + 300);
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
const right = SD.render(trip.replace("|---|", "|---:|")).body;
check("a column keeps its alignment", /<th[^>]* align="right"/.test(right));
check("body only (Word export): nothing is added", (() => {
  const p = show(trip + "\n![x](gone.png)\n", { state: "missing" }, { surface: "cli" }, { bodyOnly: true });
  return !/sd-full|sd-gone|sd-pic|sd-nb/.test(p.body);
})());
check("print: nothing of the tables, no switch", /^@media screen\{/m.test(r.css.slice(r.css.indexOf("\n@media screen") + 1)) &&
  r.css.includes("@media print{.sd-pic>input{display:none}}"));

check("no hook errors", SD.errors.length === 0);
if (fail) { console.error("\nreading: " + fail + " FAILED"); process.exit(1); }
console.log("\nreading: PASS");
