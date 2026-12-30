// serve.js: the built page on this machine, with the headers the live site will give it.
//
//   node web/test/serve.js <out> [port]     look at the page yourself, or at the whole website: site/dist
//
// The address says which walls stand, so a test can take one down without a switch in the page:
//   /read/        all of them        /raw/read/    the cleaning is off
//   /bare/read/   no policy          /none/read/   neither
//   /small/read/  all of them, and a page of 300 000 letters is too large already, not one of 30 million
// A number before /read/ names a visitor, so a test can tell who asked for what.
// A second port plays "another host". Every request it gets is a leak.
const fs = require("fs"), http = require("http"), path = require("path");

const TYPES = { html: "text/html; charset=utf-8", css: "text/css", js: "text/javascript; charset=utf-8", txt: "text/plain; charset=utf-8", woff2: "font/woff2", png: "image/png", jpg: "image/jpeg", webp: "image/webp", svg: "image/svg+xml", xml: "application/xml", webmanifest: "application/manifest+json" };
// The live site forbids scripts on every page with this block, and /read/ comes after it.
const SITE = `/*
  Content-Security-Policy: default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
`;
// What a page without the cleaning would show: the HTML as marked makes it.
const RAW = `
self.onmessage = function (m) { self.postMessage({ id: m.data.id, body: marked.parse(m.data.text), css: "" }); };`;

// The rules of a Cloudflare _headers file: every block that fits counts, in order. "! Name" takes
// off what earlier blocks set, and a name that is set twice holds both values.
function headersFor(text, address) {
  const set = {};
  let fits = false;
  for (const line of text.split("\n")) {
    if (/^\//.test(line)) { const at = line.trim(); fits = at.endsWith("*") ? address.startsWith(at.slice(0, -1)) : address === at; }
    else if (fits && /^\s+! /.test(line)) delete set[line.trim().slice(2).toLowerCase()];
    else if (fits && line.trim()) {
      const [, name, value] = /^\s+([\w-]+): (.*)$/.exec(line), key = name.toLowerCase();
      set[key] = set[key] ? set[key] + ", " + value : value;
    }
  }
  return set;
}

async function serve(out, port) {
  // The build of the whole website (site/build.js) brings that block, and more than /read/.
  const own = fs.readFileSync(path.join(out, "_headers"), "utf8"), whole = own.startsWith("/*\n"), rules = whole ? own : SITE + own;
  const asked = [], leaks = [];
  const listen = (answer, at) => new Promise((ok) => { const s = http.createServer(answer).listen(at || 0, "127.0.0.1", () => ok(s)); });
  const site = await listen((q, a) => {
    const [, walls, visitor, address] = /^(?:\/(raw|bare|none|small))?(?:\/(\d+))?(\/.*)$/.exec(q.url.replace(/[?#].*/, "")) || [0, 0, 0, "/"], file = path.join(out, address.endsWith("/") ? address + "index.html" : address);
    asked.push({ id: visitor, url: address });
    if (!file.startsWith(path.join(out, whole ? "" : "read")) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { // as Cloudflare: the page 404.html, when the site has one
      a.writeHead(404, whole ? headersFor(rules, address) : {}); return a.end(whole ? fs.readFileSync(path.join(out, "404.html")) : "");
    }
    const headers = { ...headersFor(rules, address), "content-type": TYPES[path.extname(file).slice(1)] || "application/octet-stream",
      "cache-control": /\.(js|css)$/.test(address) ? "public, max-age=14400, must-revalidate" : "no-store" }; // as the live site: its zone keeps scripts for 4 hours
    if (whole) Object.assign(headers, headersFor(rules, address)); // the whole site is checked as uploaded, caching too
    if (walls === "bare" || walls === "none") delete headers["content-security-policy"];
    let body = fs.readFileSync(file);
    if ((walls === "raw" || walls === "none") && address.endsWith("/worker.js")) body += RAW;
    if (walls === "small" && address.endsWith("/worker.js")) {
      const text = String(body); body = text.replace("var LIMIT = 30e6;", "var LIMIT = 3e5;");
      if (body === text) { a.writeHead(500); return a.end(); } // the limit is gone, or another one
    }
    a.writeHead(200, headers); a.end(body);
  }, port);
  const other = await listen((q, a) => { leaks.push(q.url); a.writeHead(404); a.end(); });
  return { url: `http://127.0.0.1:${site.address().port}`, other: `http://127.0.0.1:${other.address().port}`, asked, leaks, close() { site.close(); other.close(); } };
}

module.exports = { serve, headersFor, SITE };
if (require.main === module) serve(path.resolve(process.argv[2] || path.join(__dirname, "..", "dist")), +process.argv[3] || 8000).then((s) => console.log(s.url + "/read/"));
