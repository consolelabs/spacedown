// test-changes.js: what changed since the document was last opened (Resources/changes.js).
// The core in node, with a clock the test sets; then the page of the CLI in a headless
// browser, one browser that opens page after page (skipped when there is none).
// Run: node test-changes.js  ->  exit 0 + "changes: PASS".
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn, spawnSync } = require("child_process");
const { loadCore } = require("./load-core"), { work } = require("./time-core");

const ROOT = path.join(__dirname, "..", "..", "..");
let fail = 0;
function check(name, cond, more) {
  if (cond) { console.log("  ok: " + name); } else { console.error("  FAIL: " + name + (more ? "\n        " + more : "")); fail++; }
}

const SD = loadCore().SD;
const MIN = 60 * 1000;
const T0 = Date.UTC(2026, 0, 5, 9, 0, 0);

// One reader and one document: open(text, minute) renders with what the last open gave back.
function reader(memory = null) {
  return {
    memory,
    open(src, minute, settings = {}) {
      let page;
      SD.register({ id: "probe", order: 21, top: (cfg, p) => { page = p; return ""; } });
      const out = SD.render(src, settings, { now: T0 + minute * MIN, memory: this.memory });
      // The host writes only when the core gives a memory back.
      if (out.memory) this.memory = out.memory;
      return Object.assign({ marks: marked(out.body), changes: page.changes }, out);
    }
  };
}
const text = (html) => html.replace(/<\/?(?:td|th)\b[^>]*>/g, " ").replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
// The own text of each marked element, in order.
function marked(body) {
  return [...body.matchAll(/<(\w+)(?: id="[^"]*")? data-sd-new="[^"]*"[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => text(m[2]));
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const TRIP = `# Four days on the coast

One slow train and a small island.

## Before we go

- [x] Book the rooms
- [ ] Buy ferry tickets
- [ ] Pack the rain jackets

> [!note] Trains
> All trains run every day.

> A quote stays a quote.

| Day | From | Leaves |
|---|---|---|
| Friday | Olmeda | 09:15 |
| Saturday | Illa Nau | 17:30 |

\`\`\`sh
for day in arrel/*; do
  echo "$day"
done
\`\`\`

The market is open until two.
`;
const EDIT = TRIP.replace("small island", "large island").replace("17:30", "18:10");
const EDITED = ["One slow train and a large island.", "Saturday Illa Nau 18:10"];
const REWRITTEN = "# Another trip\n\nNothing here is from before.\n\nThe market is open until two.\n";

// ---- the rules ----
console.log("passages (G1, G2, G8)");
{
  const all = (src) => { const r = reader(); r.open("x", 0); return r.open(src, 1).changes.count; };
  check("a passage is a paragraph, a heading, a list item, a row of a table or a block of code", all(TRIP) === 13, all(TRIP));
  const after = (from, to) => { const r = reader(); r.open(from, 0); return r.open(to, 1).marks; };
  const one = (a, b, want) => same(after(TRIP, TRIP.replace(a, b)), want);
  check("one word marks its paragraph", one("small island", "large island", [EDITED[0]]));
  check("a heading", one("Before we go", "Before we leave", ["Before we leave"]));
  check("a tick marks its list item", one("[ ] Buy", "[x] Buy", ["Buy ferry tickets"]));
  check("one cell marks its row", one("17:30", "18:10", [EDITED[1]]));
  check("a word moved to the next cell", after("a\n\nb\n\n| x y | z |\n|---|---|", "a\n\nb\n\n| x | y z |\n|---|---|").length === 1);
  check("one line marks its block of code", one("done", "done # all", ['for day in arrel/*; do echo "$day" done # all']));
  check("a paragraph in a callout and in a quote", one("every day", "each day", ["All trains run each day."]) &&
    one("stays a quote", "is a quote", ["A quote is a quote."]));
  check("another kind of callout marks its first passage", one("[!note]", "[!warning]", ["All trains run every day."]));
  check("another picture marks its paragraph", after("a\n\nb\n\n![Map](map.svg)", "a\n\nb\n\n![Map](map-2.svg)").length === 1);
  check("a formula", same(after("a\n\nb\n\n$$x^2$$", "a\n\nb\n\n$$x^3$$").length, 1) && after("a\n\n$x^2$ b", "a\n\n$x^2$  b").length === 0);
  check("spaces, line breaks and blank lines are no change", same(after(TRIP,
    TRIP.replace("slow train and", "slow  train\nand").replace("- [ ] Pack", "\n- [ ] Pack").replace("| Friday |", "|   Friday   |").replace(/\n\n/g, "\n\n\n")), []));
  check("bold is no change, the words are the same", one("slow", "**slow**", []));
  const parts = TRIP.split("\n\n");
  check("another order is no change", same(after(TRIP, parts.slice().reverse().join("\n\n")), []));
  check("a deleted passage leaves no mark", same(after(TRIP, TRIP.replace("The market is open until two.\n", "").replace("- [x] Book the rooms\n", "")), []));
  check("an inner list: only the item that changed", same(after("- a\n  - b\n  - c\n- d\n\nx\n\ny", "- a\n  - b\n  - cc\n- d\n\nx\n\ny"), ["cc"]) &&
    same(after("- a\n  - b\n  - c\n- d\n\nx\n\ny", "- aa\n  - b\n  - c\n- d\n\nx\n\ny"), ["aa"]));
  check("a paragraph and code further down in an item stand alone", same(after("- a\n\n  b\n\n      code\n- d\n\nx", "- a\n\n  bb\n\n      code\n- d\n\nx"), ["bb"]) &&
    same(after("- a\n\n  b\n\n  ```\n  code\n  ```\n- d\n\nx", "- a\n\n  b\n\n  ```\n  code2\n  ```\n- d\n\nx"), ["code2"]));
  check("a frontmatter row", same(after("---\na: 1\nb: 2\n---\n\nx\n\ny", "---\na: 1\nb: 3\n---\n\nx\n\ny"), ["b 3"]));
  check("other words in a link that looks like a footnote are text", after('a <a href="#fn1" class="footnote-ref">old</a>\n\nb', 'a <a href="#fn1" class="footnote-ref">new</a>\n\nb').length === 1);
  check("the number of a footnote is not text", same(after(
    'a <a href="#fn1" class="footnote-ref"><sup>1</sup></a>\n\nb', 'a <a href="#fn2" class="footnote-ref"><sup>2</sup></a>\n\nb'), []));
  check("tags left open, a comment, a script: no error, nothing lost", same(after(
    "<p>one\n<p>two <!-- <p>x --> <script>'<li>'</script>\n\nlast\n\nend", "<p>one\n<p>three <!-- <p>y --> <script>'<li>z'</script>\n\nlast\n\nend").length, 1) &&
    after("<ul><li>a<li>b</ul>\n\nx\n\n<!-- open", "<ul><li>a<li>c</ul>\n\nx\n\n<!-- open").length === 1);
  check("each tag that carries a passage is seen, in small and capital letters", ["p", "h1", "h2", "h3", "h4", "h5", "h6", "li", "tr", "pre", "P", "LI"].every((t) => {
    const r = reader(), run = (w) => "x\n\ny\n\n<" + t + ">" + w + "</" + t + ">\n"; r.open(run("a"), 0); return r.open(run("b"), 1).changes.count === 1; }));
  check("depth: lists and quotes around a passage are counted", (() => {
    const r = reader(), run = (w) => "x\n\ny\n\nz\n\n- a\n  1. b\n     - " + w + "\n\n> > " + w + "\n>\n> - " + w + "\n"; r.open(run("a1"), 0);
    return same([...r.open(run("b1"), 1).body.matchAll(/data-sd-new="([^"]*)"/g)].map((m) => m[1]), ["3.1-0", "0-2", "1-1"]); })());
  check("a number of three digits or more pushes its bar out, of two digits not", (() => {
    const r = reader(), run = (w) => "x\n\ny\n\nz\n\n99. a\n100. " + w + "\n101. c\n\nx2\n\n2024. " + w + "\n2025. d\n\ny2\n\n9. a\n10. " + w + "\n"; r.open(run("a1"), 0);
    return same([...r.open(run("b1"), 1).body.matchAll(/data-sd-new="([^"]*)"/g)].map((m) => m[1]), ["1.3-0", "1.7-0", "1.1-0"]); })());
  check("an empty document, and one with no passage", same(after("", ""), []) && same(after("<div>a</div>", "<div>b</div>"), []));
}

console.log("marks (G3, G4, G6, G12)");
{
  const r = reader(); r.open(TRIP, 0);
  const p = r.open(EDIT, 1);
  check("the number is the number of marks", p.changes.count === 2 && p.changes.mostly === false && same(p.marks, EDITED));
  check("the first one has the id the line on top links to", p.changes.firstId && p.body.split('id="' + p.changes.firstId + '"').length === 2 &&
    p.body.indexOf('id="' + p.changes.firstId + '"') < p.body.indexOf("large island"));
  check("the line on top says the number and leads to the first one", p.chrome.includes('<a href="#' + p.changes.firstId + '">2 new passages</a>') && p.body.includes('id="' + p.changes.firstId + '"'));
  check("without the marks the body is the same", p.body.replace(/ id="sd-new"| data-sd-new="[^"]*"/g, "") === SD.render(EDIT, { markChanges: false }).body);
  check("VoiceOver: the word New stands before each passage, and is no text of the page", /::before[^}]*content:"New"/.test(p.css) && !/>New</.test(p.body));
  check("the bar is 3 points wide and 18 points out", /width:3px/.test(p.css) && /left:calc\(-18px - var\(--sd-new-in/.test(p.css));
  check("print shows no bar", /@media print\{[^}]*::before\{display:none\}\}/.test(p.css));
  const own = SD.plugin("changes").transform("<h2 id=\"sd-h-a\">New</h2><p>x</p><p>y</p>", SD.config({}),
    { facts: { now: T0, memory: JSON.parse(reader().open("x\n\ny", 0).memory), bodyOnly: false } });
  check("a heading keeps the id the outline gave it", (own.match(/ id=/g) || []).length === 1);
  const taken = reader(); taken.open('a\n\nb\n\n<p id="sd-new">c</p>', 0);
  const free = taken.open('aa\n\nb\n\n<p id="sd-new">c</p>', 1);
  check("an id the document writes is not the place of the jump", free.body.split(' id="' + free.changes.firstId + '"').length === 2 &&
    free.body.indexOf(' id="' + free.changes.firstId + '"') < free.body.indexOf(">b<"));
  const five = "a\n\nb\n\nc\n\nd\n\ne", share = (n) => { const x = reader(); x.open(five, 0); return x.open(five.replace(/[a-e]/g, (l) => (l.charCodeAt(0) - 97 < n ? l + l : l)), 1); };
  check("60 percent new: bars. More: no bar, mostly new, still a place to go to", share(3).marks.length === 3 && !share(3).changes.mostly &&
    share(4).marks.length === 0 && share(4).changes.mostly && share(4).changes.count === 4 && share(4).body.includes('id="' + share(4).changes.firstId + '"'));
}

// ---- the states of one document, and every step from one to the next (G5 to G11) ----
console.log("states");
{
  const none = (p) => p.marks.length === 0 && p.changes && p.changes.count === 0 && p.changes.firstId === "" && !/data-sd-new|sd-new/.test(p.body + p.css);
  const bars = (p, want) => same(p.marks, want) && p.changes.count === want.length;
  const mostly = (p) => p.marks.length === 0 && p.changes.mostly && p.changes.count > 0;
  const states = { // each brings a new reader into the state, at minute 0
    "read": () => { const r = reader(); r.open(TRIP, -30); r.open(TRIP, 0); return r; },
    "changed": () => { const r = reader(); r.open(TRIP, -30); r.open(EDIT, 0); return r; },
    "mostly new": () => { const r = reader(); r.open(TRIP, -30); r.open(REWRITTEN, 0); return r; }
  };
  let r = reader();
  check("not known -> first open: no marks, no number", none(r.open(TRIP, 0)));
  check("first open -> same text: no marks", none(r.open(TRIP, 1)) && none(r.open(TRIP, 60)));
  r = states.read();
  check("read -> changed: bars and their number", bars(r.open(EDIT, 5), EDITED));
  check("changed -> again before ten minutes: the same bars", bars(r.open(EDIT, 6), EDITED) && bars(r.open(EDIT, 14.99), EDITED));
  check("changed -> after ten minutes: read", none(r.open(EDIT, 15)) && none(r.open(EDIT, 16)));
  r = states.changed();
  check("changed -> not opened for a week: read", none(r.open(EDIT, 7 * 24 * 60)));
  r = states.changed();
  const more = EDIT.replace("until two", "until three");
  check("changed -> changed again: both bars, each for its own ten minutes",
    bars(r.open(more, 6), [...EDITED, "The market is open until three."]) && bars(r.open(more, 11), ["The market is open until three."]) && none(r.open(more, 16)));
  r = states.changed();
  check("changed -> back to the old text: no marks, and the old text is still known", none(r.open(TRIP, 3)));
  r = states.changed();
  r.open(EDIT, 11);
  check("read -> back to the old text after that: it is new again", bars(r.open(TRIP, 12), ["One slow train and a small island.", "Saturday Illa Nau 17:30"]));
  r = states.read();
  check("read -> mostly new", mostly(r.open(REWRITTEN, 1)));
  check("mostly new -> again before ten minutes", mostly(r.open(REWRITTEN, 10.9)));
  check("mostly new -> after ten minutes: read", none(r.open(REWRITTEN, 11)));
  r = states["mostly new"]();
  check("mostly new -> back to the old text: no marks", none(r.open(TRIP, 1)));
  r = states["mostly new"]();
  r.open(REWRITTEN, 10);
  check("mostly new, read -> one change: a bar", bars(r.open(REWRITTEN.replace("Another trip", "One more trip"), 11), ["One more trip"]));

  for (const [name, make] of Object.entries(states)) {
    const next = { "read": TRIP, "changed": EDIT, "mostly new": REWRITTEN }[name];
    r = make();
    const stays = { "read": none, "changed": (p) => bars(p, EDITED), "mostly new": mostly }[name];
    check(name + " -> moved: the host brings the memory along, nothing changes", stays(reader(r.memory).open(next, 1)));
    check(name + " -> copied, or memory lost: a first open", none(reader().open(next, 1)));
    const before = r.memory, off = r.open(next, 2, { markChanges: false });
    check(name + " -> off: no marks at once, nothing to keep", off.marks.length === 0 && off.changes === undefined && off.memory === "" && !/sd-new/.test(off.body + off.css));
    check(name + " -> off and on again: the host has cleared the memory, a first open", none(reader().open(next, 3)));
    check(name + " -> a clock that jumps back: marks last ten minutes more at most", (() => {
      const back = reader(before); back.open(next, -600); return none(back.open(next, -589));
    })());
  }
  for (const broken of ["", "null", "{", "[]", "{}", '{"v":2,"seen":[]}', '{"v":1,"seen":"x"}']) {
    check("a broken memory is a first open: " + (broken || "empty"), none(reader(broken).open(TRIP, 0)));
  }
  check("dates that are none are left out", none(reader('{"v":1,"seen":[],"shown":{"x":["a"],"1":7},"gone":null}').open("", 0)));
  check("the body only (docx, MCP) has no marks and keeps nothing", (() => {
    const out = SD.render(EDIT, {}, { now: T0, memory: reader().open(TRIP, 0).memory, bodyOnly: true });
    return out.memory === "" && !/sd-new/.test(out.body + out.css);
  })());
}

console.log("memory (G10)");
{
  const r = reader(); r.open(TRIP, 0); r.open(EDIT, 1);
  const words = new Set((TRIP + EDIT).match(/[A-Za-z]{4,}/g));
  check("fingerprints and dates, no word of the text", Object.keys(JSON.parse(r.memory)).join() === "v,seen,shown,gone" &&
    [...words].every((w) => !r.memory.includes(w)));
  for (let i = 0; i < 60; i++) r.open(TRIP.replace("small", "small" + i), 2 + i);
  check("sixty changes in an hour: it holds the last ten minutes, not all of them", r.memory.match(/"[\w]+\.\w+"/g).length < 13 + 30, r.memory);
  const many = (tag) => Array.from({ length: 51000 }, (_, i) => tag + i).join("\n\n");
  const big = reader();
  big.open(many("a"), 0);
  check("a document too long to keep is a first open each time", big.memory === "{}" && big.open(many("b"), 1).changes.count === 0);
}

// ---- broken HTML ----
{
  const text = (last) => "# T\n\n<xmp><p>a</p></xmp>\n\n<p class=it's>One</p>\n\n<p title='x'>Two</p>\n\n" + last + "\n", r = reader();
  r.open(text("Three"), 0);
  const now = r.open(text("Four"), 1);
  check("a quote without an end hides no passage after it, and an xmp is not in the page", same(now.marks, ["Four"]) && !/<xmp|<p>a<\/p>/.test(now.body), JSON.stringify(now.marks));
  // Before, the first took over 20 times as long.
  [["quotes", '<p a="'], ["end tags", "<blockquote>", "</p>"], ["tables", "<table>"]].forEach(([name, tag, end = ""]) => {
    const n = Math.ceil(1e5 / (tag + end).length), src = tag.repeat(n) + end.repeat(n), from = work();
    SD.plugin("changes").transform(src, SD.config({}), { facts: { now: T0, memory: null } });
    const ms = Math.round(work() - from);
    check("many " + name + " without a partner take one pass (" + ms + " ms)", ms < 500);
  });
}

// ---- many edits on the fixtures, against lists of passages ----
console.log("random edits");
{
  const { marked: md } = loadCore();
  const squeeze = (s) => s.replace(/\s+/g, "");
  // The passages of a text from marked's tokens, another way than changes.js reads the HTML.
  function list(src) {
    const out = [];
    let label = "";
    const push = (s) => { if (squeeze(label + s)) out.push(squeeze(label + s)); label = ""; };
    (function walk(tokens) {
      for (const t of tokens) {
        if (t.type === "heading" || t.type === "paragraph") {
          const callout = /^\[!\w+\][^\n]*$/.test(t.text);
          if (callout) label = t.text; else push(t.text);
        } else if (t.type === "code") push(t.text);
        else if (t.type === "table") [t.header, ...t.rows].forEach((row) => push(row.map((c) => "|" + c.text).join("")));
        else if (t.type === "blockquote") walk(t.tokens);
        else if (t.type === "list") {
          for (const item of t.items) {
            const [first, ...rest] = item.tokens.filter((x) => x.type !== "space" && x.type !== "checkbox");
            push((item.task ? (item.checked ? "[x]" : "[ ]") : "-") + (first ? first.text : ""));
            walk(rest);
          }
        }
      }
    })(md.lexer(src, { gfm: true, breaks: true }));
    return out;
  }
  // Which passages are new, from the list of all opens so far: each { at, passages }.
  function expected(opens) {
    const last = opens[opens.length - 1];
    return last.passages.filter((p) => {
      let since = null, away = null; // since: first shown at, -1 for "was there at the first open"
      opens.forEach((o, i) => {
        if (away !== null && o.at - away >= 10) { since = null; away = null; }
        if (o.passages.includes(p)) { if (since === null) since = i ? o.at : -1; away = null; }
        else if (since !== null && away === null) away = o.at;
      });
      return since !== -1 && last.at - since < 10;
    });
  }

  let seed = 20260105;
  const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed >>> 8) % n; };
  const strip = (s) => s.replace(/^---\n[\s\S]*?\n---\n/, "");
  // Texts whose tokens say the same as the page: no raw HTML, no math that spans blocks.
  const sources = ["fixture.md", "reading-en.md", "reading-vi.md", "mcp-lint.md"]
    .map((f) => [f, strip(fs.readFileSync(path.join(ROOT, "tests", "fixture", f), "utf8"))]).concat([["trip", TRIP]]);
  const blocks = (src) => { // split at blank lines, never inside a fence
    const out = []; let cur = [], fence = false;
    for (const line of src.split("\n")) {
      if (/^\s*(```|~~~)/.test(line)) fence = !fence;
      if (!fence && !line.trim()) { if (cur.length) out.push(cur.join("\n")); cur = []; } else cur.push(line);
    }
    if (cur.length) out.push(cur.join("\n"));
    return out;
  };
  let steps = 0, wrong = [], sawBars = 0, sawMostly = 0, sawNone = 0;
  for (const [name, src] of sources) {
    for (let run = 0; run < 12; run++) {
      const r = reader(), opens = [];
      let now = blocks(src), minute = 0;
      const old = [];
      for (let step = 0; step < 14; step++) {
        const edits = step ? rnd(4) : 0;
        old.push(now.slice());
        for (let e = 0; e < edits; e++) {
          const i = rnd(now.length || 1), what = rnd(9);
          if (what === 0) now.splice(i, 1);
          else if (what === 1) now.splice(i, 0, "Fresh text number " + rnd(1e6) + ".");
          else if (what === 2 && now.length > 1) { const [b] = now.splice(i, 1); now.splice(rnd(now.length + 1), 0, b); }
          else if (what === 3) now = old[rnd(old.length)].slice(); // undo
          else if (what === 4) now[i] = (now[i] || "").replace(/- \[( |x)\]/, (m, c) => (c === "x" ? "- [ ]" : "- [x]"));
          else if (what === 5) now.splice(i, 0, "- item " + rnd(50) + "\n  - inner " + rnd(50) + "\n- item " + rnd(50));
          else if (what === 6 && rnd(8) === 0) now = now.map((b, k) => (rnd(10) < 8 ? "Rewritten " + k + " " + rnd(1e6) : b));
          else if (/^[A-Z][^`$|<\[\n]*$/m.test(now[i] || "")) now[i] = now[i].replace(/^[A-Z][^`$|<\[\n]*$/m, (l) => l + " more" + rnd(1e6));
        }
        minute += [0.5, 3, 9.75, 10, 25][rnd(5)];
        const text = now.join("\n\n") + "\n", got = r.open(text, minute);
        opens.push({ at: minute, passages: list(text) });
        const want = expected(opens), total = opens[opens.length - 1].passages.length, most = want.length > 0.6 * total;
        steps++;
        if (most) sawMostly++; else if (want.length) sawBars++; else sawNone++;
        if (got.changes.count !== want.length || got.changes.mostly !== most || got.marks.length !== (most ? 0 : want.length)) {
          wrong.push(name + " run " + run + " step " + step + ": " + got.changes.count + " marked, the reference says " + want.length + " of " + total);
        }
      }
    }
  }
  check(steps + " opens agree with the reference (" + sawBars + " with bars, " + sawMostly + " mostly new, " + sawNone + " without)",
    !wrong.length && sawBars > 50 && sawMostly > 10 && sawNone > 50, wrong.slice(0, 5).join("\n        "));
  check("no hook failed", SD.errors.length === 0, SD.errors[0]);
}

// ---- the page of the CLI ----
// No test opens a browser on a real Mac: noBrowser is then the skip line (tests/browser-ok.sh).
const noBrowser = spawnSync("/bin/bash", [path.join(__dirname, "../../../tests/browser-ok.sh")], { encoding: "utf8" }).stdout.trim();
function findBrowser() {
  if (noBrowser) return undefined;
  return [process.env.SPACEDOWN_TEST_BROWSER, "/Applications/Helium.app/Contents/MacOS/Helium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome", "/usr/bin/chromium"].find((b) => b && fs.existsSync(b));
}

// Run one headless browser until the page has written PROBE<base64 JSON>END; null when it never does.
async function browse(browser, dir, page, width = 820) {
  const dom = await new Promise((done) => {
    const child = spawn(browser, ["--headless=new", "--user-data-dir=" + path.join(dir, "profile"), "--disable-gpu", "--no-first-run",
      `--window-size=${width},900`, "--virtual-time-budget=20000", "--dump-dom", "file://" + path.join(dir, page)], { stdio: ["ignore", "pipe", "ignore"] });
    let text = "";
    const stop = () => { clearTimeout(timer); child.kill("SIGKILL"); done(text); };
    const timer = setTimeout(stop, 45000);
    child.stdout.on("data", (d) => { text += d; if (/PROBE[\w+/=]+END<\/pre>/.test(text)) stop(); });
    child.on("exit", stop);
  });
  const probe = /PROBE([\w+/=]+)END<\/pre>/.exec(dom);
  return probe && JSON.parse(Buffer.from(probe[1], "base64").toString("utf8"));
}
// The helpers of a stopped browser may write for a moment longer. A folder left behind in the
// temporary folder is no failure.
function cleanUp(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (e) { console.log("  note: left " + dir); }
}
const PROBE = (json) => 'var pre = document.createElement("pre"); pre.id = "probe"; pre.textContent = "PROBE" + btoa(unescape(encodeURIComponent(' + json + '))) + "END"; document.body.appendChild(pre);';

// The page buildPreviewHTML makes, for one render.
function panelPage(out) {
  const res = (f) => fs.readFileSync(path.join(__dirname, "Resources", f), "utf8");
  return '<!doctype html><html lang="en" ' + out.attrs + '><head><meta charset="utf-8"><style>body { margin: 0; padding: 16px 22px; }</style><style>' +
    res("katex.min.css") + "</style>" + fs.readFileSync(path.join(ROOT, "assets", "vscode-preview-head.html"), "utf8") +
    ["hljs-theme.css", "ql-reading.css", "ql-settings.css"].map((f) => "<style>" + res(f) + "</style>").join("") +
    "<style>" + out.css + "</style></head><body>" + out.chrome + out.top + out.body;
}

// Where the bars of the preview stand, in every theme: the CSS counts the indents by hand.
async function panelTest() {
  console.log("the page of the preview");
  const browser = findBrowser();
  if (!browser) { console.log("  " + (noBrowser || "skip: no headless Chromium-family browser found")); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sd-changes-"));
  const deep = "\n- outer\n  - inner\n    1. third\n\n> quote\n>\n> > two\n>\n> - in a quote\n>\n>   ```\n>   code\n>   ```\n\n" +
    "| Day | From | To | Leaves | What we do there on that day of the trip |\n|---|---|---|---|---|\n| Friday | Olmeda | Tormes | 09:15 | Beach until lunch, then the long walk to the next station |\n\n" +
    "- a list with a table\n\n  | Name | Kind |\n  |---|---|\n  | Vell | town |\n  | Senna | town |\n\n| Stop | Time |\n|---|---|\n| Vell | 10:00 |\n";
  const src = TRIP + deep, r = reader();
  r.open(src, 0);
  const now = EDIT + deep.replace("inner", "inner two").replace("third", "fourth").replace("> > two", "> > three").replace("in a quote", "in the quote").replace("code\n", "code 2\n").replace("09:15", "09:20").replace("Senna | town", "Senna | village").replace("Stop | Time", "Stop | Leaves");
  const out = r.open(now, 1), plain = SD.render(now, { markChanges: false }, {});
  // The same document without marks, under the marked one, to compare the heights.
  fs.writeFileSync(path.join(dir, "panel.html"), panelPage(out) + `<script>addEventListener("load", function () {
    var root = document.documentElement, log = {}, body = document.body, marked = body.innerHTML;
    ["ia", "magazine", "eink-paper", "eink", "tm", "paper", "read", "mono"].forEach(function (theme) {
      root.setAttribute("data-sd-theme", theme);
      var edges = function () { return JSON.stringify([root.scrollHeight].concat([].map.call(document.querySelectorAll("table,pre,p,li"), function (el) { return Math.round(el.getBoundingClientRect().right); }))); };
      var one = { bars: [], tall: edges() };
      var slide = document.querySelector(".sd-slide"), column = slide.getBoundingClientRect().left + parseFloat(getComputedStyle(slide).paddingLeft);
      one.wide = Math.round(innerWidth - document.querySelector("table:has(>.sd-full)").getBoundingClientRect().width);
      one.gutter = Math.round(innerWidth - document.documentElement.getBoundingClientRect().width);
      document.querySelectorAll("[data-sd-new]").forEach(function (el) {
        var host = el.tagName === "TR" ? el.children[0] : el, r = host.getBoundingClientRect(), s = getComputedStyle(host, "::before");
        // A table on the whole window has its bar beside the table.
        var full = el.closest("table:has(>.sd-full)");
        one.bars.push({ tag: host.tagName + " " + el.dataset.sdNew, out: r.left + parseFloat(s.left) - (full ? full.getBoundingClientRect().left : column), w: s.width, h: parseFloat(s.height), of: r.height, word: s.content, cut: (function () {
          for (var up = host.parentElement; up !== document.body; up = up.parentElement) if (getComputedStyle(up).overflowX !== "visible" && up.getBoundingClientRect().left > r.left + parseFloat(s.left) + 0.5) return true;
          return false; })() });
      });
      body.innerHTML = PLAIN;
      one.plain = edges();
      body.innerHTML = marked;
      log[theme] = one;
    });
    ${PROBE("JSON.stringify(log)")}
  }); var PLAIN = ${JSON.stringify(plain.chrome + out.top + plain.body).replace(/</g, "\\u003c")};</script></body></html>`);
  const log = await browse(browser, dir, "panel.html"), narrow = await browse(browser, dir, "panel.html", 500);
  cleanUp(dir);
  check("in a narrow window each bar is 18 out too", !!narrow && Object.values(narrow).every((one) => one.bars.length === 10 && one.bars.every((b) => Math.abs(b.out + 18) < 0.6)), narrow && JSON.stringify(narrow.ia.bars.map((b) => [b.tag, b.out, b.cut])));
  check("the browser measured eight themes", !!log && Object.keys(log).length === 8);
  if (!log) return;
  for (const [theme, one] of Object.entries(log)) {
    check(theme + ": every bar is 3 wide, 18 out from the text column or a full table at any depth, as high as its passage, not cut off",
      one.bars.length === 10 && one.bars.every((b) => Math.abs(b.out + 18) < 0.6 && b.w === "3px" && b.h > 8 && b.h < b.of && !b.cut && b.word === '"New"'), JSON.stringify(one.bars));
    check(theme + ": the wide table takes the whole window less 29 on each side", [58, 58 + one.gutter].includes(one.wide), one.wide + " " + one.gutter); // Chrome keeps the room of a scroll bar out of 100vw
    check(theme + ": the marks move nothing, no edge and no height", one.tall === one.plain, one.tall + " and " + one.plain);
  }
}

async function pageTest() {
  console.log("the page of the CLI");
  const browser = findBrowser();
  if (!browser || process.platform !== "darwin") { console.log("  " + (noBrowser || "skip: no headless Chromium-family browser found")); return; }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sd-changes-"));
  const doc = path.join(dir, "trip.md"), copy = path.join(dir, "copy.md");
  // What a browser reads as plain text is no passage: the marks after it stay where they belong.
  const LONG = TRIP + "\n<noscript><p>x</p></noscript>\n\n<iframe><p>x</p></iframe>\n\n<xmp><p>x</p></xmp>\n\n- outer\n  - inner\n\n1. first\n\n   second\n\nText with a note[^a] and one[^b].\n\n[^a]: The first note.\n[^b]: The second note.\n";
  const LONG2 = LONG.replace("small island", "large island").replace("17:30", "18:10").replace("- outer", "- outer two").replace("done\n", "done # all\n").replace("The second note", "Another note").replace("| Leaves |", "| Departs |");
  // [what, text, minute, more]: each is one page; the browser goes from one to the next.
  const steps = [
    ["first", LONG, 0], ["same", LONG, 1], ["changed", LONG2, 2], ["again", LONG2, 11], ["read", LONG2, 12],
    ["mostly", REWRITTEN, 13], ["copy", LONG, 14, { file: copy }], ["off", LONG2, 15, { off: true }], ["on", LONG2, 16],
    ["notes", LONG2.replace("Text with", "Before it[^c] text with") + "[^c]: A third note.\n", 17],
    ["full", LONG, 18, { full: true }]
  ];
  // A theme for each page, so that every one of the eight is measured.
  const themes = ["ia", "tm", "magazine", "eink-paper", "eink", "paper", "read", "mono"];
  steps.forEach(([name, src, minute, more = {}], i) => {
    const file = more.file || doc, out = path.join(dir, name + ".html");
    fs.writeFileSync(file, src);
    const prefs = path.join(dir, "prefs.json"), plist = path.join(dir, "prefs.plist");
    fs.writeFileSync(prefs, JSON.stringify(more.off ? { markChanges: false } : { markChanges: true }));
    spawnSync("plutil", ["-convert", "binary1", "-o", plist, prefs]);
    const run = spawnSync("bash", [path.join(ROOT, "bin", "spacedown"), file, "--out", out, "--no-open", "--font-mode=" + themes[i % themes.length]],
      { encoding: "utf8", env: Object.assign({}, process.env, { SPACEDOWN_PREFS: plist }) });
    if (run.status !== 0) throw new Error("spacedown failed: " + run.stderr);
    let html = fs.readFileSync(out, "utf8");
    const at = html.lastIndexOf("SD.boot(document, ");
    if (at < 0) throw new Error("no SD.boot in the page");
    const next = steps[i + 1] ? steps[i + 1][0] + ".html" : null;
    // The clock and the probe: the height of the page before and after the marks, then all bars.
    const before = `var tall = document.documentElement.scrollHeight, seen = null, errors = [];
      window.onerror = function (m) { errors.push(m); };
      ${more.full ? 'var put = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k.indexOf("sd-changes:") === 0) throw new Error("QuotaExceededError"); put.call(this, k, v); };' : ""}
      SD.register({ id: "probe", order: 25, init: function (d, c, f) { seen = f.changes || null; } });\n`;
    const boot = html.slice(at).replace(/(SD\.boot\(document, .*, \{)(.*\}\);)/, (w, a, b) => a + '"now":' + (T0 + minute * MIN) + "," + b);
    const after = `<script>addEventListener("load", function () { setTimeout(function () {
      var bars = [].map.call(document.querySelectorAll(".sd-new-bars i"), function (b) { var r = b.getBoundingClientRect(), y = r.top + r.height / 2;
        return { x: r.left, w: r.width, top: r.top, bottom: r.bottom, y: y, colour: getComputedStyle(b).backgroundColor }; });
      // The bar of a header row stands in its first cell.
      var all = document.querySelectorAll("[data-sd-new]");
      [].forEach.call(all, function (e, i) { var th = e.parentElement; if (th.tagName !== "TH") return;
        var r = th.getBoundingClientRect(), s = getComputedStyle(e, "::before"), x = r.left + parseFloat(s.left), top = r.top + parseFloat(s.top);
        bars.splice(i, 0, { x: x, w: parseFloat(s.width), top: top, bottom: top + parseFloat(s.height), y: top + parseFloat(s.height) / 2, colour: s.backgroundColor }); });
      var els = [].map.call(all, function (e) { var el = e.tagName === "I" ? e.parentElement : e, r;
        if (el.tagName === "TH") el = el.parentElement;
        r = el.getBoundingClientRect();
        var slide = el.closest(".sd-slide, #footnotes"), before = getComputedStyle(e.tagName === "TR" ? e.children[0] : e, "::before");
        var own = el.cloneNode(true);
        own.querySelectorAll(".sd-aside").forEach(function (a) { a.remove(); });
        return { tag: el.tagName, text: own.textContent.replace(/\\s+/g, " ").trim(), top: r.top, bottom: r.bottom, left: slide.getBoundingClientRect().left + parseFloat(getComputedStyle(slide).paddingLeft), word: before.content }; });
      var log = JSON.parse(sessionStorage.getItem("log") || "[]");
      var line = document.querySelector(".sd-line"), link = line && line.querySelector("a"), at = location.href, went = null;
      if (link) {
        document.body.style.paddingBottom = "2000px";
        link.click();
        went = { top: document.getElementById(seen.firstId).getBoundingClientRect().top, stays: at === location.href };
        scrollTo(0, 0);
        document.body.style.paddingBottom = "";
      }
      log.push({ line: line && !line.hidden ? line.textContent : "", went: went, name: ${JSON.stringify(name)}, changes: seen, bars: bars, els: els, taller: document.documentElement.scrollHeight - tall, errors: errors.concat(SD.errors),
        first: !!(seen && seen.firstId && document.getElementById(seen.firstId)), toc: (document.getElementById("TOC") || {}).textContent,
        keys: Object.keys(localStorage).filter(function (k) { return k.indexOf("sd-changes:") === 0; }), stored: JSON.stringify(localStorage) });
      sessionStorage.setItem("log", JSON.stringify(log));
      ${next ? "location.replace(" + JSON.stringify("file://" + path.join(dir, next)) + ");"
    : PROBE('sessionStorage.getItem("log")')}
    }, 50); });</script>`;
    html = html.slice(0, at) + before + boot.replace("</script>", () => "</script>" + after);
    fs.writeFileSync(out, html);
  });
  const pages = await browse(browser, dir, "first.html");
  check("the browser went through " + steps.length + " pages", !!pages);
  if (process.env.SD_KEEP) console.log("  pages kept in " + dir); else cleanUp(dir);
  if (!pages) return;
  const log = {};
  pages.forEach((p) => { log[p.name] = p; });

  const none = (p) => !!p.changes && p.changes.count === 0 && !p.bars.length && !p.els.length;
  const want = ["One slow train and a large island.", "Day From Departs", "Saturday Illa Nau 18:10", 'for day in arrel/*; do echo "$day" done # all', "outer two inner", "Another note. ↩︎"];
  const texts = (p) => p.els.map((e) => e.text);
  check("first open and the same text: no marks", none(log.first) && none(log.same));
  check("changed: its passages, footnotes too, and the number for the line", same(texts(log.changed), want) && log.changed.changes.count === want.length && log.changed.first,
    JSON.stringify(texts(log.changed)) + JSON.stringify(log.changed.changes));
  check("before ten minutes the same, after them read", same(texts(log.again), want) && none(log.read));
  check("mostly new: no bars, a place to go to", log.mostly.changes.mostly && !log.mostly.bars.length && log.mostly.first);
  check("a copy is a first open", none(log.copy));
  check("the line on top says the number", / \u00B7 6 new passages$/.test(log.changed.line) && /mostly new text$/.test(log.mostly.line) &&
    [log.first, log.same, log.read, log.copy, log.off].every((p) => !/new/.test(p.line)), JSON.stringify([log.changed.line, log.mostly.line, log.same.line]));
  check("a click on it shows the first one, on the same page", !!log.changed.went && log.changed.went.stays && log.changed.went.top >= 0 && log.changed.went.top < 200, JSON.stringify(log.changed.went));
  check("off: no marks, and every memory is deleted", log.off.changes === null && !log.off.bars.length && log.off.keys.length === 0 && log.copy.keys.length === 2);
  check("on again: a first open", none(log.on));
  check("a new footnote marks itself and its passage, not the notes after it", log.notes.changes.count === 2, JSON.stringify(texts(log.notes)));
  check("a store that takes nothing: marks still show, no error", log.full.changes.count > 0 && log.full.errors.length === 0);
  check("a bar beside each passage, 3 wide, 18 out from the text column", ["changed", "again", "notes"].every((n) => log[n].bars.length === log[n].els.length &&
    log[n].bars.every((b, i) => { const e = log[n].els[i]; return Math.abs(b.w - 3) < 0.01 && Math.abs(b.x - (e.left - 18)) < 1 && b.top >= e.top && b.bottom <= e.bottom && b.bottom - b.top > 8; })),
  JSON.stringify(["changed", "again", "notes"].map((n) => log[n].bars.map((b, i) => [n, b.x, b.w, b.top, b.bottom, log[n].els[i]]))));
  check("the bar of an item ends before its inner list", (() => { const i = want.indexOf("outer two inner"), b = log.changed.bars[i], e = log.changed.els[i]; return b.bottom < (e.top + e.bottom) / 2 + 4; })());
  check("VoiceOver finds the word New before each one", log.changed.els.every((e) => e.word === '"New"'));
  check("the marks move nothing, and the outline has no New in it", Object.values(log).every((p) => p.taller === 0 && !/New/.test(p.toc)),
    JSON.stringify(Object.values(log).map((p) => p.taller)));
  check("the store holds no word of the text", !/island|market|Olmeda|trip/.test(log.again.stored));
  check("no error on any page", Object.values(log).every((p) => p.errors.length === 0), JSON.stringify(Object.values(log).map((p) => p.errors)));
}

panelTest().then(pageTest).catch((e) => { console.error("  FAIL: " + e.message); fail++; }).then(() => {
  if (fail) { console.error("\nchanges: " + fail + " FAILED"); process.exit(1); }
  console.log("\nchanges: PASS");
});
