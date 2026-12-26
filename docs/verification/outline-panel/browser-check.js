// browser-check.js: the outline in a headless browser, at the width of the panel (820 points)
// and with scripts off, as in the panel. Also the CLI page, and the pictures of this folder.
// Run from the repo root: SPACEDOWN_TEST_BROWSER=<browser> node docs/verification/outline-panel/browser-check.js
const fs = require("fs"), os = require("os"), path = require("path");
const { execFileSync } = require("child_process");
const { root, panelPage, launch } = require("./browser.js");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sd-outline-"));
let fail = 0;
const check = (name, cond) => { console.log((cond ? "  ok: " : "  FAIL: ") + name); if (!cond) fail++; };
const put = (name, html) => { const f = path.join(tmp, name + ".html"); fs.writeFileSync(f, html); return "file://" + f; };

const TRIP = fs.readFileSync(path.join(__dirname, "trip.md"), "utf8");
const LONG = "# Four weeks on the coast\n\n" + Array.from({ length: 40 }, (_, i) =>
  "## Day " + (i + 1) + "\n\nWe walk, we swim, we eat.\n\n### The way to the harbour and back on the evening train\n\nText.\n").join("\n");
const listShown = 'getComputedStyle(document.querySelector(".sd-ol")).display !== "none"';

(async () => {
  const b = await launch();
  try {
    const t = await b.tab({ scripts: false });
    await t.go(put("trip", panelPage(TRIP).html));
    const text = 'JSON.stringify([...document.querySelectorAll(".sd-slide > *")].slice(0, 12).map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width]; }))';
    const before = await t.eval(text);
    check("closed at first", !(await t.eval(listShown)));
    await t.clickOn(".sd-ol-btn");
    check("a click on the button opens the list", await t.eval(listShown));
    check("the page does not move", before === await t.eval(text));
    check("the list is at the top right, over the page", await t.eval('(() => { const r = document.querySelector(".sd-ol").getBoundingClientRect(), b = document.querySelector(".sd-ql-toolbar").getBoundingClientRect(); return innerWidth - r.right === 12 && r.top >= b.bottom && r.top - b.bottom < 8 && document.elementFromPoint(r.x + 40, r.y + 20).closest(".sd-ol") !== null; })()'));
    const first = await t.eval('document.querySelector(".sd-ol a").textContent');
    await t.clickOn(".sd-ol a:nth-child(5)");
    const at = await t.eval('(() => { const a = document.querySelector(".sd-ol a:nth-child(5)"), h = [...document.querySelectorAll("h1,h2,h3")].find((e) => e.textContent === a.textContent); return [scrollY, h.getBoundingClientRect().top, document.querySelector(".sd-ql-toolbar").getBoundingClientRect().bottom]; })()');
    check("a click on \"" + first + "\"'s fifth line goes to that heading, clear of the toolbar (" + at.map(Math.round) + ")", at[0] > 0 && at[1] >= at[2] && at[1] < 60);
    check("the list stays open after it", await t.eval(listShown));
    await t.click(60, 500);
    check("a click on the page closes the list", !(await t.eval(listShown)));
    check("and the page stays where it was", (await t.eval("scrollY")) === at[0]);
    await t.clickOn(".sd-ol-btn"); await t.clickOn(".sd-ol-btn");
    check("a second click on the button closes it", !(await t.eval(listShown)));
    await t.clickOn(".sd-ol-btn");
    await t.wheel(60, 400, 200);
    check("the page still scrolls beside the open list", (await t.eval("scrollY")) > at[0]);
    await t.call("Emulation.setEmulatedMedia", { media: "print" });
    check("print shows neither button nor list", !(await t.eval(listShown)) && await t.eval('document.querySelector(".sd-ol-btn").getClientRects().length === 0'));

    const l = await b.tab({ scripts: false });
    await l.go(put("long", panelPage(LONG).html));
    await l.clickOn(".sd-ol-btn");
    const box = await l.eval('(() => { const e = document.querySelector(".sd-ol"), r = e.getBoundingClientRect(); return [r.bottom, innerHeight, e.scrollHeight, e.clientHeight, e.scrollWidth <= e.clientWidth]; })()');
    check("a list longer than the window ends inside it (" + box + ")", box[0] === box[1] - 12 && box[2] > box[3] && box[4]);
    await l.wheel(700, 300, 400);
    check("and scrolls in its own box", await l.eval('document.querySelector(".sd-ol").scrollTop > 0 && scrollY === 0'));
    await l.shot(path.join(__dirname, "long.png"));

    // Every link of every document of the repo reaches its heading.
    const files = execFileSync("git", ["ls-files", "*.md"], { cwd: root }).toString().trim().split("\n");
    const lost = []; let links = 0;
    for (const f of files) {
      await l.go(put("doc", panelPage(fs.readFileSync(path.join(root, f), "utf8")).html));
      const r = await l.eval('(() => { const a = [...document.querySelectorAll(".sd-ol a")]; return [a.length, a.filter((x) => { const h = document.getElementById(decodeURIComponent(x.hash.slice(1))); return !h || !/^H[1-3]$/.test(h.tagName); }).map((x) => x.hash)]; })()');
      links += r[0]; if (r[1].length) lost.push(f + ": " + r[1]);
    }
    check(links + " links in " + files.length + " documents of the repo reach a heading" + (lost.length ? " " + lost : ""), links > 0 && !lost.length);

    for (const theme of ["ia", "tm", "paper", "read", "mono"]) for (const dark of theme === "ia" ? [false, true] : [theme === "paper" || theme === "mono"]) {
      const s = await b.tab({ scripts: false, dark });
      await s.go(put("shot", panelPage(TRIP, { theme }).html));
      if (theme === "ia") await s.shot(path.join(__dirname, "closed-" + (dark ? "dark" : "light") + ".png"));
      await s.clickOn(".sd-ol-btn");
      await s.shot(path.join(theme === "ia" ? __dirname : tmp, "open-" + theme + "-" + (dark ? "dark" : "light") + ".png"));
      await s.close();
    }
    // Forced against the Mac: light on a dark Mac.
    const m = await b.tab({ scripts: false, dark: true });
    await m.go(put("forced", panelPage(TRIP, { appearance: "light" }).html));
    await m.clickOn(".sd-ol-btn");
    check("light by choice on a dark Mac is light", await m.eval('getComputedStyle(document.querySelector(".sd-ol")).backgroundColor === "rgb(255, 255, 255)"'));

    const page = path.join(tmp, "cli.html");
    execFileSync(path.join(root, "bin/spacedown"), [path.join(__dirname, "trip.md"), "--out", page, "--no-open"], { stdio: "ignore", env: Object.assign({}, process.env, { SPACEDOWN_PREFS: path.join(tmp, "none.plist") }) });
    const c = await b.tab({ width: 1200, height: 700 });
    await c.go("file://" + page);
    check("the CLI page has its own outline and only that", await c.eval('document.querySelectorAll("nav#TOC").length === 1 && !document.querySelector(".sd-ol, .sd-ol-btn, #sd-outline")'));
  } finally { b.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  console.log(fail ? "browser: " + fail + " FAILED" : "browser: PASS");
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
