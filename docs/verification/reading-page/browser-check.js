// browser-check.js: places where the parts of the reading page meet a narrow window, right to
// left text and the HTML of a document. In a headless Chromium, and in the WebKit of macOS.
// Run from the repo root: SPACEDOWN_TEST_BROWSER=<browser> node docs/verification/reading-page/browser-check.js
// ONLY=chromium leaves WebKit out, which needs swiftc. Nothing opens a window.
const fs = require("fs"), os = require("os"), path = require("path");
const { execFileSync } = require("child_process");
const { root, panelPage, launch } = require("../opening/browser.js");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sd-reading-"));
fs.writeFileSync(path.join(tmp, "ok.png"), Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64"));
let fail = 0;
const check = (name, cond, more) => { console.log((cond ? "  ok: " : "  FAIL: ") + name + (cond ? "" : "  " + JSON.stringify(more))); if (!cond) fail++; };

const row = "| 12 May 2026 | 10 000 | 09:15 | 11:20 | Beach until lunch, then a long walk to the next station with all our bags | Olmeda |\n";
const wide = "| When | Sum | From | To | What we do there | Where |\n|---|---|---|---|---|---|\n" + row.repeat(6);
const small = "| A | B |\n|---|---|\n" + "| x | 2 |\n".repeat(40);
const trip = "| Day | From | To | Leaves | Arrives | Where we sleep | What we do there |\n|---|---|---|---|---|---|---|\n" +
  "| Thursday | Port Arrel | Senna | 08:40 | 09:05 | | Breakfast at the bakery by the station |\n| Friday | Cala Brisa | Tormes | 14:30 | 14:58 | Hotel Miralta | Old harbour and dinner |\n";
// Each form alone in a cell of a full table, and at many places of a long text.
const WHOLE = ["2026-05-12", "2026/05/12", "12-05-2026", "12/5/2026", "12.05.2026", "2026-05-12T09:15", "2026-05-12 09:15", "9:15-10:30", "2024-2026",
  "12-14 May 2026", "2026-05-12 - 2026-05-14", "12 thg 5 2026", "12 th\u00e1ng 5, 2026", "+84 92 123 4567", "092 123 4567", "555-123-4567", "-1 250", "-12"];
const dates = WHOLE.map((form) => "| Name | Phone | Second | Third | Since | Note |\n|---|---|---|---|---|---|\n" + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) =>
  "| Vell | +84 90 123 4567 | +84 91 123 4567 | +84 92 123 4567 | " + form + " | " + "a ".repeat(n) + "walk on " + form + " to the next station with all of our bags and the dog, and go back by train |\n").join("")).join("\nText.\n\n");
const DOCS = {
  dates: "# T\n\n" + dates,
  small: "# T\n\ntext\n\n" + small + "\nend\n",
  nested: "# T\n\n- item\n\n" + small.replace(/^/gm, "  ") + "\n" + "end\n\n".repeat(60),
  rtl: '# T\n\n<div dir="rtl">\n\n' + wide + "\n</div>\n",
  auto: '# T\n\n<div dir="auto">\n\n' + wide.replace(/[A-Z][a-z][^|]*/g, "\u05e9\u05dc\u05d5\u05dd \u05e2\u05d5\u05dc\u05dd \u05e9\u05dc\u05d5\u05dd \u05e2\u05d5\u05dc\u05dd ") + "\n</div>\n",
  back: '# T\n\n<div dir="rtl"><div dir="ltr">\n\n' + wide + "\n</div></div>\n",
  trip: "# T\n\n" + trip,
  layer: '# One\n\n<a class="sd-pic" href="https://example.com"><input type="checkbox" checked><img src="ok.png"></a>\n\n![ours](ok.png)\n',
  ids: '<h1 id="sd-outline">One</h1>\n\n' + "text\n\n".repeat(60) + '<h2 id="sd-xray">Two</h2>\n\n<h2 id="sd-present">Three</h2>\n',
  list: '# One\n\n## Two\n\n## Three\n\n<div><input type="checkbox" id="sd-outline" checked><nav class="sd-ol"><a href="#x">False</a></nav></div>\n'
};
// The header of the first table, its first row, and where the table stands. A box is scrolled to its far end.
const TABLE = `(() => { const T = document.querySelector("table"), r = T.getBoundingClientRect(), of = (e) => e.getBoundingClientRect();
  const out = { head: of(T.querySelector("th")).bottom, first: of(T.querySelector("td")).top, left: r.left, right: innerWidth - r.right, box: /auto|scroll/.test(getComputedStyle(T).overflowY), wide: T.scrollWidth };
  T.scrollLeft = -9999; out.last = of(T.querySelector("tr").lastElementChild).left; T.scrollLeft = 9999; out.firstCell = of(T.querySelector("tr").lastElementChild).right; T.scrollLeft = 0;
  scrollTo(0, r.top + 200); out.stays = of(T.querySelector("th")).top; scrollTo(0, 0);
  out.cols = [...T.querySelectorAll("th")].map((e) => of(e).width);
  out.lines = [...T.querySelectorAll("td")].map((e) => { const g = document.createRange(); g.selectNodeContents(e); return new Set([...g.getClientRects()].map((x) => Math.round(x.top))).size; });
  return JSON.stringify(out); })()`;
// The forms that stand on more than one line, and how many tables fit the window.
const BROKEN = `(() => { const forms = ${JSON.stringify(WHOLE)}, broken = {}; let fit = 0;
  document.querySelectorAll("table").forEach((T, i) => { const form = forms[i]; if (!/auto|scroll/.test(getComputedStyle(T).overflowY)) fit++;
    [...T.querySelectorAll("tbody td")].forEach((cell, k) => { if (k % 6 < 4) return;
      const at = cell.textContent.indexOf(form), g = document.createRange(), w = document.createTreeWalker(cell, 4); let n, from = 0;
      while ((n = w.nextNode())) { const to = from + n.length;
        if (at >= from && at < to) g.setStart(n, at - from);
        if (at + form.length > from && at + form.length <= to) g.setEnd(n, at + form.length - from);
        from = to; }
      if (new Set([...g.getClientRects()].filter((r) => r.width > 0.5).map((r) => Math.round(r.top))).size !== 1) broken[form + (k % 6 === 4 ? " alone" : " in text")] = 1; }); });
  return JSON.stringify({ fit, of: forms.length, broken: Object.keys(broken) }); })()`;
const apart = (r) => r.first - r.head > -2;
// 29 points free on each side; a table in its own box has 18 more points of room on its left. At
// 1300 the page of the command has its outline there, 254 points.
const full = (surface, width) => (r) => Math.abs(r.right - 29) < 1 && r.last > 0 &&
  Math.abs(r.left + (r.box ? 18 : 0) - 29 - (surface === "page" && width > 1200 ? 254 : 0)) < 1;

function cases(surface) {
  const both = [
    ["dates", 900, "a table that fits: dates, times, ranges, phone numbers and a minus stay on one line", BROKEN, (r) => !r.broken.length && r.fit > r.of / 2],
    ["dates", 420, "a table that scrolls: the same", BROKEN, (r) => !r.broken.length && r.fit === 0],
    ["small", 600, "600 points: the header does not lie on the first row", TABLE, apart],
    ["small", 420, "420 points: the same", TABLE, apart],
    ["small", 601, "601 points: the header is in its place and stays in view", TABLE, (r) => apart(r) && r.stays >= 0 && r.stays < 60],
    ["nested", 420, "a table in a list: in its place, and it stays in view at 420", TABLE, (r) => apart(r) && r.stays >= 0 && r.stays < 60],
    ["rtl", 820, "right to left: the whole window, every column in it", TABLE, full(surface, 820)],
    ["rtl", 1300, "right to left, 1300 points: the same", TABLE, full(surface, 1300)],
    ["auto", 820, "dir=auto that reads right to left: the same", TABLE, full(surface, 820)],
    ["back", 820, "left to right inside right to left: the same", TABLE, full(surface, 820)],
    ["trip", 820, "a column shrinks to its longest word, the room goes to the long text, times stay whole", TABLE,
      (r) => !r.box && r.cols[6] > 1.8 * r.cols[5] && r.lines.slice(0, 5).concat(r.lines.slice(7, 12)).every((n) => n === 1)],
    ["trip", 420, "a table too wide for a narrow window scrolls in its box, no column under its floor", TABLE, (r) => r.box && r.wide > 420 && r.cols[6] > 120]
  ];
  if (surface === "page") return both;
  return both.concat([
    ["layer", 820, "a document opens no picture layer", '[...document.images].filter((i) => getComputedStyle(i).position === "fixed").length', (n) => n === 0],
    ["layer", 820, "a click opens ours", '(document.querySelector("label.sd-pic>input").checked = true, [...document.images].filter((i) => getComputedStyle(i).position === "fixed").length)', (n) => n === 1],
    ["ids", 820, "a link of the outline reaches a heading that had the id of a control",
      '(() => { const a = document.querySelectorAll("body>.sd-ol a")[1]; return document.getElementById(decodeURIComponent(a.hash.slice(1))).textContent; })()', (t) => t === "Two"],
    ["list", 820, "a list the document writes does not open at the place of ours",
      '[...document.querySelectorAll(".sd-ol")].filter((e) => getComputedStyle(e).position === "fixed").length', (n) => n === 0]
  ]);
}

// { panel: { name: file }, page: { name: file } }
function files() {
  const out = { panel: {}, page: {} };
  for (const [name, src] of Object.entries(DOCS)) {
    const file = path.join(tmp, name + "-panel.html");
    fs.writeFileSync(file, panelPage(src, {}, tmp).html);
    out.panel[name] = file;
    const md = path.join(tmp, name + ".md"), page = path.join(tmp, name + "-page.html");
    fs.writeFileSync(md, src);
    execFileSync(path.join(root, "bin/spacedown"), [md, "--out", page, "--no-open"], { stdio: "ignore", env: Object.assign({}, process.env, { SPACEDOWN_PREFS: path.join(tmp, "none.plist") }) });
    out.page[name] = page;
  }
  return out;
}

// The page of the command, opened before and after an edit: the passage beside the bar.
const HIDDEN = ["noscript", "iframe", "xmp", "noembed"];
function edited(tag) {
  const md = path.join(tmp, "edit-" + tag + ".md"), out = [];
  for (const third of ["Third passage", "Third passage, changed"]) {
    const page = md.replace(".md", "-" + out.length + ".html");
    fs.writeFileSync(md, "# T\n\n<" + tag + "><p>x</p></" + tag + ">\n\nFirst passage\n\nSecond passage\n\n" + third + "\n\nFourth stays here.\n\nFifth.\n");
    execFileSync(path.join(root, "bin/spacedown"), [md, "--out", page, "--no-open"], { stdio: "ignore", env: Object.assign({}, process.env, { SPACEDOWN_PREFS: path.join(tmp, "none.plist") }) });
    out.push(page);
  }
  return out;
}
const MARKED = 'JSON.stringify([...document.querySelectorAll("[data-sd-new]")].map((e) => e.textContent))';

(async () => {
  try {
    const made = files(), b = await launch();
    try {
      for (const surface of ["panel", "page"]) for (const [name, width, says, js, good] of cases(surface)) {
        const t = await b.tab({ width, height: 700 });
        await t.go("file://" + made[surface][name]); await t.wait(80);
        let r = await t.eval(js);
        if (js === TABLE || js === BROKEN) r = JSON.parse(r);
        check("Chromium, " + surface + ": " + says, good(r), r);
        await t.close();
      }
      for (const tag of HIDDEN) {
        const [before, after] = edited(tag), t = await b.tab({ width: 820, height: 700 });
        await t.go("file://" + before); await t.wait(50); await t.go("file://" + after); await t.wait(50);
        const r = await t.eval(MARKED);
        check("Chromium, page: a <" + tag + "> above does not move the mark", r === '["Third passage, changed"]', r);
        await t.close();
      }
    } finally { b.close(); }
    if (process.env.ONLY === "chromium") return;
    const bin = path.join(tmp, "webkit");
    execFileSync("swiftc", ["-o", bin, path.join(__dirname, "webkit.swift")], { stdio: "inherit" });
    for (const surface of ["panel", "page"]) for (const [name, width, says, js, good] of cases(surface)) {
      let r = execFileSync(bin, [made[surface][name], String(width), "700", surface === "page" ? "scripts" : "none", js], { encoding: "utf8" }).trim();
      try { r = JSON.parse(r); } catch (e) { /* plain text */ }
      check("WebKit, " + surface + ": " + says, good(r), r);
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
})().catch((e) => { console.error(e); fail++; }).then(() => {
  console.log(fail ? "browser: " + fail + " FAILED" : "browser: PASS");
  process.exit(fail ? 1 : 0);
});
