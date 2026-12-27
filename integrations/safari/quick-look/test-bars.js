// test-bars.js: bars in tables (Resources/bars.js), rule by rule.
// Run: node test-bars.js  ->  "bars: PASS".
// The part about the browser page runs the command line tool, on a Mac only.
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process");
const { loadCore } = require("./load-core");
const { timesPlain } = require("./time-core");

let fail = 0;
function check(name, cond, detail) {
  if (cond) { console.log("  ok: " + name); } else { console.error("  FAIL: " + name + (detail ? "\n       " + detail : "")); fail++; }
}
const core = loadCore(), SD = core.SD;
const show = (md, settings, facts) => SD.render(md, settings || {}, Object.assign({ now: 1e12 }, facts));
const table = (head, cells, first, align) => "| " + (first || "Album") + " | " + head + " |\n|---|" + (align || "---") + "|\n" +
  cells.map((c, i) => "| " + (Array.isArray(c) ? c[0] : "row " + "abcdefgh"[i]) + " | " + (Array.isArray(c) ? c[1] : c) + " |").join("\n") + "\n";
const lengths = (md, settings) => [...show(md, settings).body.matchAll(/<tr>\s*<td[^>]*>[\s\S]*?<\/td>\s*<td([^>]*)>/g)].map((m) => (/ class="sd-bar sd-b(\d+)/.exec(m[1]) || [0, "-"])[1]).join(" ");
const same = (name, md, want) => { const got = lengths(md); check(name, got === want, "got: " + got + ", want: " + want); };
const none = (name, head, cells, first) => same(name, table(head, cells, first), cells.map(() => "-").join(" "));

// ---- G3 to G6: how long ----
same("G3 from zero, the largest fills the cell", table("Photos", ["18,200", "12,400", "6,900", "3,100"]), "100 68 38 17");
same("G5 percent: a full cell is 100 %", table("Share", ["24%", "41 %", "62%"]), "24 41 62");
same("percent over a hundred: the largest fills it", table("Share", ["50%", "100%", "200%"]), "25 50 100");
same("G6 total and average have no bar and do not count", table("Photos", ["10", "20", "40", ["Total", "70"], ["**Average**", "23"], ["Tổng cộng", "70"]]), "25 50 100 - - -");
same("G6 empty cells", table("Photos", ["10", "-", "20", "", "40"]), "25 - 50 - 100");
same("small but not zero is seen", table("Photos", ["0", "1", "5000"]), "0 1 100");
same("bytes in one unit", table("Weight", ["3 KB", "2 MB", "500 KB"]), "1 100 25");
same("times in one unit", table("Speed", ["500 ms", "2 s", "1 s"]), "25 100 50");
same("money", table("Price", ["$1,200", "$600", "$300.50"]), "100 50 25");
same("1.200 with ₫ is twelve hundred", table("Price", ["1.200 ₫", "600 ₫", "300 ₫"]), "100 50 25");
same("1.200,50 can only be read one way", table("Price", ["1.200,50 €", "600,25 €", "300 €"]), "100 50 25");
same("1.200 and 2.400: the same lengths either way", table("Speed", ["1.200", "2.400", "0.600"]), "50 100 25");

same("G6 a total with a mark or a second line is a total", table("Photos", ["10", "20", "40", ["Total<sup>1</sup>", "70"], ["Total<br>of all", "70"]]), "25 50 100 - -");

// ---- No bar ----
none("a raised number is no part of the amount", "Photos", ["10<sup>2</sup>", "40", "60"]);
none("nor a lowered one", "Photos", ["20<sub>1</sub>", "40", "60"]);
none("two lines are two numbers", "Photos", ["10<br>20", "400", "600"]);
none("a formula holds its number three times", "Photos", ["$5$", "$10$", "$40$"]);
none("a struck number beside a new one", "Photos", ["~~20~~30", "40", "60"]);
none("a heading longer than 400 characters", "Photos " + "and more ".repeat(50), ["10", "20", "40"]);
none("1.200 beside 950: two ways to read it", "Price", ["1.200", "950", "300"]);
none("mixed units", "Result", ["12 ms", "3 users", "40 ms"]);
none("two currencies", "Price", ["$12", "€3", "$40"]);
none("a column with words", "Photos", ["10", "many", "40"]);
none("negative numbers", "Change", ["-10", "20", "40"]);
none("temperatures", "Outside", ["10 °C", "20 °C", "40 °C"]);
none("fewer than three", "Photos", ["10", "40"]);
none("years", "Built", ["1998", "2010", "2021"]);
none("dates", "Seen", ["2026-01-02", "2026-02-03", "2026-05-06"]);
none("versions", "Tool", ["1.2.3", "1.4.0", "2.0.1"]);
none("versions of two numbers", "Library", ["1.16", "8", "3.6"]);
none("numbers in a row", "Place in line", ["11", "12", "13"]);
none("a name that says so", "ID", ["110", "250", "900"]);
none("a name in Vietnamese", "Năm", ["110", "250", "900"]);
none("phone numbers", "Call", ["0912345678", "0987654321", "0900000001"]);
none("long numbers of one length", "Ticket", ["48213377", "99120011", "10020030"]);
none("whole numbers under ten", "Stars", ["1", "5", "3"]);
none("lists with a comma", "Notes", ["1,2", "1,3", "1,8"]);
none("nearly the same", "Photos", ["98", "99", "100"]);
none("rows that are different things", "Now", ["10", "300", "50"], "Setting");
check("the first column names the rows", !/<td class="sd-bar/.test(show("| Photos | Album |\n|---|---|\n| 10 | a |\n| 20 | b |\n| 40 | c |\n").body));
const html = (cell, more) => "<table><thead><tr><th>Album</th><th>Photos</th></tr></thead><tbody>" + [10, 20, 40].map((n) => "<tr><td>x</td><td" + cell + ">" + n + (more || "") + "</td></tr>").join("") + "</tbody></table>";
const bars = (h) => (show(h).body.match(/class="sd-bar/g) || []).length;
check("merged cells and a table in a table have none, the same table without them has", bars(html("")) === 3 && bars(html(' rowspan="1"')) === 0 && bars(html(' colspan="1"')) === 0 &&
  bars(html("", "<table><tr><td>1</td></tr></table>")) === 0);
check("front matter and data tables", !show("---\na: 10\nb: 20\nc: 40\n---\n\nHi.").body.includes("sd-bar"));

// ---- The look ----
const GOOD = table("Photos", ["10", "20", "40"]);
const css = (settings) => show(GOOD, settings).css, light = css();
const rule = (text, sel) => { const at = text.indexOf(sel + "{"); return at < 0 ? "" : text.slice(at + sel.length + 1, text.indexOf("}", at)); };
check("G1 grey in light, white in dark, no colour in any theme", ["ia", "tm", "paper", "read", "mono"].every((theme) => ["quicklook", "cli"].every((surface) => {
  const fills = css({ theme, surface }).match(/--sd-bar-fill:rgba\([^)]*\)/g);
  return fills.length === 3 && fills[0] === "--sd-bar-fill:rgba(26,26,26,.09)" && /^--sd-bar-fill:rgba\(255,255,255,\.1\d?\)$/.test(fills[1]) && fills[1] === fills[2];
})));
check("G1 one line high", rule(light, "td.sd-bar::before").includes("height:calc(1lh + .4em)"));
check("G2 the cell keeps its look", rule(light, "td.sd-bar") === "position:relative;isolation:isolate");
check("G3 it starts a little before the number", rule(light, "td.sd-bar::before").includes("left:calc(0px - .35em)"));
check("G4 a column that stands right, or in the middle", light.includes('td.sd-bar[align="right"]::before{background-position:right}') && light.includes('td.sd-bar[align="center"]::before{background-position:center}'));
check("G8 under the header and the words", rule(light, "td.sd-bar::before").includes("z-index:-1") && /thead th\{position:sticky;top:0;z-index:2\}/.test(light));
const box = (settings) => /left:calc\((\S+) - \.35em\);right:calc\((\S+) - \.35em\);top:calc\((\S+) - \.2em\)/.exec(css(settings)).slice(1).join(" ");
check("G7 and G9 each theme has the space of its own cells", box({ theme: "tm" }) === "0px 1em .6em" && box({ surface: "cli" }) === "0px 1em .6em" &&
  box({ surface: "cli", theme: "paper" }) === "0px 1em .5em" && box({ surface: "cli", theme: "tm" }) === ".75rem .75rem .75rem" &&
  box({ surface: "cli", theme: "read" }) === "14px 14px 6px" && box({ surface: "cli", theme: "mono" }) === "14px 14px 6px");
const root = path.join(__dirname, "..", "..", ".."), read = (f) => fs.readFileSync(path.join(root, f), "utf8");
check("G9 and that is the space the style sheets give them", /\nth, td \{[^}]*padding: 0\.6em 1em 0\.6em 0;/.test(read("integrations/safari/quick-look/Resources/ql-reading.css")) &&
  /\nth, td \{[^}]*padding: 0\.6em 1em 0\.6em 0;/.test(read("assets/ia-theme.css")) && /\nth, td \{[^}]*padding: 0\.5em 1em 0\.5em 0;/.test(read("assets/paper-theme.css")) &&
  /table td, table th \{[^}]*padding: 0\.75rem;/.test(read("assets/tm-theme.css")) && /\nth, td \{ padding: 6px 14px;/.test(read("assets/vscode-preview-head.html")));
check("G10 not printed, not in Word", light.includes("@media print{td.sd-bar::before{content:none}}") && !show(GOOD, {}, { bodyOnly: true }).body.includes("sd-bar"));
const words = (html) => html.replace(/<[^>]*>/g, "");
check("G10 no words are added", words(show(GOOD).body) === words(show(GOOD, { tableBars: false }).body));

// ---- The switch ----
const bare = loadCore().SD;
bare.register({ id: "bars" });
const parts = (r) => JSON.stringify([r.body, r.css, r.chrome, r.top, r.attrs, r.height, r.memory]);
const at = { now: 1e12, modified: 9e11, name: "a.md" };
["quicklook", "cli"].forEach((surface) => check("B3 off, " + surface + ": the page without this plug-in, byte for byte",
  parts(SD.render(GOOD, { surface, tableBars: false }, at)) === parts(bare.render(GOOD, { surface }, at)) && parts(SD.render(GOOD, { surface }, at)) !== parts(bare.render(GOOD, { surface }, at))));
const words2 = table("Colour", ["red", "blue", "green"]);
check("B4 no hit, no style", parts(SD.render(words2, {}, at)) === parts(bare.render(words2, {}, at)));
const memory = JSON.parse(bare.render(GOOD, {}, at).memory);
check("nothing looks new because the bars came", !SD.render(GOOD, {}, Object.assign({}, at, { memory })).body.includes("data-sd-new="));

// ---- The browser page: its own passes keep the alignment and the widths of the cells ----
if (process.platform === "darwin") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "test-bars-"));
  try {
    const long = "Words that go on and on so that this column needs a lot of room in the table.";
    fs.writeFileSync(path.join(dir, "a.md"), "| Album | Photos | Hours | About |\n|---|--:|:-:|---|\n" + [["Sea", "18,200", "3.5 h"], ["Birds", "900", "1 h"], ["Garden", "5,000", "7 h"]].map((r) => "| " + r.concat(long).join(" | ") + " |").join("\n") + "\n");
    const cells = (on) => {
      const prefs = path.join(dir, on + ".plist"), out = path.join(dir, on + ".html");
      fs.writeFileSync(prefs, '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>tableBars</key><' + on + "/></dict></plist>");
      cp.execFileSync("/bin/bash", [path.join(root, "bin/spacedown"), path.join(dir, "a.md"), "--no-open", "--out", out], { env: Object.assign({}, process.env, { SPACEDOWN_PREFS: prefs }), stdio: "ignore", timeout: 60000 });
      return fs.readFileSync(out, "utf8").match(/<td(?! class="sd-fm)[^>]*>/g) || [];
    };
    const on = cells("true"), off = cells("false");
    check("the page: only the classes of the bar are new", on.length === 12 && on.filter((c) => c.includes("sd-bar")).length === 6 &&
      JSON.stringify(on.map((c) => c.replace(/ class="sd-bar sd-b\d+"/, "").replace(/sd-bar sd-b\d+ /, ""))) === JSON.stringify(off), on.join("") + "\n" + off.join(""));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

// ---- Time ----
const row = (s) => "|a|bb|\n|-|-|\n" + ("|x|" + s + "|\n").repeat(Math.floor(200000 / (s.length + 4)));
const heading = (sign) => "|aa|bb" + sign.repeat(60000) + "x|\n|--|--|\n|xx|10|\n|yy|20|\n|zz|40|\n";
[["digits and commas", row("1,".repeat(190))], ["digits and spaces", row("1" + " 1".repeat(190))], ["one cell of digits", row("1".repeat(60000))],
  ["a heading of (", heading("(")], ["a heading of :", heading(":")], ["a heading of .", heading(".")],
  ["40,000 headings over 1,990 short rows", "<table><thead><tr>" + "<th>bb</th>".repeat(40000) + "</tr></thead><tbody>" + "<tr><td>x</td></tr>".repeat(1990) + "</tbody></table>"]].forEach(([name, src]) => {
  const times = timesPlain(src, "");
  check("steady time: " + name + " (" + times + " times ordinary text)", times < 12);
});
check("no hook failed", SD.errors.length === 0, SD.errors.join("; "));
if (fail) { console.error("\nbars: " + fail + " FAILED"); process.exit(1); }
console.log("\nbars: PASS");
