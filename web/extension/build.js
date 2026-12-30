#!/usr/bin/env node
// build.js: writes the browser extension as a folder. Needs node and nothing else.
//
//   node web/extension/build.js [out]      default out: web/extension/dist
//
// Load it by hand: chrome://extensions, Developer mode, "Load unpacked", this folder.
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

const SHELL = `<nav class="sd-w-nav" aria-label="Look and page">
  <span class="sd-w-tools">
    <button class="sd-w-look" type="button" data-to="ia" aria-label="Quattro">Aa</button>
    <button class="sd-w-look" type="button" data-to="magazine" aria-label="Magazine">Aa</button>
    <button class="sd-w-look" type="button" data-to="eink" aria-label="E-ink">Aa</button>
    <button type="button" data-do="save">Save as .md</button>
    <button type="button" data-do="back">Original</button>
  </span>
  <button class="sd-w-dots" type="button" aria-label="Look and page" aria-expanded="false">\u2022\u2022\u2022</button>
</nav>
<div class="sd-w-say" role="status"><h1></h1><p></p><button type="button" data-do="back">Back to the original</button></div>
<p class="sd-w-by"></p>
<input id="sd-present" type="checkbox" hidden>
<footer class="sd-w-end"></footer>`;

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

function build(out) {
  const defuddle = fs.readFileSync(path.join(VENDOR, "defuddle.js"));
  if ("sha512-" + crypto.createHash("sha512").update(defuddle).digest("base64") !== DEFUDDLE) throw new Error("vendor/defuddle.js is not the pinned file");
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "sd-ext-"));
  try {
    const { dir } = web.build(tmp, undefined, { marks: false }), read = (file) => fs.readFileSync(path.join(dir, file), "utf8");
    fs.rmSync(out, { recursive: true, force: true });
    fs.mkdirSync(out, { recursive: true });
    const write = (file, text) => fs.writeFileSync(path.join(out, file), text);
    for (const file of ["engine.js", "pele.js", "worker.js", "document.js"]) write(file, read(file));
    for (const folder of ["fonts", "katex"]) fs.cpSync(path.join(dir, folder), path.join(out, folder), { recursive: true });
    fs.cpSync(path.join(__dirname, "icons"), path.join(out, "icons"), { recursive: true });
    for (const file of ["background.js", "wall.js", "article.js", "page.js", "around.css", "say.html", "say.css", "say.js"]) fs.copyFileSync(path.join(SRC, file), path.join(out, file));
    fs.copyFileSync(path.join(__dirname, "manifest.json"), path.join(out, "manifest.json"));
    write("defuddle.js", defuddle);

    const page = read("page.css");
    const style = { page: scope(page), around: scope(read("shell.css") + fs.readFileSync(path.join(SRC, "shell.css"), "utf8")), shell: SHELL, fonts: fontList(page) };
    write("style.js", `${fs.readFileSync(path.join(SRC, "scope.js"), "utf8")}\nself.SPACEDOWN_STYLE = ${JSON.stringify(style)};\n`);
    const line = "=".repeat(78);
    write("licenses.txt", read("licenses.txt")
      .replace("everything the page of Spacedown loads", "everything in this extension")
      .replace("index.html, app.js, document.js, worker.js, shell.css and its parts of engine.js and page.css", "every file of this extension that is not named below")
      .replace("web/README.md there", "node web/extension/build.js there").replace(/page\.css/g, "style.js") +
      `\n${line}\ndefuddle.js: Defuddle, and what it is built from. https://github.com/kepano/defuddle\n${line}\n\n` + fs.readFileSync(path.join(VENDOR, "licenses.txt"), "utf8").replace(/ +private-data: allow .*$/gm, ""));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return out;
}

module.exports = { build, fontList };

if (require.main === module) console.log("extension: " + build(path.resolve(process.argv[2] || path.join(__dirname, "dist"))));
