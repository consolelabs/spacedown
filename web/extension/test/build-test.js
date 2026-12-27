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

test("its scripts are asked for by their plain names", () => {
  for (const file of ["background.js", "worker.js", "document.js"]) assert(!/\?v=/.test(read(file)), file);
});

test("the styles fit a shadow tree", () => {
  const box = {}; box.self = vm.createContext(box); vm.runInContext(read("style.js"), box);
  const s = box.SPACEDOWN_STYLE, all = s.page + s.around;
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

fs.rmSync(out, { recursive: true, force: true });
console.log(`extension build: ${passed} passed`);
