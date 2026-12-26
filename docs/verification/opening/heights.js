// heights.js: the guessed height of the window against the real height of the page, for every
// document of the repo, in a headless browser at 820 points. Prints a Markdown table.
// Run from the repo root: SPACEDOWN_TEST_BROWSER=<browser> node docs/verification/opening/heights.js [theme] [textSize]
const fs = require("fs"), os = require("os"), path = require("path");
const { execFileSync } = require("child_process");
const { root, core, panelPage, launch } = require("./browser.js");
const theme = process.argv[2] || "ia", textSize = +(process.argv[3] || 18);
const clamp = (h) => Math.min(1040, Math.max(320, h));

(async () => {
  let raw = 0;
  const own = core.SD.plugin("opening");
  core.SD.register(Object.assign({}, own, { height: (h, c, p) => (raw = own.height(h, c, p)) }));
  const files = execFileSync("git", ["ls-files", "*.md"], { cwd: root }).toString().trim().split("\n");
  const file = path.join(os.tmpdir(), "sd-heights-" + process.pid + ".html");
  const b = await launch(), rows = [];
  try {
    const t = await b.tab({ height: 320, scripts: false });
    for (const f of files) {
      const doc = path.join(root, f);
      const page = panelPage(fs.readFileSync(doc, "utf8"), { theme, textSize }, path.dirname(doc));
      fs.writeFileSync(file, page.html);
      // A table in its own box is as high as the window allows, so measure in the window asked for.
      await t.call("Emulation.setDeviceMetricsOverride", { width: 820, height: page.render.height, deviceScaleFactor: 1, mobile: false });
      await t.go("file://" + file);
      const real = await t.eval("Math.ceil(document.body.getBoundingClientRect().height)");
      rows.push({ f, real, raw: Math.round(raw), page: raw / real - 1, window: page.render.height / clamp(real) - 1 });
    }
  } finally { b.close(); fs.rmSync(file, { force: true }); }
  const pct = (x) => (x > 0 ? "+" : "") + (100 * x).toFixed(1) + "%";
  // Past 5000 points the guess stops counting, so the page column has nothing to say there.
  const whole = rows.filter((r) => r.real < 4500).sort((a, b) => a.real - b.real);
  const mean = (list, k) => list.reduce((s, r) => s + Math.abs(r[k]), 0) / list.length;
  const over = (list, k) => list.filter((r) => Math.abs(r[k]) > 0.15);
  console.log("| Document | Real height | Guess | Error of the page | Error of the window |\n|---|---|---|---|---|");
  whole.forEach((r) => console.log(`| ${r.f} | ${r.real} | ${r.raw} | ${pct(r.page)} | ${pct(r.window)} |`));
  console.log(`\n${theme} ${textSize}: ${rows.length} documents. Window: ${over(rows, "window").length} over 15%, worst ${pct(rows.reduce((a, r) => Math.abs(r.window) > Math.abs(a) ? r.window : a, 0))}. ` +
    `Page, ${whole.length} documents under 4500 points: ${over(whole, "page").length} over 15%, mean ${pct(mean(whole, "page"))}.`);
  process.exit(over(rows, "window").length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
