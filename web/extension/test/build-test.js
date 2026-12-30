#!/usr/bin/env node
// build-test.js: the built extension, as far as node can see it. browser-test.js looks at the rest.
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm");
const { build } = require("../build.js");

const out = build(fs.mkdtempSync(path.join(os.tmpdir(), "sd-ext-test-")));
const read = (file, base = out) => fs.readFileSync(path.join(base, file), "utf8");
let passed = 0;
function test(name, act) { try { act(); passed++; console.log("ok   " + name); } catch (e) { process.exitCode = 1; console.log("FAIL " + name + "\n     " + e.message); } }

// background.js with the engine, as the browser would start it.
function background() {
  const events = {}, on = (name) => ({ addListener: (f) => { events[name] = f; } });
  const box = { console, URL, TextDecoder, btoa, addEventListener: (name, f) => { events[name] = f; }, chrome: { runtime: { onMessage: on("message") }, action: { onClicked: on("press") } } };
  box.self = vm.createContext(box);
  box.importScripts = (file) => vm.runInContext(read(file), box, { filename: file });
  box.importScripts("background.js");
  return (text, more) => {
    let page;
    events.message({ render: { id: 1, text, base: "", known: [], pictures: [], settings: { theme: "ia", topLine: false }, ...more } }, {}, (answer) => { page = answer; });
    return page;
  };
}
const render = background();

test("it asks for three permissions and no site", () => {
  const m = JSON.parse(read("manifest.json"));
  assert.strictEqual(m.minimum_chrome_version, "127");
  assert.strictEqual(m.background.service_worker, "background.js");
  assert.deepStrictEqual(m.permissions, ["activeTab", "scripting", "storage"]);
  for (const k of ["host_permissions", "optional_permissions", "optional_host_permissions", "content_scripts", "web_accessible_resources", "externally_connectable", "update_url"]) assert(!(k in m), k);
  assert.match(m.content_security_policy.extension_pages, /default-src 'none'; script-src 'self'/);
  assert(!/unsafe|https?:/.test(m.content_security_policy.extension_pages));
});

test("our own files ask no server", () => {
  for (const file of ["background.js", "wall.js", "article.js", "page.js", "document.js", "worker.js", "say.js"]) {
    const asks = read(file).match(/\bfetch\s*\([^)]*|XMLHttpRequest|WebSocket|EventSource|sendBeacon|\beval\s*\(|new Function|innerHTML|insertAdjacentHTML|document\.write/g) || [];
    assert.deepStrictEqual(asks.filter((a) => !/^fetch\(chrome\.runtime\.getURL\(file/.test(a)), [], file);
  }
});

test("its scripts are asked for by their plain names", () => {
  for (const file of ["background.js", "worker.js", "document.js"]) assert(!/\?v=/.test(read(file)), file);
});

test("the styles fit a shadow tree", () => {
  const box = {}; box.self = vm.createContext(box); vm.runInContext(read("style.js"), box);
  const s = box.SPACEDOWN_STYLE, all = s.page + s.around;
  assert(!/:root|\drem\b|@font-face|@page/.test(all), (/.{30}(:root|\drem\b|@font-face|@page).{30}/.exec(all) || [])[0]);
  assert.strictEqual(all.split("{").length, all.split("}").length);
  assert(!/@media\s*\(\s*max-width:\s*890px\s*\)[^{]*\{[^}]*position:\s*absolute/i.test(s.around));
  assert(!/sd-w-dots/.test(s.shell) && /class="sd-w-strip"/.test(s.shell) && /class="sd-w-toc"/.test(s.shell));
  for (const k of ["ia", "magazine", "eink-paper", "eink"]) assert(s.shell.includes(`data-to="${k}"`), k);
  for (const k of ["smaller", "larger", "appearance", "toc", "save", "back"]) assert(s.shell.includes(`data-do="${k}"`), k);
  assert(/dialog:has\(\[data-sd-theme="eink-paper"\]\)/.test(s.around) && !/Georgia/.test(s.around) && !/\b(anchor-name|position-area|position-try)\b/.test(s.around));
  assert.strictEqual(box.SpacedownScope("a{margin:-1.5rem .5rem 0}:root b{top:2rem}@page{margin:1cm}"), "a{margin:calc(-1.5 * var(--sd-rem)) calc(.5 * var(--sd-rem)) 0}.sd-root b{top:calc(2 * var(--sd-rem))}");
  assert.strictEqual(s.fonts.length, 32);
  for (const f of s.fonts) assert(fs.existsSync(path.join(out, f.file)), f.file);
  const part = (name, letter) => new RegExp("[" + s.fonts.find((f) => f.file.includes(name)).letters + "]", "u").test(letter);
  assert(part("quattro-latin", "a") && part("quattro-vi", "\u1ec7") && !part("quattro-latin", "\u1ec7"));
});

test("pictures: the own host and the known ones, a box for the rest", () => {
  const base = "https://raw.example/a/b/read.md", shown = (text, known) => [...render(text, { base, known: known || [] }).body.matchAll(/<img[^>]* src="([^"]*)"/g)].map((m) => m[1]);
  assert.deepStrictEqual(shown("![a](bay.jpg)\n\n![b](../c.png)\n\n![c](https://raw.example/d.png)"), ["bay.jpg", "../c.png", "https://raw.example/d.png"]);
  assert.deepStrictEqual(shown("![a](https://evil.example/x.png) ![b](//evil.example/x.png) <img src=https://evil.example/y.png>"), []);
  assert.deepStrictEqual(shown("![a](https://cdn.example/x.png) ![b](https://cdn.example/y.png)", ["https://cdn.example/x.png"]), ["https://cdn.example/x.png"]);
  assert.match(render("![a](https://evil.example/x.png)", { base }).body, /evil\.example/);
});

test("a raw file on https: pictures of public names, a box for an address at home", () => {
  const box = { document: { contentType: "text/plain", querySelector: () => ({ textContent: "# x" }) }, location: new URL("https://raw.example/a.md") };
  box.self = vm.createContext(box); vm.runInContext(read("article.js"), box);
  const { web } = box.SpacedownArticle.fromText(), base = "https://raw.example/a.md";
  const shown = (address) => /<img[^>]* src="https/.test(render(`![a](${address})`, { base, web }).body);
  for (const a of ["https://img.shields.io/a.svg", "https://a.b-c.co.uk:8443/x.png", "https://b\u00fccher.example/x.png", "https://local.example.com/x.png"]) assert(shown(a), a);
  for (const a of ["http://img.shields.io/a.svg", "https://192.168.1.1/x.png", "https://10.0.0.1/x.png", "https://2130706433/x.png", "https://0x7f.1/x.png", "https://[::1]/x.png", "https://[::ffff:192.168.1.1]/x.png", "https://localhost/x.png", "https://localhost./x.png", "https://app.localhost:3000/x.png",
    "https://router/x.png", "https://nas.local/x.png", "https://router.home.arpa/x.png", "https://wiki.corp/x.png", "https://git.internal/x.png", "https://a.example@192.168.1.1/x.png", "https://a.example:x@localhost/x.png"]) assert(!shown(a), a);
});

// wall.js on a small stand-in for a parsed page: each element is [name, attributes].
test("the second wall: what is not on its lists goes", () => {
  const box = {}; box.self = vm.createContext(box); vm.runInContext(read("wall.js"), box);
  const wall = (list) => {
    const all = list.map(([localName, given]) => {
      const e = { localName, attributes: Object.entries(given).map(([name, value]) => ({ name, value })), remove() { all.splice(all.indexOf(e), 1); }, removeAttributeNode(a) { e.attributes.splice(e.attributes.indexOf(a), 1); } };
      e.getAttribute = (n) => (e.attributes.find((a) => a.name === n) || {}).value; e.hasAttribute = (n) => e.attributes.some((a) => a.name === n);
      const names = (given.class || "").split(" "); e.classList = Object.assign(names, { remove(n) { names.splice(names.indexOf(n), 1); e.attributes.find((a) => a.name === "class").value = names.join(" "); } });
      return e;
    });
    box.SpacedownWall({ querySelectorAll: () => all.slice(), cloneNode: () => 0 }, (a) => a === "https://ok.example/a.png");
    return all.map((e) => [e.localName, ...e.attributes.map((a) => a.name + "=" + a.value)].join(" "));
  };
  for (const tag of ["script", "style", "iframe", "object", "embed", "form", "button", "link", "meta", "base", "template", "video", "audio", "x-y", "use", "image", "foreignobject", "animate", "set", "dialog", "slot"]) assert.deepStrictEqual(wall([[tag, {}]]), [], tag);
  assert.deepStrictEqual(wall([["p", { is: "x-y" }], ["input", { type: "text" }], ["input", { type: "checkbox" }]]), ["input type=checkbox"]);
  for (const a of ["onerror", "onclick", "srcdoc", "id2", "popover", "popovertarget", "formaction", "ping", "action", "slot", "part", "target", "data-do", "data-to", "data-view", "background", "xlink:href"]) assert.deepStrictEqual(wall([["p", { [a]: "x" }]]), ["p"], a);
  for (const v of ["background:url(//x)", "b:u\\72l(x)", "position:fixed", "position: sticky", "a:image-set('x')", "@import 'x'", "cursor:src('x')"]) assert.deepStrictEqual(wall([["p", { style: v }]]), ["p"], v);
  for (const v of ["javascript:x", " java\nscript:x", "data:text/html,x", "blob:x", "vbscript:x"]) assert.deepStrictEqual(wall([["a", { href: v }]]), ["a"], v);
  for (const v of ["https://evil.example/a.png", "//evil.example/a.png", "data:text/html,x", "a.png"]) assert.deepStrictEqual(wall([["img", { src: v }]]), ["img"], v);
  assert.deepStrictEqual(wall([["p", { src: "https://ok.example/a.png" }], ["img", { srcset: "https://ok.example/a.png" }], ["path", { fill: "url(#x)" }], ["p", { class: "sd-w-nav plain sd-w-plain" }]]), ["p", "img", "path", "p class=plain sd-w-plain"]);
  const good = [["p", { style: "color:red", class: "x" }], ["a", { href: "https://x.example/" }], ["a", { href: "#end" }], ["img", { src: "https://ok.example/a.png", alt: "url(x)" }], ["source", { srcset: "data:image/png;base64,AA" }]];
  assert.deepStrictEqual(wall(good), good.map(([n, a]) => [n, ...Object.entries(a).map((x) => x.join("="))].join(" ")));
});

test("a diagram, a formula and a deep nest are drawn", () => {
  assert.match(render("```mermaid\ngraph TD;A-->B\n```").body, /src="data:image\/svg\+xml/);
  assert.match(render("$$x^2$$").body, /class="katex"/);
  assert.match(render(">".repeat(20000) + " x").body, /sd-w-plain|blockquote/);
});

test("the licenses of all parts are there", () => {
  const text = read("licenses.txt");
  for (const name of ["Defuddle", "defuddle 0.19.13", "turndown", "temml", "mathml-to-latex", "xmldom", "marked", "KaTeX", "highlight.js", "Pele", "iA Writer Quattro", "GNU Affero"]) assert(text.includes(name), name);
});

test("a changed Defuddle does not build", () => {
  const file = path.join(__dirname, "../vendor/defuddle.js"), real = fs.readFileSync;
  fs.readFileSync = (f, ...more) => f === file ? Buffer.from("changed") : real(f, ...more);
  try { assert.throws(() => build(path.join(out, "again")), /not the pinned file/); } finally { fs.readFileSync = real; }
});

test("say.js omits chrome://extensions button on Safari and without file access API", () => {
  const run = (protocol, hasApi) => {
    const btn = { hidden: true, textContent: "", onclick: null };
    const chrome = { runtime: { id: "abc", sendMessage: async () => null }, ...(hasApi ? { extension: { isAllowedFileSchemeAccess: async () => false } } : {}) };
    vm.runInContext(read("say.js"), vm.createContext({ location: { search: "?file", protocol }, navigator: { userAgent: "" }, document: { querySelector: (s) => s === "p" ? { textContent: "" } : btn }, chrome, setTimeout, close() {} }));
    return btn.hidden;
  };
  assert.deepStrictEqual([run("safari-web-extension:", false), run("safari-web-extension:", true), run("chrome-extension:", false), run("chrome-extension:", true)], [true, true, true, false]);
});

const safariOut = build(fs.mkdtempSync(path.join(os.tmpdir(), "sd-ext-safari-")), { safari: true });
const check = async (name, act) => { try { await act(); passed++; console.log("ok   " + name); } catch (e) { process.exitCode = 1; console.log("FAIL " + name + "\n     " + e.message); } };

(async () => {
  await check("safari build strips minimum_chrome_version and importScripts, loads pele lazily", async () => {
    const m = JSON.parse(read("manifest.json", safariOut));
    assert(!("minimum_chrome_version" in m) && !/importScripts/.test(read("background.js", safariOut) + read("worker.js", safariOut)));
    assert.deepStrictEqual(m.background, { scripts: ["engine.js", "worker.js", "background.js"], persistent: false });
    const loaded = [], events = {}, on = (n) => ({ addListener: (f) => { events[n] = f; } });
    const box = { console, URL, TextDecoder, btoa, document: { compatMode: "CSS1Compat", createElement: () => ({}), head: { appendChild: (s) => { loaded.push(s.src); vm.runInContext(read(s.src, safariOut), box, { filename: s.src }); s.onload(); } } }, chrome: { runtime: { onMessage: on("message") }, action: { onClicked: on("press") } } };
    box.self = vm.createContext(box);
    for (const f of m.background.scripts) vm.runInContext(read(f, safariOut), box, { filename: f });
    let plainRes;
    events.message({ render: { id: 1, text: "# Hello", base: "", known: [], pictures: [], settings: { theme: "eink-paper", topLine: false } } }, {}, (ans) => { plainRes = ans; });
    assert.match(plainRes.body, /Hello/); assert.deepStrictEqual(loaded, []);
    const diagRes = await new Promise((resolve) => { assert.strictEqual(events.message({ render: { id: 2, text: "```mermaid\ngraph TD;A-->B\n```", base: "", known: [], pictures: [], settings: { theme: "eink-paper", topLine: false } } }, {}, resolve), true); });
    assert.deepStrictEqual(loaded, ["pele.js"]); assert.match(diagRes.body, /src="data:image\/svg\+xml/);
  });

  await check("saving persists in chrome.storage.session and openPopup falls back to inline toast", async () => {
    const store = {}, calls = { exec: [], tabs: [] };
    const makeBg = (withSession) => {
      const events = {}, on = (n) => ({ addListener: (f) => { events[n] = f; } });
      const chrome = {
        runtime: { onMessage: on("message"), id: "ext1" },
        action: { onClicked: on("press"), setPopup: async () => {}, openPopup: async () => { throw new Error("unsupported"); } },
        scripting: { executeScript: async (opts) => { calls.exec.push(opts); return [{ result: "nothing" }]; } },
        tabs: { create: async (opts) => { calls.tabs.push(opts); } },
        storage: withSession ? { session: { set: async (o) => Object.assign(store, o), get: async (k) => ({ [k]: store[k] }), remove: async (k) => { delete store[k]; } } } : {}
      };
      const box = { console, URL, TextDecoder, btoa, setTimeout, clearTimeout, chrome };
      box.self = vm.createContext(box);
      vm.runInContext(read("worker.js", safariOut), box); vm.runInContext(read("background.js", safariOut), box);
      return events;
    };
    const bg1 = makeBg(true), bg2 = makeBg(true), bgMem = makeBg(false);
    bg1.message({ save: { name: "note.md", text: "# Note" } }, { tab: { id: 7, windowId: 1, index: 0 } }, () => {});
    await new Promise((r) => setTimeout(r, 20));
    assert.deepStrictEqual(await new Promise((r) => bg2.message({ saving: true }, {}, r)), { name: "note.md", text: "# Note" });
    calls.tabs.length = 0; calls.exec.length = 0;
    await bg1.press({ id: 9, windowId: 1, index: 0, url: "https://example.com/" });
    assert.strictEqual(calls.tabs.length, 0);
    assert.strictEqual(calls.exec.at(-1).args[0], "No article here. Open a story, then press again.");
    bgMem.message({ save: { name: "mem.md", text: "hi" } }, { tab: { id: 8, windowId: 1, index: 0 } }, () => {});
    await new Promise((r) => setTimeout(r, 20));
    assert.deepStrictEqual(await new Promise((r) => bgMem.message({ saving: true }, {}, r)), { name: "mem.md", text: "hi" });
  });

  await check("page.js handles missing root.getSelection, share fallback, and resize teardown", async () => {
    const pageSrc = read("page.js");
    assert(/typeof root\.getSelection === "function"/.test(pageSrc) && !/root\.getSelection\(\)\./.test(pageSrc) && /getComposedRanges\(\{ shadowRoots: \[root\] \}\)/.test(pageSrc));
    let winSelected = null, shared = null, downloaded = false;
    const listeners = { root: {} }, winListeners = [], style = { setProperty() {}, removeProperty() {}, getPropertyValue: () => "", getPropertyPriority: () => "", length: 0 };
    const mk = (tag) => ({ localName: tag, childNodes: [], textContent: "", dataset: {}, style, attributes: {}, isConnected: true, hidden: true, classList: { toggle() {} }, setAttribute(k, v) { this.attributes[k] = v; }, getAttribute(k) { return this.attributes[k]; }, hasAttribute(k) { return k in this.attributes; }, removeAttribute(k) { delete this.attributes[k]; }, toggleAttribute(k, o) { o ? this.attributes[k] = "" : delete this.attributes[k]; }, append() {}, appendChild() {}, remove() {}, addEventListener() {}, removeEventListener() {}, contains: () => false, focus() {}, showModal() { this.open = true; }, close() { this.open = false; }, querySelector: (s) => els[s] || null, querySelectorAll: (s) => s === ".sd-slide" ? [slideEl] : [], click() { if (tag === "a") downloaded = true; } });
    const slideEl = { localName: "section", childNodes: [{}], textContent: "Hello", querySelectorAll: () => [] };
    const els = { ".sd-w-strip": mk("button"), ".sd-w-nav": mk("nav"), ".sd-w-toc": mk("nav"), ".sd-w-toc-btn": mk("button"), ".sd-w-sec": mk("span"), ".sd-w-sec-sep": mk("span"), ".sd-w-say h1": mk("h1"), ".sd-w-say p": mk("p"), ".sd-w-say": mk("div"), ".sd-w-by": mk("p"), ".sd-w-end": mk("footer") };
    const winSel = { isCollapsed: false, toString: () => "hi", getComposedRanges: ({ shadowRoots }) => [{ collapsed: !shadowRoots.length }], setBaseAndExtent: (...a) => { winSelected = a; } };
    const navObj = { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)", platform: "iPhone", maxTouchPoints: 5, canShare: () => true, share: async (d) => { shared = d; } };
    class FakeFile { constructor(p, n, o) { this.name = n; this.type = o.type; } }
    class FakeDOMParser { parseFromString() { return { createElement: (t) => Object.assign(mk(t), { attachShadow: () => ({ adoptedStyleSheets: [], activeElement: null, append() {}, addEventListener(k, f) { listeners.root[k] = f; } }) }), body: { childNodes: [] } }; } }
    const box = { console, URL, Map, Set, File: FakeFile, Blob, CSSStyleSheet: class { replaceSync() {} }, DOMParser: FakeDOMParser, MutationObserver: class { observe() {} disconnect() {} }, CSS: { registerProperty() {} }, SPACEDOWN_STYLE: { page: "", around: "", shell: "", fonts: [] }, SpacedownScope: (s) => s, SpacedownWall: (b) => b, SpacedownDocument: (_, h) => ({ open: (d) => h.shown(d, d.name), close() {}, again() {}, keepPlace: (f) => f(), jump() {}, blocks: () => [slideEl] }), SpacedownArticle: { isText: () => true, isPage: () => false, fromText: () => ({ name: "a.md", text: "# A", base: "https://example.com/a.md", by: "", file: { name: "a.md", text: "# A" } }) }, performance: { now: () => 1000 }, scrollX: 0, scrollY: 0, innerWidth: 390, innerHeight: 844, scrollTo() {}, addEventListener: (k, f) => winListeners.push([k, f]), removeEventListener: (k, f) => { const i = winListeners.findIndex(([t, fn]) => t === k && fn === f); if (i >= 0) winListeners.splice(i, 1); }, requestAnimationFrame: (f) => f(), cancelAnimationFrame() {}, setTimeout: () => 1, clearTimeout() {}, navigator: navObj, document: { documentElement: mk("html"), hidden: true, title: "t", adoptNode: (n) => n, createElement: mk, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, fonts: { add() {}, delete() {} } }, location: { protocol: "https:" }, chrome: { storage: { local: { get: async () => ({ look: "eink-paper", appearance: "dark", size: 20 }), set() {} } }, runtime: { sendMessage: async () => null } } };
    box.window = box; box.window.getSelection = () => winSel; box.self = box;
    vm.runInContext(pageSrc, vm.createContext(box), { filename: "page.js" });
    await new Promise((r) => setTimeout(r, 20));
    assert.strictEqual(winListeners.filter(([t]) => t === "resize").length, 1);
    listeners.root.keydown({ key: "a", metaKey: true, ctrlKey: false, altKey: false, shiftKey: false, preventDefault() {} });
    assert.deepStrictEqual(winSelected, [slideEl, 0, slideEl, 1]);
    const act = (verb) => listeners.root.click({ isTrusted: true, target: { closest: (s) => s === "[data-do]" ? { dataset: { do: verb } } : null } });
    const wait20 = () => new Promise((r) => setTimeout(r, 20));
    act("save"); await wait20();
    assert(!downloaded && shared && shared.files[0].name === "a.md" && shared.files[0].type === "text/markdown");
    els[".sd-w-sec"].textContent = ""; navObj.share = async () => { throw Object.assign(new Error("cancel"), { name: "AbortError" }); };
    act("save"); await wait20(); assert.strictEqual(els[".sd-w-sec"].textContent, "");
    navObj.share = async () => { throw new Error("fail"); }; navObj.clipboard = { writeText: async () => { throw new Error("denied"); } };
    act("save"); await wait20(); assert.strictEqual(els[".sd-w-sec"].textContent, "Cannot save .md"); assert.strictEqual(els[".sd-w-sec"].hidden, false);
    els[".sd-w-sec"].textContent = ""; els[".sd-w-sec"].hidden = true; delete navObj.share; delete navObj.clipboard;
    act("save"); await wait20(); assert.strictEqual(els[".sd-w-sec"].textContent, "Cannot save .md"); assert.strictEqual(els[".sd-w-sec"].hidden, false);
    act("back"); assert.strictEqual(winListeners.filter(([t]) => t === "resize").length, 0);
  });

  fs.rmSync(out, { recursive: true, force: true });
  fs.rmSync(safariOut, { recursive: true, force: true });
  console.log(`extension build: ${passed} passed`);
})();
