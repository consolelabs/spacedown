#!/usr/bin/env node
// build.js: writes the browser extension as a folder. Needs node and nothing else.
//
//   node web/extension/build.js [out] [--safari]      default out: web/extension/dist
//
// Load it by hand: chrome://extensions, Developer mode, "Load unpacked", this folder.
// With --safari it writes a Safari MV3 manifest without minimum_chrome_version and without
// importScripts in background.js or worker.js.
// Engine, look, fonts and the open document are those of the web page: web/build.js makes them
// first and this file takes them from there. Defuddle is vendored, unchanged, with its hash below.
const fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto");
const web = require("../build.js");
const scope = require("./src/scope.js");

const SRC = path.join(__dirname, "src"), VENDOR = path.join(__dirname, "vendor");
// vendor/defuddle.js is dist/index.full.js of defuddle 0.19.13 from registry.npmjs.org. The package has
// sha512-BMrCxWUmHge6o8ZBKRDTFxXNSfGDiWiV2rzJLh9vVMJnDExzCvLzaSrSH1mwa/sZZtCBa3Z+jccCXNblj3qnCg==
// and this is the hash of the file:
const DEFUDDLE = "sha512-xrI+rUx3ilwcuyZMP73Pxl0+sDyb8qWU6DWnMA91MumCkriMNuxcg0/uYP2fZ1w75MwEeBRLbN/YkSjoVsFnMg==";

const SHELL = `<button class="sd-w-strip" type="button" aria-label="Reading controls" aria-expanded="false">
  <span class="sd-w-pct">0%</span><span class="sd-w-sep" aria-hidden="true"> \u00b7 </span><span class="sd-w-eta">0 min</span><span class="sd-w-sep sd-w-sec-sep" aria-hidden="true" hidden> \u00b7 </span><span class="sd-w-sec" hidden></span>
</button>
<nav class="sd-w-nav" aria-label="Reading controls">
  <span class="sd-w-tools">
    <button class="sd-w-look" type="button" data-to="ia" aria-label="Quattro" title="Quattro">Aa</button>
    <button class="sd-w-look" type="button" data-to="magazine" aria-label="Magazine" title="Magazine">Aa</button>
    <button class="sd-w-look" type="button" data-to="eink-paper" aria-label="Paper" title="Paper">Aa</button>
    <button class="sd-w-look" type="button" data-to="eink" aria-label="E-ink" title="E-ink">Aa</button>
    <span class="sd-w-div" aria-hidden="true"></span>
    <button class="sd-w-size" type="button" data-do="smaller" aria-label="Smaller text">A-</button>
    <button class="sd-w-size" type="button" data-do="larger" aria-label="Larger text">A+</button>
    <span class="sd-w-div" aria-hidden="true"></span>
    <button class="sd-w-appear" type="button" data-do="appearance" aria-label="Appearance: System">System</button>
    <button class="sd-w-toc-btn" type="button" data-do="toc" aria-label="Table of contents" aria-expanded="false">TOC</button>
    <span class="sd-w-div" aria-hidden="true"></span>
    <button type="button" data-do="save">Save .md</button>
    <button type="button" data-do="back">Original</button>
  </span>
</nav>
<nav class="sd-w-toc" aria-label="Table of contents" hidden></nav>
<div class="sd-w-say" role="status"><h1></h1><p></p><button type="button" data-do="back">Back to the original</button></div>
<p class="sd-w-by"></p>
<input id="sd-present" type="checkbox" hidden>
<footer class="sd-w-end"></footer>`;

const CHROME_SW_FOOTER = `\nif (typeof importScripts === "function") {
  if (typeof self.onmessage !== "function") importScripts("worker.js");
  self.addEventListener("install", () => { if (!self.pele) importScripts("pele.js"); });
}\n`;

// The font faces of the stylesheet as a list: page.js loads them, since a shadow tree cannot.
function fontList(css) {
  return [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].filter(([, face]) => /url\(/.test(face)).map(([, face]) => {
    const get = (name) => (new RegExp(`(?:^|[;{\\s])${name}:\\s*([^;]+)`).exec(face) || [])[1];
    const range = get("unicode-range") || "U+0-10FFFF";
    return {
      family: get("font-family").replace(/["']/g, "").trim(), style: get("font-style") || "normal", weight: get("font-weight") || "400",
      file: /url\(([^)]+)\)/.exec(face)[1].replace(/["']/g, ""), range,
      // The same range as a part of a pattern: "U+0-FF, U+131" is "\u{0}-\u{FF}\u{131}".
      letters: range.split(",").map((r) => r.trim().slice(2).split("-").map((h) => `\\u{${h}}`).join("-")).join(""),
    };
  });
}

function safariManifest(source) {
  const m = JSON.parse(source);
  delete m.minimum_chrome_version;
  m.background = { scripts: ["engine.js", "worker.js", "background.js"], persistent: false };
  return JSON.stringify(m, null, 2) + "\n";
}

function stripImportScripts(source) {
  const out = source
    .replace(/^if \(!self\.SD && typeof importScripts === "function"\) importScripts\("engine\.js"\);\n?/m, "")
    .replace(/^\s*if \(!self\.pele && typeof importScripts === "function"\) importScripts\("pele\.js"\);\n?/m, "");
  if (/importScripts/.test(out)) throw new Error("worker.js still contains importScripts after Safari transform");
  return out;
}

function build(out, { safari = false } = {}) {
  const defuddle = fs.readFileSync(path.join(VENDOR, "defuddle.js"));
  if ("sha512-" + crypto.createHash("sha512").update(defuddle).digest("base64") !== DEFUDDLE) throw new Error("vendor/defuddle.js is not the pinned file");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sd-ext-"));
  try {
    const { dir } = web.build(tmp, undefined, { marks: false }), read = (file) => fs.readFileSync(path.join(dir, file), "utf8");
    fs.rmSync(out, { recursive: true, force: true });
    fs.mkdirSync(out, { recursive: true });
    const write = (file, text) => fs.writeFileSync(path.join(out, file), text);
    for (const file of ["engine.js", "pele.js", "document.js"]) write(file, read(file));
    write("worker.js", safari ? stripImportScripts(read("worker.js")) : read("worker.js"));
    for (const folder of ["fonts", "katex"]) fs.cpSync(path.join(dir, folder), path.join(out, folder), { recursive: true });
    fs.cpSync(path.join(__dirname, "icons"), path.join(out, "icons"), { recursive: true });
    for (const file of ["wall.js", "article.js", "page.js", "around.css", "say.html", "say.css", "say.js"]) fs.copyFileSync(path.join(SRC, file), path.join(out, file));
    const background = fs.readFileSync(path.join(SRC, "background.js"), "utf8");
    write("background.js", safari ? background : background + CHROME_SW_FOOTER);
    const manifest = fs.readFileSync(path.join(__dirname, "manifest.json"), "utf8");
    write("manifest.json", safari ? safariManifest(manifest) : manifest);
    write("defuddle.js", defuddle);

    const page = read("page.css");
    const style = { page: scope(page), around: scope(read("shell.css") + fs.readFileSync(path.join(SRC, "shell.css"), "utf8")), shell: SHELL, fonts: fontList(page) };
    write("style.js", `${fs.readFileSync(path.join(SRC, "scope.js"), "utf8")}\nself.SPACEDOWN_STYLE = ${JSON.stringify(style)};\n`);
    const line = "=".repeat(78);
    write("licenses.txt", read("licenses.txt")
      .replace("everything the page of Spacedown loads", "everything in this extension")
      .replace("index.html, app.js, document.js, worker.js, sw.js, manifest.webmanifest, shell.css and its parts of engine.js and page.css", "every file of this extension that is not named below")
      .replace("web/README.md there", "node web/extension/build.js there").replace(/page\.css/g, "style.js") +
      `\n${line}\ndefuddle.js: Defuddle, and what it is built from. https://github.com/kepano/defuddle\n${line}\n\n` + fs.readFileSync(path.join(VENDOR, "licenses.txt"), "utf8").replace(/ +private-data: allow .*$/gm, ""));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return out;
}

module.exports = { build, fontList, safariManifest };

if (require.main === module) {
  const args = process.argv.slice(2);
  const safari = args.includes("--safari");
  const target = args.find((a) => !a.startsWith("--"));
  console.log("extension" + (safari ? " (safari)" : "") + ": " + build(path.resolve(target || path.join(__dirname, "dist")), { safari }));
}
