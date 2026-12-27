#!/usr/bin/env node
// build-test.js: the built extension, as far as node can see it. browser-test.js looks at the rest.
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm");
const { build } = require("../build.js");

const out = build(fs.mkdtempSync(path.join(os.tmpdir(), "sd-ext-test-")));
const read = (file) => fs.readFileSync(path.join(out, file), "utf8");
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

test("the styles fit a shadow tree", () => {
  const box = {}; box.self = vm.createContext(box); vm.runInContext(read("style.js"), box);
  const s = box.SPACEDOWN_STYLE, all = s.page + Object.values(s.looks).join("") + s.around;
  assert(!/:root|\drem\b|@font-face|@page/.test(all), (/.{30}(:root|\drem\b|@font-face|@page).{30}/.exec(all) || [])[0]);
  assert.strictEqual(all.split("{").length, all.split("}").length);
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

fs.rmSync(out, { recursive: true, force: true });
console.log(`extension build: ${passed} passed`);
