// test-opening.js: how a document opens (Resources/opening.js), rule by rule, without a DOM.
// The guess against real pages: docs/verification/opening/heights.js. The place in a real
// browser: docs/verification/opening/browser-check.js.
// Run: node test-opening.js  ->  exit 0 + "opening: PASS".
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { loadCore } = require("./load-core"), { work } = require("./time-core");

let fail = 0;
function check(name, cond) {
  if (cond) { console.log("  ok: " + name); } else { console.error("  FAIL: " + name); fail++; }
}

const SD = loadCore().SD;
const height = (src, settings, facts) => SD.render(src, settings || {}, facts).height;
const para = "The harbour office keeps a short log of every crossing, and each entry says who was on deck. ";
const some = (n) => Array(n).fill(para.repeat(3)).join("\n\n");
const near = (a, b) => Math.abs(a / b - 1) <= 0.15;

// ---- The window fits the document ----

check("a short note gets the smallest window", height("Call the harbour office before noon.") === 320 && height("") === 320);
check("a long document opens at the full height, as before", height(some(40)) === 1040);
check("a longer text gets a higher window", [2, 3, 4].map((n) => height(some(n))).every((h, i, all) => h > 320 && h < 1040 && (!i || h > all[i - 1])));
// Measured in a headless browser at 820 points; heights.js measures the whole repo again.
const fixture = (f) => fs.readFileSync(path.join(__dirname, "..", "..", "..", "tests", "fixture", f), "utf8");
[["math-fonts.md", 523], ["reading-math.md", 580], ["math-offline.md", 819]].forEach(([f, real]) => {
  const h = height(fixture(f));
  check(f + " is guessed within 15 percent (" + h + " for " + real + ")", near(h, real));
});
const rows = (kind, n) => "$$\\begin{" + kind + "}" + Array(n).fill("1 & 2").join("\\\\") + "\\end{" + kind + "}$$\n";
[["matrix", 4, 4, 670], ["pmatrix", 6, 3, 681], ["aligned", 5, 3, 681], ["cases", 3, 4, 634]].forEach(([kind, n, times, real]) => {
  const h = height(rows(kind, n).repeat(times));
  check("the rows of " + kind + " count at their height (" + h + " for " + real + ")", near(h, real));
});
check("code, a table, a list and a picture each add height", (() => {
  const base = height(some(3));
  return ["```\na\nb\nc\nd\n```", "| a | b |\n|---|---|\n| 1 | 2 |\n| 3 | 4 |", "- a\n- b\n- c\n- d", "![a](a.png)"]
    .every((part) => height(some(3) + "\n\n" + part) > base + 60);
})());
const lines = (n, settings) => height(some(2) + "\n\n```\n" + "x".repeat(n) + "\n```", settings);
check("a long line of code counts the lines it goes on for", lines(400) > lines(1) + 100 && lines(400) < lines(1) + 200);
check("with wrapping off its length does not count", lines(400, { wrapCode: false }) === lines(1, { wrapCode: false }));
const cells = (n, cell) => "| " + Array(n).fill(cell).join(" | ") + " |\n";
const grid = (n, cell, rows) => cells(n, "Name") + cells(n, "---") + cells(n, cell).repeat(rows);
// Measured as above: the page of the table in the window asked for.
check("a table on the whole window is guessed within 15 percent", near(height(grid(4, "Breakfast at the bakery by the old station near the harbour", 3)), 591));
check("a table in its own box counts four fifths of the window at most", (() => {
  const h = height("Words.\n\n" + grid(14, "Breakfast at the bakery", 40));
  return h > 832 && h <= 1040;
})());
check("a box for a missing picture counts, and so does its text", (() => {
  const facts = (state) => ({ pictures: () => ({ "a.png": { state, bytes: 90000 } }) });
  const one = height(some(1) + "\n\n![a](a.png)", {}, facts("missing")), two = height(some(1) + "\n\n![a](a.png)\n\n![a](a.png)", {}, facts("missing"));
  return two > one + 80 && two < one + 130 && height(some(1) + "\n\n![a](a.png)", {}, facts("ok")) > one + 200;
})());
check("closed details count as one line", height(some(3) + "\n\n<details><summary>More</summary>\n\n" + some(9) + "\n\n</details>") < height(some(4)));
check("larger text needs a higher window", height(some(4), { textSize: 24 }) > height(some(4), { textSize: 14 }));
check("all eight themes are guessed within 15 percent", SD.ENUMS.theme.every((theme) => near(height(some(4), { theme }), { ia: 850, magazine: 688, "eink-paper": 897, eink: 897, tm: 742, paper: 728, read: 728, mono: 843 }[theme])));
check("text without spaces wraps too", height("漢".repeat(900)) > 700 && height("x".repeat(1400)) > 700);
check("the line on top counts when there is one", (() => {
  const own = loadCore().SD, before = own.render(some(4)).height;
  own.register({ id: "line", top: () => "<p>1 min read</p>" });
  return own.render(some(4)).height > before + 30;
})());
check("turned off: no wish, the host opens as before", height("Hi.", { fitWindow: false }) === 0);
check("the browser decides about its own window", height("Hi.", { surface: "cli" }) === 0 && height("Hi.", {}, { bodyOnly: true }) === 0);
check("the plug-in adds nothing to the page", (() => {
  const bare = loadCore();
  bare.SD.register({ id: "opening" });
  const a = SD.render(some(3), {}), b = bare.SD.render(some(3), {});
  return ["body", "css", "chrome", "top", "attrs"].every((k) => a[k] === b[k]);
})());
check("a large document is quick to guess", (() => {
  const own = SD.plugin("opening"), html = SD.render(some(1800)).body + "<a <b ".repeat(20000);
  const start = work();
  own.height(html, SD.config(), { facts: {}, pictures: () => ({}) });
  return work() - start < 100;
})());

// ---- The place in the browser page, with a small stand-in for the browser ----

const booted = loadCore().SD;
booted.plugins().forEach((id) => { if (id !== "opening") booted.register({ id }); });

function browser(texts, o) {
  o = Object.assign({ store: {}, hash: "", id: "doc-a", settings: {} }, o);
  const on = {}, high = 200;
  const win = {
    scrollY: 0, innerHeight: 600, location: { hash: o.hash }, history: { scrollRestoration: "auto" },
    addEventListener: (t, f) => { on[t] = f; }, setTimeout: (f) => { f(); return 0; },
    scrollTo(to) { win.scrollY = Math.max(0, Math.min(to.top, texts.length * high - 600)); }
  };
  const keys = () => Object.keys(o.store);
  const store = { get length() { return keys().length; }, key: (i) => keys()[i], getItem: (k) => k in o.store ? o.store[k] : null,
    setItem: (k, v) => { if (o.full) throw new Error("full"); o.store[k] = v; }, removeItem: (k) => { delete o.store[k]; } };
  Object.defineProperty(win, "localStorage", { get() { if (o.blocked) throw new Error("blocked"); return o.none ? null : store; } });
  const els = texts.map((textContent, i) => ({ textContent, closest: () => null, querySelector: () => null, getClientRects: () => [1],
    getBoundingClientRect: () => ({ top: i * high - win.scrollY, height: high }) }));
  const doc = { defaultView: win, querySelectorAll: () => els, addEventListener: (t, f) => { on[t] = f; } };
  const before = booted.errors.length;
  booted.boot(doc, Object.assign({ surface: "cli" }, o.settings), { documentId: o.id });
  (on.DOMContentLoaded || (() => {}))(); (on.load || (() => {}))();
  return { store: o.store, y: () => win.scrollY, quiet: () => booted.errors.length === before,
    read(y) { win.scrollY = y; (on.scroll || (() => {}))(); (on.pagehide || (() => {}))(); return this; } };
}
const texts = Array.from({ length: 30 }, (_, i) => "Passage " + i);
const store = browser(texts).read(2250).store;

check("the page opens where the reader stopped", browser(texts, { store }).y() === 2250);
check("the first open is at the top", browser(texts).y() === 0);
check("one window or less is not kept", Object.keys(browser(texts).read(600).store).length === 0 && Object.keys(browser(texts).read(601).store).length === 1);
check("back at the top: the place is forgotten", (() => {
  const s = browser(texts).read(2250).store;
  return Object.keys(browser(texts, { store: s }).read(0).store).length === 0;
})());
check("new text above moves the place along", browser(["New", "Newer"].concat(texts), { store }).y() === 2650);
check("the passage itself was rewritten: the same number", browser(texts.map((t, i) => i === 11 ? "Other" : t), { store }).y() === 2200);
check("a passage that comes twice: the nearest one", (() => {
  const twice = texts.slice(); twice[3] = twice[20] = "Same";
  return browser(twice, { store: browser(twice).read(4000).store }).y() === 4000;
})());
check("a link to a heading wins", browser(texts, { store, hash: "#money" }).y() === 0);
check("two documents never share a place", browser(texts, { store, id: "doc-b" }).y() === 0 &&
  Object.keys(browser(texts, { store: Object.assign({}, store), id: "doc-b" }).read(3000).store).length === 2);
check("the store holds no text and no path", !/Passage/.test(JSON.stringify(store)) && Object.keys(store).join() === "sd-place-doc-a");
check("turned off: opens at the top, and every place is deleted, nothing else", (() => {
  const s = Object.assign({ "sd-zoom": "110", "sd-place-x": "{}" }, store);
  const b = browser(texts, { store: s, settings: { resumeReading: false } }).read(3000);
  return Object.keys(b.store).join() === "sd-zoom";
})());
check("a blocked, missing or full store changes nothing", [{ blocked: true }, { none: true }, { full: true }]
  .every((o) => { const b = browser(texts, o).read(3000); return b.quiet() && b.y() === 3000; }));
check("a broken entry is a first open", ["{", "null", "[]", '{"n":"x"}', '{"n":2,"part":0}']
  .every((v) => { const b = browser(texts, { store: { "sd-place-doc-a": v } }); return b.quiet() && b.y() === 0; }));
check("no id from the host: nothing is kept", Object.keys(browser(texts, { id: "" }).read(3000).store).length === 0);
check("the 500 documents opened last are kept", (() => {
  const s = {};
  for (let i = 0; i < 520; i++) s["sd-place-" + i] = JSON.stringify({ n: 1, part: 0, text: "x", at: i });
  browser(texts, { store: s });
  return Object.keys(s).length === 500 && !("sd-place-19" in s) && "sd-place-20" in s;
})());
// ---- Every document ends ----
// Each level of a list or a quote takes room from the text until none is left. A fault here is a
// loop without an end, so each page has a time limit: a stopped one fails and the run goes on.
const deep = {
  "19 quotes and a letter, 39 bytes": "> ".repeat(19) + "a",
  "quotes to 40 levels": Array.from({ length: 40 }, (_, i) => "> ".repeat(i + 1) + "a\n").join("\n"),
  "lists to 40 levels": Array.from({ length: 40 }, (_, i) => "  ".repeat(i) + "- some words").join("\n"),
  "a long word, a table and a picture in 40 lists": Array.from({ length: 40 }, (_, i) => "  ".repeat(i) + "- a").join("\n") +
    "\n\n" + ["w".repeat(3000), "| a | b |\n|---|---|\n| " + "w".repeat(300) + " | 2 |", '<img src="a.png" width="900">'].map((b) => b.replace(/^/gm, "  ".repeat(40))).join("\n\n"),
};
// An indented line of code that goes on below, in lists and quotes of 1 to 12 levels.
const code = ["```", " ".repeat(30) + "x".repeat(200), "```"];
for (let d = 1; d <= 12; d++) {
  deep["long code in a list of level " + d] = Array.from({ length: d }, (_, i) => "  ".repeat(i) + "- a").join("\n") + "\n\n" + code.map((l) => "  ".repeat(d) + l).join("\n");
  deep["long code in a quote of level " + d] = code.map((l) => "> ".repeat(d) + l).join("\n");
}
Object.entries(deep).forEach(([name, src]) => [undefined, 24, 32].forEach((textSize) => {
  const ctx = loadCore();
  ctx.SRC = src; ctx.CFG = { textSize };
  let h = 0;
  try { h = vm.runInContext("SD.render(SRC, CFG, {}).height", ctx, { timeout: 2000 }); } catch (e) { h = 0; }
  check(name + ", text size " + (textSize || "as it comes"), h >= 320 && h <= 1040 && ctx.SD.errors.length === 0);
}));

check("no hook failed", SD.errors.length === 0 && booted.errors.length === 0);

if (fail) { console.error("\nopening: " + fail + " FAILED"); process.exit(1); }
console.log("\nopening: PASS");
