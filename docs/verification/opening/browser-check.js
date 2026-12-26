// browser-check.js: going on where the reader stopped, on real pages of the CLI in a headless
// browser. Also the pictures of this folder.
// Run from the repo root: SPACEDOWN_TEST_BROWSER=<browser> node docs/verification/opening/browser-check.js
const fs = require("fs"), os = require("os"), path = require("path");
const { execFileSync } = require("child_process");
const { root, panelPage, launch } = require("./browser.js");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sd-opening-"));
const out = process.env.SHOTS || tmp; // SHOTS=<folder> keeps the pictures of the windows
let fail = 0;
const check = (name, cond) => { console.log((cond ? "  ok: " : "  FAIL: ") + name); if (!cond) fail++; };

// The page of a document, made by the CLI. `off` writes resumeReading = false to a settings file.
function page(src, out, off) {
  const prefs = path.join(tmp, off ? "off.plist" : "none.plist");
  if (off) { fs.writeFileSync(prefs, '{"resumeReading":false}'); execFileSync("plutil", ["-convert", "binary1", prefs]); }
  execFileSync(path.join(root, "bin/spacedown"), [src, "--out", path.join(tmp, out), "--no-open"],
    { stdio: "ignore", env: Object.assign({}, process.env, { SPACEDOWN_PREFS: prefs }) });
  return "file://" + path.join(tmp, out);
}
const story = (name, n, first) => "# " + name + "\n\n" + (first || "") + Array.from({ length: n }, (_, i) =>
  (i % 8 ? "" : "## Part " + (i / 8 + 1) + "\n\n") + "Passage " + i + " of " + name + ". " + "The ferry left at nine and came back at noon. ".repeat(1 + i % 5)).join("\n\n") + "\n\n| Year | People |\n|---|---|\n| one | 12345 |\n| two | 67890 |\n";
const put = (dir, name, text) => { fs.mkdirSync(path.join(tmp, dir), { recursive: true }); const f = path.join(tmp, dir, name); fs.writeFileSync(f, text); return f; };
// The passage at the top of the window.
const TOP = '(() => { const e = [...document.querySelectorAll("p,h1,h2,li,tr")].filter((e) => !e.closest("nav") && e.getBoundingClientRect().top <= 1).pop(); return e ? e.textContent.slice(0, 14) + " " + Math.round(e.getBoundingClientRect().top) : "top"; })()';
const KEYS = 'Object.keys(localStorage).filter((k) => k.startsWith("sd-place-")).length';

(async () => {
  const a = put("a", "notes.md", story("Coast", 60)), other = put("b", "notes.md", story("Hills", 60));
  const pageA = page(a, "same.html"), b = await launch();
  try {
    const first = await b.tab({ width: 1200, height: 700 });
    const open = async (url, o) => { const t = await b.tab(Object.assign({ width: 1200, height: 700, context: first.context }, o)); await t.go(url); await t.wait(150); return t; };
    const readTo = async (t, y) => { await t.eval(`scrollTo(0, ${y})`); await t.wait(400); return t.eval(TOP); };
    await first.go(pageA);
    check("the first open is at the top", (await first.eval("scrollY")) === 0);
    const stopped = await readTo(first, 2345);
    await first.close();
    let t = await open(pageA);
    check("the page opens where the reader stopped (" + stopped + ")", stopped === await t.eval(TOP));
    await t.call("Page.reload"); await t.wait(800);
    check("a reload stays there", stopped === await t.eval(TOP));
    check("the browser gets its own way of going back", (await t.eval("history.scrollRestoration")) === "auto");
    await t.close();
    t = await open(pageA, { width: 900, height: 600 });
    check("in a narrower window it is the same passage", (await t.eval(TOP)).slice(0, 10) === stopped.slice(0, 10));
    await t.close();

    t = await open(pageA + "#part-2");
    check("a link to a heading wins", await t.eval('Math.abs(document.getElementById("part-2").getBoundingClientRect().top) < 80'));
    await readTo(t, 2345);
    await t.close();

    // The same output file, made from another document with the same name.
    t = await open(page(other, "same.html"));
    check("another document at the same page address opens at the top", (await t.eval("scrollY")) === 0);
    const hills = await readTo(t, 3100);
    await t.close();
    t = await open(page(a, "elsewhere.html"));
    check("the same document at another page address keeps its place", stopped === await t.eval(TOP));
    await t.close();
    t = await open(page(other, "same.html"));
    check("and each document has its own (" + hills + ")", hills === await t.eval(TOP) && (await t.eval(KEYS)) === 2);
    await t.close();

    const plain = fs.readFileSync(path.join(tmp, "elsewhere.html"), "utf8"), marked = path.join(tmp, "marked.html");
    fs.writeFileSync(marked, plain.replace(/(<p[^>]*>)(Passage 20 )/, '$1<span class="sd-aside">New </span>$2'));
    t = await open("file://" + marked);
    check("a word Spacedown adds does not hide the passage", (await t.eval(TOP)).startsWith("New Passage 20"));
    await t.eval("scrollTo(0, 2345)"); await t.wait(400); await t.close();

    put("a", "notes.md", story("Coast", 60, "A new beginning. ".repeat(60) + "\n\nAnd one more.\n\n"));
    t = await open(page(a, "same.html"));
    // The place is kept as a part of the passage, so it can be one point off.
    const now = await t.eval(TOP), at = (s) => +s.split(" ").pop();
    check("new text above it: still the same passage", stopped.slice(0, 14) === now.slice(0, 14) && Math.abs(at(stopped) - at(now)) <= 1);
    await readTo(t, 500);
    await t.close();
    t = await open(page(a, "same.html"));
    check("less than one window: opens at the top", (await t.eval("scrollY")) === 0);
    await readTo(t, 2600);
    await t.close();

    const secret = await b.tab({ width: 1200, height: 700 });
    await secret.go(pageA);
    check("a private window knows no place", (await secret.eval("scrollY")) === 0 && (await secret.eval(KEYS)) === 0);
    await secret.call("Page.addScriptToEvaluateOnNewDocument", { source: 'Object.defineProperty(window, "localStorage", { get() { throw new DOMException("blocked", "SecurityError"); } });' });
    await secret.go(pageA); await readTo(secret, 2000);
    check("a blocked store changes nothing", (await secret.eval("scrollY")) === 2000 && (await secret.eval("SD.errors.length")) === 0);

    t = await open(page(a, "same.html", true));
    check("turned off: opens at the top, and all places are deleted", (await t.eval("scrollY")) === 0 && (await t.eval(KEYS)) === 0);
    await readTo(t, 2600);
    check("and nothing new is kept", (await t.eval(KEYS)) === 0);
    await t.close();

    // The window that fits, at the height the core asks for.
    const samples = { note: "Call the harbour office before noon.", letter: fs.readFileSync(path.join(__dirname, "letter.md"), "utf8"), math: fs.readFileSync(path.join(root, "tests/fixture/reading-math.md"), "utf8") };
    const looks = [["note", "ia"], ["letter", "ia"], ["letter", "ia", true], ["letter", "tm"], ["letter", "paper", true], ["letter", "read"], ["letter", "mono", true], ["math", "ia"]];
    for (const [name, theme, dark] of looks) {
      const p = panelPage(samples[name], { theme }), f = path.join(tmp, "panel.html");
      fs.writeFileSync(f, p.html);
      const s = await b.tab({ height: p.render.height, scripts: false, dark });
      await s.go("file://" + f);
      const room = await s.eval("innerHeight - document.body.getBoundingClientRect().height");
      check(name + ", " + theme + ": window " + p.render.height + ", space left " + Math.round(room), name === "note" || Math.abs(room) < 0.15 * p.render.height);
      await s.shot(path.join(out, [name, theme, dark ? "dark" : "light"].join("-") + ".png"));
      await s.close();
    }
  } finally { b.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log(fail ? "browser: " + fail + " FAILED" : "browser: PASS");
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
