// test-contract.js: the release-1 contract (docs/contract-r1.md) holds. The SD plug-in
// registry calls each hook, settings validate and default, and every copy of the
// contract that lives outside ql-render.js (Swift defaults, Swift load order, App Group
// id in entitlements and scripts/sd-settings) still matches it.
// Run: node test-contract.js  ->  exit 0 + "contract: PASS".
const fs = require("fs");
const path = require("path");
const { CORE_FILES, loadCore } = require("./load-core");

const safari = path.join(__dirname, "..");
const root = path.join(safari, "..", "..");
let fail = 0;
function check(name, cond) {
  if (cond) { console.log("  ok: " + name); } else { console.error("  FAIL: " + name); fail++; }
}

const PLUGINS = ["mdx", "diagrams", "boxdraw", "outline", "changes", "reading", "opening", "abbr", "bars", "xray", "present", "place"];
const ctx = loadCore();
const SD = ctx.SD;
check("SD exposes the contract API",
  SD && SD.contract === 1 && ["config", "register", "plugins", "plugin", "render", "boot", "reset"]
    .every((k) => typeof SD[k] === "function"));
check("mdToHtml still exposed", typeof ctx.mdToHtml === "function");

// Settings.
const d = SD.config();
check("config() is the defaults", JSON.stringify(Object.assign({}, d, { surface: undefined })) ===
  JSON.stringify(Object.assign({}, SD.DEFAULTS, { surface: undefined })) && d.surface === "quicklook");
const c = SD.config({ theme: "paper", appearance: "neon", textSize: 99, xrayEnabled: 1,
  xrayDashes: "yes", xraySentenceWords: 7.6, xrayFillerWords: ["  very ", 3, ""], bogus: 1, surface: "cli" });
check("valid enum kept, invalid enum dropped", c.theme === "paper" && c.appearance === "system");
check("ints clamped to range", c.textSize === 32 && c.xraySentenceWords === 8);
check("bool from 1, wrong type dropped", c.xrayEnabled === true && c.xrayDashes === true);
check("string list cleaned", JSON.stringify(c.xrayFillerWords) === '["very"]');
check("unknown key dropped, surface kept", !("bogus" in c) && c.surface === "cli");
check("defaults not mutated by a config", SD.DEFAULTS.xrayFillerWords.length > 1);

// Registry: a probe plugin sees every render-time hook.
const seen = [];
SD.register({
  id: "probe", order: 50,
  transform: (html, cfg) => { seen.push("transform:" + cfg.textSize); return html + "<!--probe-->"; },
  css: () => ".probe{}",
  controls: () => '<input type="checkbox" id="probe" hidden>',
  toolbar: () => '<label for="probe">P</label>'
});
SD.register({ id: "boom", order: 60, transform: () => { throw new Error("bang"); }, css: () => { throw new Error("css"); } });
const page = SD.render("# Hi\n\nText.", { textSize: 20 });
check("transform gets the validated config", seen.includes("transform:20"));
check("transform output lands in the body", page.body.includes("<!--probe-->") && /<h1/.test(page.body));
check("a throwing hook is skipped and logged", SD.errors.some((e) => e.startsWith("boom.transform")) &&
  SD.errors.some((e) => e.startsWith("boom.css")));
check("css collected with the toolbar CSS", page.css.includes(".probe{}") && page.css.includes(".sd-ql-toolbar"));
check("controls come before the toolbar", page.chrome.indexOf('id="probe"') >= 0 &&
  page.chrome.indexOf('id="probe"') < page.chrome.indexOf("sd-ql-toolbar"));
check("toolbar items inside the shared bar", /<div class="sd-ql-toolbar"[^>]*><label for="probe">/.test(page.chrome));
check("html attrs carry the settings", page.attrs.includes('data-sd-theme="ia"') && page.attrs.includes("--ql-size:20px"));
SD.register({ id: "probe", order: 50 });
check("re-register by id replaces", SD.plugins().filter((id) => id === "probe").length === 1 &&
  !SD.render("x").body.includes("<!--probe-->"));
check("no toolbar items -> no chrome, no toolbar CSS", (() => {
  const bare = loadCore();
  PLUGINS.forEach((id) => bare.SD.register({ id }));
  const p = bare.SD.render("x");
  return p.chrome === "" && !p.css.includes("sd-ql-toolbar");
})());
check("order: lower runs first", SD.plugins().indexOf("probe") < SD.plugins().indexOf("boom"));

// Page time, with a minimal fake document.
function fakeDoc() {
  const listeners = {}, winListeners = {};
  return {
    listeners, winListeners,
    addEventListener: (t, f) => { listeners[t] = f; },
    defaultView: { addEventListener: (t, f) => { winListeners[t] = f; } }
  };
}
const calls = [];
SD.register({
  id: "pager", order: 70,
  init: (doc, cfg) => calls.push("init:" + cfg.surface),
  key: (ev) => { calls.push("key:" + ev.key); return ev.key === "p"; },
  print: () => calls.push("print"),
  reset: () => calls.push("reset")
});
const doc = fakeDoc();
SD.boot(doc, { surface: "cli" });
let prevented = 0;
const ev = (key, extra) => Object.assign({ key, target: { tagName: "BODY" }, preventDefault: () => prevented++ }, extra);
doc.listeners.keydown(ev("p"));
doc.listeners.keydown(ev("q"));
doc.listeners.keydown(ev("p", { metaKey: true }));
doc.listeners.keydown(ev("p", { target: { tagName: "INPUT" } }));
doc.winListeners.beforeprint();
SD.reset(doc);
check("boot calls init with the config", calls.includes("init:cli"));
check("key routed; true -> preventDefault once", calls.filter((x) => x === "key:p").length === 1 &&
  calls.includes("key:q") && prevented === 1);
check("modified keys and typing are not routed", calls.filter((x) => x.startsWith("key:")).length === 2);
check("beforeprint -> print, SD.reset -> reset", calls.includes("print") && calls.includes("reset"));

// Reading settings: nine keys, all on at first, each one can be turned off.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const R = loadCore().SD;
check("nine Reading keys, all on at first", R.READING_KEYS.length === 9 && R.READING_KEYS.every((k) => R.DEFAULTS[k] === true));
check("each Reading key can be turned off", R.READING_KEYS.every((k) => R.config({ [k]: false })[k] === false));

// The page object, the facts and the new hooks, in a core without the features that use them.
PLUGINS.forEach((id) => R.register({ id }));
let got = {};
R.register({
  id: "facts", order: 5,
  transform: (html, cfg, page) => { page.facts2 = "seen"; got.pictures = page.pictures(html); return html; },
  css: (cfg, page) => { got.css = page.facts2; return ""; },
  controls: (cfg, page) => { got.controls = page.facts2; return ""; },
  toolbar: (cfg, page) => { got.toolbar = page.facts2; return ""; },
  top: (cfg, page) => { got.facts = page.facts; return "<p>line</p>"; },
  height: (html, cfg, page) => page.facts.memory && page.facts.memory.h,
  memory: (cfg, page) => page.facts.memory && { h: 1 }
});
let asked = 0;
const facts = {
  now: 2000, modified: 1000, documentId: "abc", name: "/folder/a b.md", memory: '{"h":5000}',
  pictures: (srcs) => { asked++; return { "a.png": { state: "missing" }, "b.png": { state: "too-large", bytes: 9 }, "c.png": { state: "nonsense" } }; }
};
const r = R.render("---\nk: v\n---\n\n# T\n\n![](a.png) ![](b.png) ![](c.png)", { surface: "cli", textSize: 20 }, facts);
check("the facts reach the hooks as one object", same(got.facts, { surface: "cli", textSize: 20, now: 2000, modified: 1000,
  documentId: "abc", name: "a b.md", mdx: false, lines: null, bodyOnly: false, offline: false, documentOnly: false, memory: { h: 5000 } }));
check("a transform can pass values to css, controls and toolbar", got.css === "seen" && got.controls === "seen" && got.toolbar === "seen");
check("picture states: asked once, unknown states dropped", asked === 1 &&
  same(got.pictures, { "a.png": { state: "missing", bytes: 0 }, "b.png": { state: "too-large", bytes: 9 } }));
check("top is its own part, outside the body and its frontmatter", r.top === '<div class="sd-top sd-aside"><p>line</p></div>' && !r.body.includes("<p>line</p>"));
check("a wished height is kept within 320 to 1040", r.height === 1040 &&
  R.render("x", {}, { memory: { h: 10 } }).height === 320 && R.render("x", {}, { memory: { h: 640.4 } }).height === 640);
check("the memory goes back as JSON", r.memory === '{"h":1}');
let askedFor = null;
R.render('<img src="a&amp;b.png"> <img src="&quot;q&#39;.png"> ![](c&d.png)', {}, {
  pictures: (srcs) => { askedFor = srcs; return { "a&b.png": { state: "ok" }, "c&d.png": { state: "missing" } }; } });
check("the host gets the decoded address of a picture, the key stays as written",
  askedFor[0] === "a&b.png" && askedFor[1] === "\"q'.png" && got.pictures["a&amp;b.png"].state === "ok" &&
  Object.values(got.pictures).filter((p) => p.state === "missing").length === 1);
// Behind the cleaner an address is escaped in one way, whatever the document wrote.
R.render('<img src="a&#38;b.png"> <img src="a&#x26;b.png"> <img src="&#233;.png">\n', {}, { pictures: (srcs) => { askedFor = srcs; return {}; } });
check("number entities in the address of a picture are decoded", same(askedFor, ["a&b.png", "a&b.png", "\u00e9.png"]), askedFor);
R.render('<img alt="src=" title="b" src="http://h.example/a.png"> <img title=" src=" src="a.png">\n', {}, { pictures: (srcs) => { askedFor = srcs; return {}; } });
check("text that looks like an address does not hide the real one", same(askedFor, ["http://h.example/a.png", "a.png"]), askedFor);
const none = R.render("x", {}, { memory: "{broken", modified: "yesterday", pictures: 5 });
check("wrong or broken facts read as not known", got.facts.memory === null && got.facts.modified === null &&
  got.facts.documentId === "" && typeof got.facts.now === "number" && none.height === 0 && none.memory === "" && same(got.pictures, {}));
R.render("x", {}, { now: 5, modified: 9 });
check("a last change after now reads as now, one before 1970 stays", got.facts.modified === 5 &&
  (R.render("x", {}, { now: 5, modified: -9 }), got.facts.modified === -9));
R.render("x", {});
const inPreview = got.facts.offline;
R.render("x", { surface: "cli" }, { offline: true });
check("offline: always in the preview, in the page when the host says so", inPreview === true && got.facts.offline === true);
let started = null;
R.register({ id: "starter", init: (doc, cfg, known) => { started = known; } });
R.boot(fakeDoc(), { surface: "cli" }, { modified: 7, documentId: "abc" });
check("boot hands the facts to init", started && started.modified === 7 && started.documentId === "abc" && started.surface === "cli");

// Heading ids: only on request, stable, one each, never one the document already uses.
const plainBody = R.render("# One\n\n## Two", {}).body;
const hs = (html) => R.headings(html);
const h = hs('<h1>One &amp; <em>two</em></h1><p id="sd-h-same">x</p><h2>Same</h2><h2 align="center">Same</h2><h3 id="mine">M</h3><h4>?</h4>');
check("ids come from the words, and step aside for each other and for the document",
  same(h.headings, [{ level: 1, id: "sd-h-one-two", text: "One & two" }, { level: 2, id: "sd-h-same-2", text: "Same" },
    { level: 2, id: "sd-h-same-3", text: "Same" }, { level: 3, id: "mine", text: "M" }, { level: 4, id: "sd-h-section", text: "?" }]));
check("the ids are written on the headings, the rest stays as it is", h.html === '<h1 id="sd-h-one-two">One &amp; <em>two</em></h1>' +
  '<p id="sd-h-same">x</p><h2 id="sd-h-same-2">Same</h2><h2 id="sd-h-same-3" align="center">Same</h2><h3 id="mine">M</h3><h4 id="sd-h-section">?</h4>');
check("the same document gives the same ids", same(hs(plainBody), hs(plainBody)));
check("a heading cannot take the id of a control", hs("<h1>sd-xray</h1>").headings[0].id === "sd-h-sd-xray");
check("other scripts keep their letters", hs("<h1>Đọc tiếp</h1>").headings[0].id === "sd-h-đọc-tiếp");
check("a comment holds no heading, an unclosed heading is skipped", hs("<!-- <h1>a</h1> --><h2>b<h3>c</h3>").headings.length === 1);
const stray = ["<h2 title=it's>Two</h2>", '<h2 a"b>Two</h2>', "<h2 title= \"a>b\" '>Two</h2>"];
check("a stray quote in the tag of a heading hides no heading after it", stray.every((two) => {
  const words = ["One", "Two", "Three"], md = "# One\n\n" + two + "\n\n## Three\n";
  return same(hs("<h1>One</h1>" + two + "<h2>Three</h2>").headings.map((x) => x.text), words) &&
    same(hs(R.render(md, {}).body).headings.map((x) => x.text), words);
}));
check("a formula in a heading is read once", hs(R.render("# Mass $m$", {}).body).headings[0].text === "Mass m");
check("a tag in a quoted value, an open formula and a stray < do not hide the words",
  hs('<h1 title="a>b">x <math y</h1>').headings[0].text === "x <math y" &&
  hs("<h2>a <math> b</h2><h2>c</h2>").headings.map((x) => x.text).join() === "a b,c" && hs("<h1>1 < 2</h1>").headings[0].text === "1 < 2");
// About 600 KB each. Quadratic work takes minutes here, one pass a few milliseconds.
for (const [name, html] of [["open headings", "<h1>".repeat(150000)], ["open heading tags", "<h1 ".repeat(150000) + '"'],
  ["open comments", "<!--".repeat(150000)], ["short headings", "<h1>a</h1>".repeat(60000)], ["same id", '<h1 id="a">a</h1>'.repeat(30000)],
  ["open formulas", "<h1>" + "<math ".repeat(100000) + "</h1>"], ["formulas without an end", "<h1>" + "<math>".repeat(100000) + "</h1>"],
  ["one closed formula, then open ones", "<h1><math></math>" + "<math> ".repeat(90000) + "</h1>"], ["quotes", "<h1 '\"".repeat(100000)]]) {
  const t0 = Date.now();
  hs(html);
  check("headings take one pass: " + name, Date.now() - t0 < 2000);
}
check("fingerprints are short, stable and tell texts apart", R.fingerprint("a") === R.fingerprint("a") &&
  R.fingerprint("a") !== R.fingerprint("b") && /^[0-9a-z]{1,11}$/.test(R.fingerprint("some text")));

// Mirrors of the contract outside ql-render.js.
const swiftSettings = fs.readFileSync(path.join(safari, "shared", "SpacedownSettings.swift"), "utf8");
const block = /static let defaults: \[String: Any\] = \[([\s\S]*?)\n    \]/.exec(swiftSettings);
const swiftDefaults = {};
if (block) {
  for (const m of block[1].matchAll(/^\s*"(\w+)": (.+?),?$/gm)) swiftDefaults[m[1]] = JSON.parse(m[2]);
}
check("Swift defaults == SD.DEFAULTS", JSON.stringify(swiftDefaults, Object.keys(SD.DEFAULTS).sort()) ===
  JSON.stringify(SD.DEFAULTS, Object.keys(SD.DEFAULTS).sort()) &&
  Object.keys(swiftDefaults).length === Object.keys(SD.DEFAULTS).length);

const swiftReading = /static let readingKeys = (\[[^\]]*\])/.exec(swiftSettings);
check("Swift readingKeys == SD.READING_KEYS", !!swiftReading && same(JSON.parse(swiftReading[1]), SD.READING_KEYS));
const provider = fs.readFileSync(path.join(__dirname, "Sources", "MarkdownPreviewProvider.swift"), "utf8");
check("the extension posts the notification named in SpacedownSettings, which starts with the App Group id",
  swiftSettings.includes('static let previewDrawnNotification = suiteName + ".previewDrawn"') &&
  /providePreview[\s\S]*tellPreviewDrawn\(\)[\s\S]*SpacedownSettings\.previewDrawnNotification/.test(provider));
check("the Swift page places top between the chrome and the body",
  provider.includes("<body>\\(page.chrome)\\(page.top)\\(body)</body>"));
check("Swift loads scripts from load-order.txt only",
  provider.includes('forResource: "load-order", withExtension: "txt"') &&
  (provider.match(/loadScript\(ctx, bundle, "/g) || []).length === 0);
check("load-order.txt: vendor, ql-render, then plug-ins; every file exists",
  CORE_FILES.indexOf("highlight.min.js") < CORE_FILES.indexOf("ql-render.js") &&
  CORE_FILES.indexOf("ql-render.js") === CORE_FILES.length - 1 - PLUGINS.length &&
  CORE_FILES.every((f) => fs.existsSync(path.join(__dirname, "Resources", f))));
check("plug-ins load in registry order", JSON.stringify(SD.plugins().filter((id) => PLUGINS.includes(id))) ===
  JSON.stringify(PLUGINS) && JSON.stringify(CORE_FILES.slice(-PLUGINS.length)) === JSON.stringify(PLUGINS.map((id) => id + ".js")));

// macOS sends a file to our preview only when the extension lists its exact type: a type that
// just conforms to Markdown goes to the preview of macOS (seen on 27.3.1).
const listed = (file, key) => (fs.readFileSync(file, "utf8").split("<key>" + key + "</key>")[1] || "").split("</array>")[0];
const ours = [...fs.readFileSync(path.join(safari, "SpacedownDrop", "SpacedownDrop", "Info.plist"), "utf8")
  .matchAll(/<key>UTTypeIdentifier<\/key>\s*<string>([^<]+)</g)].map((m) => m[1]);
check("the extension lists every file type the app declares: " + ours.join(", "), ours.length === 2 &&
  ours.every((t) => listed(path.join(__dirname, "Info.plist"), "QLSupportedContentTypes").includes("<string>" + t + "</string>")));

// The release group, and its Debug twin (.dev) that build-safari.sh CONFIG=Debug signs with.
const groups = [...swiftSettings.matchAll(/static let suiteName = "([^"]+)"/g)].map((m) => m[1]);
const group = groups.find((g) => !g.endsWith(".dev"));
const buildSafari = fs.readFileSync(path.join(root, "integrations", "build-safari.sh"), "utf8");
check("the Debug App Group is the release group plus .dev, in Swift and in build-safari.sh",
  groups.length === 2 && groups.includes(group + ".dev") &&
  buildSafari.includes('GROUP_ID="' + group + '"') && buildSafari.includes('GROUP_ID="${GROUP_ID}.dev"'));
const groupFiles = [
  path.join(safari, "entitlements", "app.entitlements"),
  path.join(safari, "entitlements", "app.release.entitlements"),
  path.join(__dirname, "SpacedownQL.entitlements"),
  path.join(root, "scripts", "sd-settings")
];
// In the browser page an element with the id "marked" (a heading "Marked") is a global too.
check("a heading named after a library does not stop the scripts of the page", (() => {
  const page = { marked: {}, katex: {}, hljs: {} };
  try { new Function("globalThis", fs.readFileSync(path.join(__dirname, "Resources", "ql-render.js"), "utf8"))(page); } catch (e) { return false; }
  return typeof page.SD.boot === "function";
})());
check("one App Group id in app, extension and sd-settings", !!group && groupFiles.every((f) => {
  const t = fs.readFileSync(f, "utf8");
  return t.includes(group) && (!f.endsWith(".entitlements") || t.includes("com.apple.security.application-groups"));
}));

if (fail) { console.error("\ncontract: " + fail + " FAILED"); process.exit(1); }
console.log("\ncontract: PASS");
