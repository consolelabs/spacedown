#!/usr/bin/env node
// build-test.js: the built extension, as far as node can see it. browser-test.js looks at the rest.
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm");
const { build } = require("../build.js");

const out = build(fs.mkdtempSync(path.join(os.tmpdir(), "sd-ext-test-")));
const safariOut = build(fs.mkdtempSync(path.join(os.tmpdir(), "sd-ext-safari-")), { safari: true });
const read = (file, base = out) => fs.readFileSync(path.join(base, file), "utf8");
let passed = 0;
async function test(name, act) { try { await act(); passed++; console.log("ok   " + name); } catch (e) { process.exitCode = 1; console.log("FAIL " + name + "\n     " + e.message); } }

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

(async () => {
  await test("it asks for three permissions and no site", () => {
    const m = JSON.parse(read("manifest.json"));
    assert.strictEqual(m.minimum_chrome_version, "127");
    assert.strictEqual(m.background.service_worker, "background.js");
    assert.deepStrictEqual(m.permissions, ["activeTab", "scripting", "storage"]);
    for (const k of ["host_permissions", "optional_permissions", "optional_host_permissions", "content_scripts", "web_accessible_resources", "externally_connectable", "update_url"]) assert(!(k in m), k);
    assert.match(m.content_security_policy.extension_pages, /default-src 'none'; script-src 'self'/);
    assert(!/unsafe|https?:/.test(m.content_security_policy.extension_pages));
  });

  await test("our own files ask no server", () => {
    for (const file of ["background.js", "wall.js", "article.js", "page.js", "document.js", "worker.js", "say.js"]) {
      const asks = read(file).match(/\bfetch\s*\([^)]*|XMLHttpRequest|WebSocket|EventSource|sendBeacon|\beval\s*\(|new Function|innerHTML|insertAdjacentHTML|document\.write/g) || [];
      assert.deepStrictEqual(asks.filter((a) => !/^fetch\(chrome\.runtime\.getURL\(file/.test(a)), [], file);
    }
  });

  await test("its scripts are asked for by their plain names", () => {
    for (const file of ["background.js", "worker.js", "document.js"]) assert(!/\?v=/.test(read(file)), file);
  });

  await test("the styles fit a shadow tree and implement Option C with 4 looks", () => {
    const box = {}; box.self = vm.createContext(box); vm.runInContext(read("style.js"), box);
    const s = box.SPACEDOWN_STYLE, all = s.page + s.around;
    assert(!/:root|\drem\b|@font-face|@page/.test(all), (/.{30}(:root|\drem\b|@font-face|@page).{30}/.exec(all) || [])[0]);
    assert.strictEqual(all.split("{").length, all.split("}").length);
    assert(!/@media\s*\(\s*max-width:\s*890px\s*\)[^{]*\{[^}]*position:\s*absolute/i.test(s.around));
    assert(!/sd-w-dots/.test(s.shell));
    assert.match(s.shell, /class="sd-w-strip"/);
    assert.match(s.shell, /class="sd-w-toc"/);
    for (const look of ["ia", "magazine", "eink-paper", "eink"]) assert(s.shell.includes(`data-to="${look}"`), look);
    for (const act of ["smaller", "larger", "appearance", "toc", "save", "back"]) assert(s.shell.includes(`data-do="${act}"`), act);
    assert.match(s.around, /dialog:has\(\[data-sd-theme="eink-paper"\]\)/);
    assert.match(s.around, /dialog:has\(\[data-sd-appearance="dark"\]\)/);
    assert(!/\b(anchor-name|position-area|position-try)\b/.test(s.around));
    assert.strictEqual(box.SpacedownScope("a{margin:-1.5rem .5rem 0}:root b{top:2rem}@page{margin:1cm}"), "a{margin:calc(-1.5 * var(--sd-rem)) calc(.5 * var(--sd-rem)) 0}.sd-root b{top:calc(2 * var(--sd-rem))}");
    assert.strictEqual(s.fonts.length, 32);
    for (const f of s.fonts) assert(fs.existsSync(path.join(out, f.file)), f.file);
    const part = (name, letter) => new RegExp("[" + s.fonts.find((f) => f.file.includes(name)).letters + "]", "u").test(letter);
    assert(part("quattro-latin", "a") && part("quattro-vi", "\u1ec7") && !part("quattro-latin", "\u1ec7"));
  });

  await test("pictures: the own host and the known ones, a box for the rest", () => {
    const base = "https://raw.example/a/b/read.md", shown = (text, known) => [...render(text, { base, known: known || [] }).body.matchAll(/<img[^>]* src="([^"]*)"/g)].map((m) => m[1]);
    assert.deepStrictEqual(shown("![a](bay.jpg)\n\n![b](../c.png)\n\n![c](https://raw.example/d.png)"), ["bay.jpg", "../c.png", "https://raw.example/d.png"]);
    assert.deepStrictEqual(shown("![a](https://evil.example/x.png) ![b](//evil.example/x.png) <img src=https://evil.example/y.png>"), []);
    assert.deepStrictEqual(shown("![a](https://cdn.example/x.png) ![b](https://cdn.example/y.png)", ["https://cdn.example/x.png"]), ["https://cdn.example/x.png"]);
    assert.match(render("![a](https://evil.example/x.png)", { base }).body, /evil\.example/);
  });

  await test("a raw file on https: pictures of public names, a box for an address at home", () => {
    const box = { document: { contentType: "text/plain", querySelector: () => ({ textContent: "# x" }) }, location: new URL("https://raw.example/a.md") };
    box.self = vm.createContext(box); vm.runInContext(read("article.js"), box);
    const { web } = box.SpacedownArticle.fromText(), base = "https://raw.example/a.md";
    const shown = (address) => /<img[^>]* src="https/.test(render(`![a](${address})`, { base, web }).body);
    for (const a of ["https://img.shields.io/a.svg", "https://a.b-c.co.uk:8443/x.png", "https://b\u00fccher.example/x.png", "https://local.example.com/x.png"]) assert(shown(a), a);
    for (const a of ["http://img.shields.io/a.svg", "https://192.168.1.1/x.png", "https://10.0.0.1/x.png", "https://2130706433/x.png", "https://0x7f.1/x.png", "https://[::1]/x.png", "https://[::ffff:192.168.1.1]/x.png", "https://localhost/x.png", "https://localhost./x.png", "https://app.localhost:3000/x.png",
      "https://router/x.png", "https://nas.local/x.png", "https://router.home.arpa/x.png", "https://wiki.corp/x.png", "https://git.internal/x.png", "https://a.example@192.168.1.1/x.png", "https://a.example:x@localhost/x.png"]) assert(!shown(a), a);
  });

  await test("the second wall: what is not on its lists goes", () => {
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

  await test("a diagram, a formula and a deep nest are drawn", () => {
    assert.match(render("```mermaid\ngraph TD;A-->B\n```").body, /src="data:image\/svg\+xml/);
    assert.match(render("$$x^2$$").body, /class="katex"/);
    assert.match(render(">".repeat(20000) + " x").body, /sd-w-plain|blockquote/);
  });

  await test("safari build strips minimum_chrome_version and importScripts, loads pele lazily", async () => {
    const m = JSON.parse(read("manifest.json", safariOut));
    assert(!("minimum_chrome_version" in m), "minimum_chrome_version must be stripped");
    assert.deepStrictEqual(m.background, { scripts: ["engine.js", "worker.js", "background.js"], persistent: false });
    assert(!/importScripts/.test(read("background.js", safariOut)), "safari background.js must not call importScripts");
    assert(!/importScripts/.test(read("worker.js", safariOut)), "safari worker.js must not call importScripts");
    const loaded = [], events = {}, on = (name) => ({ addListener: (f) => { events[name] = f; } });
    const box = {
      console, URL, TextDecoder, btoa,
      document: {
        createElement: () => ({}),
        head: { appendChild: (s) => { loaded.push(s.src); vm.runInContext(read(s.src, safariOut), box, { filename: s.src }); s.onload(); } }
      },
      chrome: { runtime: { onMessage: on("message") }, action: { onClicked: on("press") } }
    };
    box.self = vm.createContext(box);
    for (const f of m.background.scripts) vm.runInContext(read(f, safariOut), box, { filename: f });
    let plainRes;
    events.message({ render: { id: 1, text: "# Hello", base: "", known: [], pictures: [], settings: { theme: "eink-paper", topLine: false } } }, {}, (ans) => { plainRes = ans; });
    assert.match(plainRes.body, /Hello/);
    assert.deepStrictEqual(loaded, [], "pele.js must not load before a mermaid diagram");
    const diagRes = await new Promise((resolve) => {
      const keepOpen = events.message({ render: { id: 2, text: "```mermaid\ngraph TD;A-->B\n```", base: "", known: [], pictures: [], settings: { theme: "eink-paper", topLine: false } } }, {}, resolve);
      assert.strictEqual(keepOpen, true);
    });
    assert.deepStrictEqual(loaded, ["pele.js"]);
    assert.match(diagRes.body, /src="data:image\/svg\+xml/);
  });

  await test("saving persists in chrome.storage.session and openPopup falls back to inline toast", async () => {
    const store = {};
    const calls = { exec: [], tabs: [] };
    function makeBg(withSession) {
      const events = {}, on = (name) => ({ addListener: (f) => { events[name] = f; } });
      const chrome = {
        runtime: { onMessage: on("message"), id: "ext1" },
        action: { onClicked: on("press"), setPopup: async () => {}, openPopup: async () => { throw new Error("unsupported"); } },
        scripting: { executeScript: async (opts) => { calls.exec.push(opts); return [{ result: "nothing" }]; } },
        tabs: { create: async (opts) => { calls.tabs.push(opts); } },
        storage: withSession ? { session: { set: async (o) => Object.assign(store, o), get: async (k) => ({ [k]: store[k] }), remove: async (k) => { delete store[k]; } } } : {}
      };
      const box = { console, URL, TextDecoder, btoa, setTimeout, clearTimeout, chrome };
      box.self = vm.createContext(box);
      vm.runInContext(read("worker.js", safariOut), box);
      vm.runInContext(read("background.js", safariOut), box);
      return events;
    }
    const bg1 = makeBg(true), bg2 = makeBg(true);
    bg1.message({ save: { name: "note.md", text: "# Note" } }, { tab: { id: 7, windowId: 1, index: 0 } }, () => {});
    await new Promise((r) => setTimeout(r, 20));
    const got = await new Promise((resolve) => bg2.message({ saving: true }, {}, resolve));
    assert.deepStrictEqual(got, { name: "note.md", text: "# Note" });
    calls.tabs.length = 0; calls.exec.length = 0;
    await bg1.press({ id: 9, windowId: 1, index: 0, url: "https://example.com/" });
    assert.strictEqual(calls.tabs.length, 0, "inline toast must avoid opening a say.html tab");
    assert.strictEqual(calls.exec.at(-1).args[0], "No article here. Open a story, then press again.");

    // In-memory fallback without chrome.storage.session and missing isAllowedFileSchemeAccess
    const bgMem = makeBg(false);
    bgMem.message({ save: { name: "mem.md", text: "hi" } }, { tab: { id: 8, windowId: 1, index: 0 } }, () => {});
    await new Promise((r) => setTimeout(r, 20));
    const gotMem = await new Promise((resolve) => bgMem.message({ saving: true }, {}, resolve));
    assert.deepStrictEqual(gotMem, { name: "mem.md", text: "hi" });
  });

  await test("say.js omits chrome://extensions button on Safari and without file access API", () => {
    function runSay(protocol, hasApi) {
      const btn = { hidden: true, textContent: "", onclick: null };
      const box = {
        location: { search: "?file", protocol },
        navigator: { userAgent: "Mozilla/5.0" },
        document: { querySelector: (s) => s === "p" ? { textContent: "" } : btn },
        chrome: { runtime: { id: "abc", sendMessage: async () => null }, ...(hasApi ? { extension: { isAllowedFileSchemeAccess: async () => false } } : {}) },
        setTimeout, close: () => {}
      };
      vm.runInContext(read("say.js"), vm.createContext(box));
      return btn;
    }
    assert.strictEqual(runSay("safari-web-extension:", false).hidden, true);
    assert.strictEqual(runSay("safari-web-extension:", true).hidden, true);
    assert.strictEqual(runSay("chrome-extension:", false).hidden, true);
    assert.strictEqual(runSay("chrome-extension:", true).hidden, false);
  });

  await test("page.js handles missing root.getSelection and uses navigator.share on iOS", async () => {
    const pageSrc = read("page.js");
    // Ensure root.getSelection is feature-detected and never called unguarded.
    assert.match(pageSrc, /typeof root\.getSelection === "function"/);
    assert(!/root\.getSelection\(\)\./.test(pageSrc));
    assert.match(pageSrc, /getComposedRanges\(\{ shadowRoots: \[root\] \}\)/);

    let winSelected = null, shared = null, copied = null, downloaded = false;
    const listeners = { root: {}, dialog: {}, host: {} };
    const mkEl = (tag) => {
      const el = {
        localName: tag, nodeType: 1, childNodes: [], children: [], dataset: {}, style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => "", getPropertyPriority: () => "", length: 0 },
        attributes: {}, isConnected: true, hidden: false, textContent: "", className: "", scrollTop: 0, scrollHeight: 1000, clientHeight: 500, offsetWidth: 390, clientWidth: 390,
        setAttribute(k, v) { this.attributes[k] = v; }, getAttribute(k) { return this.attributes[k]; }, hasAttribute(k) { return k in this.attributes; }, removeAttribute(k) { delete this.attributes[k]; },
        toggleAttribute(k, on) { if (on) this.attributes[k] = ""; else delete this.attributes[k]; },
        append(...xs) { this.childNodes.push(...xs); }, appendChild(x) { this.childNodes.push(x); }, before() {}, remove() { this.isConnected = false; },
        addEventListener(t, f) { (this._ev = this._ev || {})[t] = f; }, removeEventListener() {},
        querySelector: (sel) => sel === ".sd-w-strip" ? stripEl : sel === ".sd-w-nav" ? navEl : sel === ".sd-w-toc" ? tocEl : sel === ".sd-w-toc-btn" ? tocBtn : sel === ".sd-w-say h1" ? sayH1 : sel === ".sd-w-say p" ? sayP : sel === ".sd-w-say" ? sayBox : sel === ".sd-w-by" ? byEl : sel === ".sd-w-end" ? endEl : null,
        querySelectorAll: (sel) => sel === ".sd-slide" ? [slideEl] : [],
        contains: () => false, focus() {}, showModal() { this.open = true; }, close() { this.open = false; }, scrollBy() {}, scrollIntoView() {},
        click() { if (tag === "a") downloaded = true; }
      };
      return el;
    };
    const stripEl = mkEl("button"), navEl = mkEl("nav"), tocEl = mkEl("nav"), tocBtn = mkEl("button"), sayH1 = mkEl("h1"), sayP = mkEl("p"), sayBox = mkEl("div"), byEl = mkEl("p"), endEl = mkEl("footer");
    sayBox.classList = { toggle() {} };
    tocEl.hidden = true;
    const slideEl = { localName: "section", childNodes: [{}], textContent: "Hello", querySelectorAll: () => [] };
    const docEl = { lang: "en", append() {}, style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => "", getPropertyPriority: () => "", length: 0 }, getAttribute: () => "", removeAttribute() {} };
    const winSel = { isCollapsed: false, toString: () => "hi", getComposedRanges: ({ shadowRoots }) => [{ collapsed: shadowRoots.length === 0 }], setBaseAndExtent: (...a) => { winSelected = a; } };
    class FakeFile { constructor(parts, name, opts) { this.parts = parts; this.name = name; this.type = opts.type; } }
    class FakeCSSStyleSheet { replaceSync() {} }
    class FakeDOMParser { parseFromString() { return { createElement: (t) => { const h = mkEl(t); h.attachShadow = () => { const r = { adoptedStyleSheets: [], activeElement: null, append() {}, addEventListener(t2, f) { listeners.root[t2] = f; } }; return r; }; return h; }, body: { childNodes: [] } }; } }
    const box = {
      console, URL, Map, Set, File: FakeFile, Blob, CSSStyleSheet: FakeCSSStyleSheet, DOMParser: FakeDOMParser,
      MutationObserver: class { observe() {} disconnect() {} },
      CSS: { registerProperty() {} },
      SPACEDOWN_STYLE: { page: "", around: "", shell: "", fonts: [] },
      SpacedownScope: (s) => s, SpacedownWall: (b) => b,
      SpacedownDocument: (end, host) => ({ open: (d) => host.shown(d, d.name), close() {}, again() {}, keepPlace: (f) => f(), jump() {}, blocks: () => [slideEl] }),
      SpacedownArticle: { isText: () => true, isPage: () => false, fromText: () => ({ name: "a.md", text: "# A", base: "https://example.com/a.md", by: "", file: { name: "a.md", text: "# A" } }) },
      performance: { now: () => 1000 },
      scrollX: 0, scrollY: 0, innerWidth: 390, innerHeight: 844, scrollTo() {}, addEventListener() {}, removeEventListener() {},
      requestAnimationFrame: (f) => f(), setTimeout: () => 1, clearTimeout() {},
      navigator: { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", platform: "iPhone", maxTouchPoints: 5, canShare: () => true, share: async (d) => { shared = d; }, clipboard: { writeText: async (t) => { copied = t; } } },
      document: { documentElement: docEl, hidden: true, title: "t", adoptNode: (n) => n, createElement: mkEl, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, fonts: { add() {}, delete() {} } },
      location: { protocol: "https:" },
      chrome: { storage: { local: { get: async () => ({ look: "eink-paper", appearance: "dark", size: 20 }), set() {} } }, runtime: { sendMessage: async () => null } },
      window: null
    };
    box.window = box; box.window.getSelection = () => winSel; box.self = box;
    vm.runInContext(pageSrc, vm.createContext(box), { filename: "page.js" });
    await new Promise((r) => setTimeout(r, 20));
    listeners.root.keydown({ key: "a", metaKey: true, ctrlKey: false, altKey: false, shiftKey: false, preventDefault() {} });
    assert.deepStrictEqual(winSelected, [slideEl, 0, slideEl, 1]);
    listeners.root.click({ isTrusted: true, target: { closest: (s) => s === "[data-do]" ? { dataset: { do: "save" } } : null } });
    await new Promise((r) => setTimeout(r, 20));
    assert.strictEqual(downloaded, false, "iOS WebKit must not trigger blob a.download");
    assert(shared && shared.files && shared.files[0].name === "a.md" && shared.files[0].type === "text/markdown");
    assert.strictEqual(copied, null);
  });

  await test("the licenses of all parts are there", () => {
    const text = read("licenses.txt");
    for (const name of ["Defuddle", "defuddle 0.19.13", "turndown", "temml", "mathml-to-latex", "xmldom", "marked", "KaTeX", "highlight.js", "Pele", "iA Writer Quattro", "GNU Affero"]) assert(text.includes(name), name);
  });

  await test("a changed Defuddle does not build", () => {
    const file = path.join(__dirname, "../vendor/defuddle.js"), real = fs.readFileSync;
    fs.readFileSync = (f, ...more) => f === file ? Buffer.from("changed") : real(f, ...more);
    try { assert.throws(() => build(path.join(out, "again")), /not the pinned file/); } finally { fs.readFileSync = real; }
  });

  fs.rmSync(out, { recursive: true, force: true });
  fs.rmSync(safariOut, { recursive: true, force: true });
  console.log(`extension build: ${passed} passed`);
})();
