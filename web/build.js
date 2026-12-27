#!/usr/bin/env node
// build.js: writes the web page as a folder of static files. Needs node and nothing else.
//
//   node web/build.js [out]      default out: web/dist
//
//   <out>/read/       the page. Every address in it is relative, so the folder works anywhere
//   <out>/_headers    its header block for Cloudflare, for the address /read/
//
// The engine and the look come from integrations/safari/quick-look/Resources: there is no second
// copy here. web/look-temporary/ stands in for the two looks of 1.6 until that stylesheet has a
// theme "magazine"; from then on the build leaves the folder alone and it can go.
const fs = require("fs"), path = require("path");
const { execFileSync } = require("child_process");

const ROOT = path.join(__dirname, ".."), CORE = "integrations/safari/quick-look/Resources/";
const REPO = "https://github.com/consolelabs/spacedown";
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");

// The policy of the page and of its worker. No inline script or style, no eval, no other host.
const PAGE_POLICY = "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self'; font-src 'self'; " +
  "img-src 'self' blob: data:; form-action 'none'; base-uri 'none'; frame-ancestors 'none'; " +
  "require-trusted-types-for 'script'; trusted-types sd";
const WORKER_POLICY = "default-src 'none'; script-src 'self'";

// The rest of the site forbids every script with a policy of its own. Two policies would both
// count, so each block first takes off (!) what an earlier block set.
function headers(at) {
  return `${at}*
  ! Content-Security-Policy
  Content-Security-Policy: ${PAGE_POLICY}
  ! X-Content-Type-Options
  X-Content-Type-Options: nosniff
  ! Referrer-Policy
  Referrer-Policy: no-referrer
${at}worker.js
  ! Content-Security-Policy
  Content-Security-Policy: ${WORKER_POLICY}
`;
}

function engine() {
  return read(CORE + "load-order.txt").trim().split("\n").map((file) => read(CORE + file)).join("\n;\n");
}

// The parts of the fonts carry another name than the originals (web/fonts/make.py).
const ownFonts = (css) => css.replace(/iA Writer (Quattro|Mono) V/g, "Spacedown $1");

function fontFaces() {
  const ranges = JSON.parse(read("web/fonts/ranges.json")), faces = [];
  for (const [family, style, file] of [["Quattro", "normal", "quattro"], ["Quattro", "italic", "quattro-italic"], ["Mono", "normal", "mono"], ["Mono", "italic", "mono-italic"]]) {
    for (const part of Object.keys(ranges)) {
      faces.push(`@font-face { font-family: "Spacedown ${family}"; font-style: ${style}; font-weight: 100 900; font-display: swap; src: url(fonts/${file}-${part}.woff2) format("woff2"); unicode-range: ${ranges[part]}; }`);
    }
  }
  return faces.join("\n");
}

function pageCss(temporary) {
  const katex = read(CORE + "katex.min.css")
    .replace(/,\s*url\(fonts\/[^)]*\.(woff|ttf)\)\s*format\("[a-z]+"\)/g, "").replace(/url\(fonts\//g, "url(katex/");
  const base = [...read("assets/vscode-preview-head.html").matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n");
  let settings = read(CORE + "ql-settings.css");
  if (temporary) settings = settings.replace(':root[data-sd-theme="ia"] {', ':root:is([data-sd-theme="ia"], [data-sd-theme="magazine"]) {');
  const sheets = ["body { margin: 0; padding: 16px 22px; }", katex, base, read(CORE + "hljs-theme.css"), fontFaces(), read(CORE + "ql-reading.css"), settings];
  if (temporary) sheets.push(read("web/look-temporary/base.css"));
  return ownFonts(sheets.join("\n"));
}

function licenses() {
  let commit = "";
  try { commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch (e) { /* not a clone */ }
  const parts = [
    ["Spacedown: index.html, app.js, document.js, worker.js, shell.css and its parts of engine.js and page.css",
      `Copyright (c) 2026 Console Labs. AGPL-3.0-only, the full text is at the end.\nThe source of this page: ${REPO}${commit ? "/tree/" + commit : ""}\nHow to build it: web/README.md there.`],
    ["marked 12.0.2, in engine.js. https://github.com/markedjs/marked", read("web/licenses/marked.txt")],
    ["KaTeX 0.19.0, in engine.js, page.css and katex/. https://github.com/KaTeX/KaTeX", read("assets/katex/LICENSE")],
    ["highlight.js 11.11.1, in engine.js and page.css. https://github.com/highlightjs/highlight.js", read("web/licenses/highlight.txt")],
    ["Pele 1.13.0, pele.js. https://github.com/obsidianmd/pele", read("assets/pele-LICENSE")],
    ["The Markdown stylesheet of VS Code, in page.css. https://github.com/microsoft/vscode", read("web/licenses/vscode.txt")],
    ["Spacedown Quattro and Spacedown Mono, fonts/. They are parts of iA Writer Quattro V and iA Writer Mono V, https://github.com/iaolo/iA-Fonts, cut and renamed by web/fonts/make.py, under the same license", read("assets/fonts/ia/LICENSE.md")],
    ["GNU Affero General Public License, version 3", read("LICENSE")],
  ];
  return "The licenses of everything the page of Spacedown loads.\n\n" +
    parts.map(([title, text]) => `${"=".repeat(78)}\n${title}\n${"=".repeat(78)}\n\n${text.trim()}\n`).join("\n");
}

function build(out, at = "/read/") {
  const dir = path.join(out, "read");
  fs.rmSync(dir, { recursive: true, force: true });
  for (const d of ["fonts", "katex"]) fs.mkdirSync(path.join(dir, d), { recursive: true });
  const write = (file, text) => fs.writeFileSync(path.join(dir, file), text);
  const temporary = !read(CORE + "ql-settings.css").includes('[data-sd-theme="magazine"]');

  write("engine.js", engine());
  write("pele.js", read(CORE + "pele.global.js"));
  write("page.css", pageCss(temporary));
  for (const file of ["app.js", "document.js", "worker.js", "shell.css"]) write(file, read("web/src/" + file));
  let links = '<link rel="stylesheet" href="page.css">\n';
  if (temporary) {
    for (const [look, file] of [["ia", "a.css"], ["magazine", "c.css"]]) {
      write(`look-${look}.css`, read("web/look-temporary/" + file));
      links += `<link rel="stylesheet" href="look-${look}.css" data-look="${look}">\n`;
    }
  }
  write("index.html", read("web/src/index.html").replace("<!-- styles -->", links + '<link rel="stylesheet" href="shell.css">'));
  write("licenses.txt", licenses());
  for (const [from, to] of [["web/fonts", "fonts"], ["assets/katex/fonts", "katex"]]) {
    for (const file of fs.readdirSync(path.join(ROOT, from))) {
      if (file.endsWith(".woff2")) fs.copyFileSync(path.join(ROOT, from, file), path.join(dir, to, file));
    }
  }
  fs.writeFileSync(path.join(out, "_headers"), headers(at));
  return { dir, temporary };
}

module.exports = { build, headers, PAGE_POLICY, WORKER_POLICY };

if (require.main === module) {
  const made = build(path.resolve(process.argv[2] || path.join(__dirname, "dist")));
  console.log(`web: ${made.dir}${made.temporary ? " (looks from web/look-temporary)" : ""}`);
}
