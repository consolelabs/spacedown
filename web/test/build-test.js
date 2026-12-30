#!/usr/bin/env node
// build-test.js: the built folder of the web page: policy, addresses, PWA, Option C controls,
// licenses, size, and what the engine makes of the hostile files. No browser.
const fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm"), zlib = require("zlib");
const { build, PAGE_POLICY, WORKER_POLICY, SW_POLICY } = require("../build.js");
const { headersFor, SITE } = require("./serve.js"), hostile = require("./hostile.js");

let n = 0, bad = 0;
function check(name, ok, note) { n++; if (!ok) bad++; if (!ok || process.env.VERBOSE) console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok || note === undefined ? "" : ": " + note}`); }

const root = path.join(__dirname, "..", ".."), out = fs.mkdtempSync(path.join(os.tmpdir(), "sd-web-"));
process.on("exit", () => fs.rmSync(out, { recursive: true, force: true }));
const { dir, mark } = build(out);
const read = (f) => fs.readFileSync(path.join(dir, f), "utf8"), has = (f) => fs.existsSync(path.join(dir, f));
const all = fs.readdirSync(dir, { recursive: true }).filter((f) => fs.statSync(path.join(dir, f)).isFile());
const plain = (address) => address.replace(/\?v=[0-9a-f]{10}$/, "");
const html = read("index.html"), css = all.filter((f) => f.endsWith(".css")), shellCss = read("shell.css"), appJs = read("app.js"), docJs = read("document.js"), swJs = read("sw.js");

// ---- The policy, as the live site will send it ----
const rules = SITE + fs.readFileSync(path.join(out, "_headers"), "utf8"), policy = (at) => headersFor(rules, at)["content-security-policy"];
check("the page has the policy of the rules", policy("/read/") === "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' blob: data:; manifest-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'; require-trusted-types-for 'script'; trusted-types sd", policy("/read/"));
check("the worker has a policy of its own", policy("/read/worker.js") === "default-src 'none'; script-src 'self'", policy("/read/worker.js"));
check("the service worker has a strict same-origin policy", policy("/read/sw.js") === "default-src 'none'; script-src 'self'; connect-src 'self'", policy("/read/sw.js"));
check("no unsafe-inline, no unsafe-eval", !/unsafe/.test(PAGE_POLICY + WORKER_POLICY + SW_POLICY));
check("the other pages of the site still run no script", policy("/") === "default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'", policy("/"));
check("control: without the '!' lines two policies would count", /form-action 'none', default-src/.test(headersFor(rules.replace(/^\s+! .*\n/gm, ""), "/read/")["content-security-policy"]));

const caching = (at) => headersFor(rules, at)["cache-control"];
check("Cloudflare writes no script into the page or sw.js, and still packs the engine", caching("/read/") === "public, max-age=0, must-revalidate, no-transform" && caching("/read/sw.js") === "public, max-age=0, must-revalidate, no-transform" && !caching("/read/engine.js") && !caching("/"), caching("/read/"));

// ---- index.html, PWA manifest, service worker, and the addresses ----
check("the page has an icon, one for a phone, manifest, and a line for search and sharing", ["icon.png", "touch-icon.png"].every((f) => has(f) && html.includes(`href="${f}"`) && fs.readFileSync(path.join(dir, f)).subarray(1, 4).toString() === "PNG") && html.includes('<link rel="manifest" href="manifest.webmanifest">') && has("manifest.webmanifest") && /<meta name="description" content="[^"]{40,160}">/.test(html) && /<meta property="og:description" content="[^"]{40,160}">/.test(html));
const manifest = JSON.parse(read("manifest.webmanifest"));
check("manifest.webmanifest is valid standalone PWA metadata with existing PNG icons", manifest.name === "Spacedown" && manifest.short_name === "Spacedown" && manifest.display === "standalone" && manifest.start_url === "./" && manifest.scope === "./" && manifest.icons.length === 2 && manifest.icons.every((i) => has(i.src) && i.type === "image/png" && fs.readFileSync(path.join(dir, i.src)).subarray(1, 4).toString() === "PNG"), JSON.stringify(manifest));
check("no script, style or handler inside index.html", !/<style|\sstyle=|\son\w+=|<script(?![^>]*\ssrc=)/i.test(html));
const refs = [...html.matchAll(/\s(?:src|href)="([^"]*)"/g)].map((m) => m[1]);
for (const file of css) refs.push(...[...read(file).matchAll(/url\(\s*["']?([^"')]+)/g)].map((m) => m[1]).filter((u) => !/^(data:|#)/.test(u)));
check("every address is relative and leads to a file", refs.length > 20 && refs.every((r) => !/^(\/|[a-z]+:)/i.test(r) && has(plain(r))), refs.filter((r) => /^(\/|[a-z]+:)/i.test(r) || !has(plain(r))).join(" "));
const marks = ["index.html", "document.js", "worker.js"].flatMap((f) => [...read(f).matchAll(/"([a-z]+\.(?:js|css))(\?v=[0-9a-f]{10})?"/g)].map((m) => m[1] + (m[2] || "")));
check("no browser mixes two builds: every script and style is asked for with the mark of this one", new Set(marks.map((m) => m.split("?")[1])).size === 1 && marks.every((m) => m.includes("?v=")) && new Set(marks.map(plain)).size === 7, marks.join(" "));
const expectedSwAssets = ["./", "manifest.webmanifest", "icon.png", "touch-icon.png", ...["app.js", "document.js", "worker.js", "engine.js", "pele.js", "page.css", "shell.css"].map((f) => `${f}?v=${mark}`)];
const swAssetsMatch = /var ASSETS = (\[[^\]]*\]);/.exec(swJs);
const swAssets = swAssetsMatch ? JSON.parse(swAssetsMatch[1]) : [];
check("sw.js precaches all fingerprinted assets and keeps same-origin only", swJs.includes(`sd-read-${mark}`) && JSON.stringify(swAssets) === JSON.stringify(expectedSwAssets) && /url\.origin !== self\.location\.origin/.test(swJs) && /registration\.scope/.test(swJs) && !/https?:\/\//.test(swJs), JSON.stringify(swAssets));
check("app.js feature-detects service worker registration with Trusted Types swUrl", /"serviceWorker" in navigator/.test(appJs) && /register\(page\.swUrl\(\)\)/.test(appJs) && /createScriptURL: function \(s\) \{ return s === "\.\/sw\.js" \? "\.\/sw\.js" : "worker\.js\?v=[0-9a-f]{10}"; \}/.test(docJs));
check("the empty page stands in the HTML", /<h1>.*Drop.*Open.* a Markdown file, and read\.<\/h1>/.test(html));
check("the look comes before the styles are painted: app.js is a plain script in the head", /<script src="app\.js\?v=\w+"><\/script>[\s\S]*<\/head>/.test(html));

// ---- Option C reading controls, mobile fixed bar, and 4 looks ----
check("shell.css never switches .sd-w-nav to position: absolute below 890px", !/@media\s*\(\s*max-width:\s*890px\s*\)[^{]*\{[^}]*position:\s*absolute/i.test(shellCss) && !/\.sd-w-nav\s*\{[^}]*position:\s*absolute/i.test(shellCss));
check("shell.css uses zero CSS anchor rules", !/\b(anchor-name|position-area|position-try)\b/.test(shellCss));
check("index.html has Option C strip, floating capsule, 4 looks, A-/A+, appearance, TOC, and zero top dots", /class="sd-w-strip"/.test(html) && !/sd-w-dots/.test(html) &&
  ["ia", "magazine", "eink-paper", "eink"].every((l) => html.includes(`data-to="${l}"`)) &&
  html.includes('data-do="smaller"') && html.includes('data-do="larger"') &&
  html.includes('data-do="appearance"') && html.includes('data-do="toc"') &&
  html.includes('class="sd-w-toc"') && html.includes('data-do="choose"'));
check("app.js defines 4 looks, 14-24px size, appearance, 230 wpm, TOC, and guarded shortcuts",
  /LOOKS = \["ia", "magazine", "eink-paper", "eink"\]/.test(appJs) &&
  /APPEARANCES = \["system", "light", "dark"\]/.test(appJs) &&
  /SIZE_MIN = 14, SIZE_MAX = 24/.test(appJs) &&
  /var WPM = 230/.test(appJs) &&
  /behavior: isEink\(\) \? "instant" : "auto"/.test(appJs) &&
  /e\.key === "j"/.test(appJs) && /e\.key === "k"/.test(appJs) && /e\.key === "t"/.test(appJs) && /e\.key === "\["/.test(appJs) && /e\.key === "o"/.test(appJs) && /e\.key === "Escape"/.test(appJs) &&
  /isEditable\(e\.target\)/.test(appJs));
check("app.js uses textContent and never innerHTML for TOC or strip",
  !/\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write)\b/.test(appJs) &&
  /b\.textContent = item\.text/.test(appJs) &&
  /secEl\.textContent = tocHeadings\[idx\]\.text/.test(appJs));
check("shell.css styles size 14..24px, safe-area strip, Quattro E-ink buttons, and no --ql-raised",
  !/Georgia/.test(shellCss) && !/--ql-raised/.test(shellCss) &&
  /\[data-to="eink-paper"\][^}]*Spacedown Quattro/.test(shellCss) &&
  /\[data-to="eink"\][^}]*Spacedown Quattro/.test(shellCss) &&
  /env\(safe-area-inset-bottom\)/.test(shellCss) &&
  [14, 16, 18, 20, 22, 24].every((s) => shellCss.includes(`[data-sd-size="${s}"] { --ql-size: ${s}px; }`)));

// ---- One engine: the one of the Mac preview ----
const core = path.join(root, "integrations/safari/quick-look/Resources");
const parts = fs.readFileSync(path.join(core, "load-order.txt"), "utf8").trim().split("\n");
check("engine.js is every file of load-order.txt, unchanged", parts.length > 10 && read("engine.js") === parts.map((f) => fs.readFileSync(path.join(core, f), "utf8")).join("\n;\n"));
// Defuddle is no engine of ours: it is vendored, and web/extension/build.js checks its hash.
const ours = fs.readdirSync(path.join(root, "web"), { recursive: true }).filter((f) => /\.(js|css)$/.test(f) && !/^(extension\/)?dist\//.test(f) && f !== "extension/vendor/defuddle.js");
check("web/ holds no second copy of the engine", ours.every((f) => fs.statSync(path.join(root, "web", f)).size < 40000), ours.join(" "));

check("page.css holds the four looks, their paper, and zero motion for eink",
  ["ia", "magazine", "eink-paper", "eink"].every((t) => read("page.css").includes(`[data-sd-theme="${t}"]`)) &&
  /#f2efe7/.test(read("page.css")) && /#e9e5db/.test(read("page.css")) && /#191917/.test(read("page.css")) &&
  /data-sd-theme\^="eink"/.test(read("page.css")) && /transition: none !important; animation: none !important;/.test(read("page.css")) &&
  /@media print/.test(read("page.css")));

// ---- Licenses ----
const licenses = read("licenses.txt");
check("index.html names the license, the source and licenses.txt", /AGPL-3\.0-only\. Source: https:\/\/github\.com\/consolelabs\/spacedown\n[\s\S]*licenses\.txt -->/.test(html));
for (const word of ["marked", "KaTeX", "highlight.js", "Pele", "SIL OPEN FONT LICENSE", "GNU AFFERO GENERAL PUBLIC LICENSE", "Microsoft"]) check("licenses.txt holds " + word, licenses.toLowerCase().includes(word.toLowerCase()));
check("no font keeps the reserved name", !css.some((f) => /iA Writer (Quattro|Mono) V/.test(read(f))));

// ---- Size, packed as the server packs it. A font is packed already ----
const packed = (f) => (/woff2$/.test(f) ? fs.statSync(path.join(dir, f)).size : zlib.brotliCompressSync(fs.readFileSync(path.join(dir, f)), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length);
const first = ["index.html", "app.js", "document.js", "worker.js", "engine.js", "fonts/quattro-latin.woff2", ...css].reduce((sum, f) => sum + packed(f), 0);
check("first visit with a document: at most 250 KB", first <= 250000, first);
for (const f of all.filter((f) => /-vi\.woff2$/.test(f))) check(f + " is a small part", packed(f) < 7000, packed(f));

// ---- The hostile files, through the built worker, with nothing but node around it ----
function worker(cleaning) {
  let answer;
  const self = vm.createContext({ console: { warn() {}, log() {}, error() {} }, postMessage: (m) => { answer = m; }, importScripts: (...names) => names.forEach((f) => vm.runInContext(read(plain(f)), self)) });
  self.self = self;
  vm.runInContext(read("worker.js"), self);
  return (text, theme = "ia") => {
    if (!cleaning) return vm.runInContext("marked.parse", self)(text);
    self.onmessage({ data: { id: 1, text, pictures: [], base: "", settings: { theme } } });
    return answer.body;
  };
}
// What in this HTML could run, ask another host, or pass for one of our controls? The walk reads
// tags and attributes, so an attack that is only shown as text does not count.
function dangers(body) {
  const found = [];
  for (const [, tag, rest] of body.matchAll(/<([a-z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/gi)) {
    if (/^(script|iframe|frame|object|embed|meta|base|link|form|video|audio|animate|set|foreignobject|portal)$/i.test(tag)) found.push("<" + tag + ">");
    for (const [, name, a, b, c] of rest.matchAll(/([^\s=/"'>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      const value = (a ?? b ?? c ?? "").replace(/&#(x?)([0-9a-f]+);?/gi, (_, x, d) => String.fromCodePoint(parseInt(d, x ? 16 : 10) % 0x10ffff)).replace(/&colon;/gi, ":").replace(/&Tab;|[\u0000-\u0020]/gi, "");
      if (/^on/i.test(name)) found.push(name + "=");
      if (/^(href|src|action|xlink:href)$/i.test(name) && /^(javascript|vbscript|data:text|blob):?/i.test(value)) found.push(name + "=" + value.slice(0, 20));
      if (/^(class|id)$/i.test(name)) for (const word of (a ?? b ?? c ?? "").replace(/&(Tab|NewLine);|&#(x[0-9a-f]+|\d+);/gi, (_, named, d) => (named ? " " : String.fromCodePoint(Number(d.replace(/^x/i, "0x")) % 0x10ffff))).split(/\s+/)) if (/^(sd-w-(?!plain$)|sd-present$)/i.test(word)) found.push(name + "=" + word);
      if (/^style$/i.test(name) && /url\(|position:fixed/i.test(value)) found.push("style=" + value.slice(0, 30));
    }
  }
  return found;
}
const clean = worker(true), raw = worker(false);
check("worker renders eink-paper cleanly including diagrams", /src="data:image\/svg\+xml/.test(clean("```mermaid\ngraph TD;A-->B\n```", "eink-paper")));
let without = 0;
for (const { name, text } of hostile.files()) {
  const body = clean(text), left = dangers(body);
  check(`hostile ${name}: nothing dangerous is left`, body.length > 0 && !left.length, left.slice(0, 5).join(" "));
  if (/^0[1-6]|^09/.test(name)) { const d = dangers(raw(text)).length; without += d; check(`control ${name}: with the cleaning off the walk finds the attack`, d > 0); }
}
const appAndDoc = appJs + docJs;
const appStorage = (appAndDoc.match(/(localStorage|sessionStorage|indexedDB|cookie|caches)[^;]*/g) || []).join("|");
const swStorage = (swJs.match(/(localStorage|sessionStorage|indexedDB|cookie)[^;]*/g) || []).join("|");
check("links to the web keep noopener, and only look/appearance/size/caches are stored",
  /a\.rel = "noopener noreferrer"/.test(docJs) &&
  appStorage === 'localStorage.getItem("look")|localStorage.getItem("appearance")|localStorage.getItem("size")|localStorage.setItem("look", look)|localStorage.setItem("appearance", next)|localStorage.setItem("size", String(next))' &&
  swStorage === "" && /caches\.open\(CACHE\)/.test(swJs),
  `app=${appStorage} sw=${swStorage}`);
check("the page itself drops what may never be there", /querySelectorAll\("script, style, meta, base, link, form, iframe, frame, frameset, object, embed/.test(docJs));

(async () => {
  const runSw = async (scope, navs) => {
    const store = new Map(), h = {}, res = (body) => ({ ok: true, body, clone: () => res(body) });
    let online = true, body = "";
    const self = { location: new URL(scope), registration: { scope }, URL, addEventListener: (k, f) => { h[k] = f; }, skipWaiting: async () => {}, clients: { claim: async () => {} },
      caches: { open: async () => ({ put: async (k, v) => { store.set(k, v); } }), match: async (k) => store.get(typeof k === "string" ? k : k.url), keys: async () => [], delete: async () => true },
      fetch: async () => { if (!online) throw new Error("offline"); return res(body); } };
    vm.runInContext(swJs, vm.createContext(Object.assign(self, { self })));
    return navs(async (url, text, isOnline = true) => {
      online = isOnline; body = text || ""; let p = null;
      h.fetch({ request: { method: "GET", url, mode: "navigate" }, respondWith: (x) => { p = x; } });
      const ans = p ? { hit: true, body: (await p)?.body } : { hit: false, body: null };
      await new Promise((r) => setImmediate(r)); return ans;
    });
  };
  const r1 = await runSw("https://spacedown.app/read/", async (nav) => {
    await nav("https://spacedown.app/read/", "READER"); const lic = await nav("https://spacedown.app/read/licenses.txt", "LICENSES");
    const off1 = await nav("https://spacedown.app/read/", "", false); await nav("https://spacedown.app/read/index.html", "READER2");
    return [lic.hit, off1.body, (await nav("https://spacedown.app/read/", "", false)).body].join();
  });
  const r2 = await runSw("https://spacedown.app/", async (nav) => {
    await nav("https://spacedown.app/", "ROOT"); const lic = await nav("https://spacedown.app/licenses.txt", "LICENSES");
    return [lic.hit, (await nav("https://spacedown.app/", "", false)).body].join();
  });
  check("sw.js caches only scope root navigations and never overwrites ./ with licenses.txt", r1 === "false,READER,READER2" && r2 === "false,ROOT", `${r1}|${r2}`);
  console.log(bad ? `web build: ${bad} of ${n} FAILED` : `web build: all ${n} passed (first visit ${Math.round(first / 1000)} KB, ${without} dangers with the cleaning off, 0 with it)`);
  process.exitCode = bad ? 1 : 0;
})();
