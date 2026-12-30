#!/usr/bin/env node
// build-test.js: the built website: every live address is there, no address leads nowhere, the
// headers, the mail field and the share pictures. No browser.
const fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto");
const { build } = require("../build.js"), { checkSite } = require("../check.js"), { headersFor, serve } = require("../../web/test/serve.js");

let n = 0, bad = 0;
function check(name, ok, note) { n++; if (!ok) bad++; if (!ok || process.env.VERBOSE) console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok || note === undefined ? "" : ": " + note}`); }

const root = path.join(__dirname, "..", ".."), out = fs.mkdtempSync(path.join(os.tmpdir(), "sd-site-"));
process.on("exit", () => fs.rmSync(out, { recursive: true, force: true }));
fs.writeFileSync(path.join(out, "old.html"), "from an older build");
build(out);
const files = fs.readdirSync(out, { recursive: true }).filter((f) => fs.statSync(path.join(out, f)).isFile());
const read = (f) => fs.readFileSync(path.join(out, f), "utf8"), all = (s, re) => [...s.matchAll(re)].map((m) => m[1]);
// The file behind an address of the site. Cloudflare serves 404.html for an address that is not there.
const fileOf = (address) => { const f = decodeURIComponent(address.replace(/[?#].*/, "")).slice(1); return f === "" || f.endsWith("/") ? f + "index.html" : f; };

// ---- Every address the live site answered on 2026-12-30. People, the apps and the App Store hold
// links to them: add a line for a new page, and take one off only with a maintainer's yes ----
const LIVE = `/ /support/ /contribute/ /privacy/ /read/ /404.html /robots.txt /sitemap.xml /site.css
  /img/appstore.svg /img/blurred.webp /img/favicon.png /img/finder.webp /img/hacker-bar.webp /img/hidden-bar.webp /img/mini-host.webp
  /img/og.jpg /img/panel-magazine.webp /img/preview.webp /img/read.jpg /img/spacedown.webp
  /read/app.js /read/document.js /read/engine.js /read/icon.png /read/licenses.txt /read/manifest.webmanifest /read/page.css
  /read/pele.js /read/shell.css /read/sw.js /read/touch-icon.png /read/worker.js
  ${["mono", "mono-italic", "quattro", "quattro-italic"].flatMap((f) => ["ext", "latin", "vi"].map((part) => `/read/fonts/${f}-${part}.woff2`)).join(" ")}
  ${["AMS-Regular", "Caligraphic-Bold", "Caligraphic-Regular", "Fraktur-Bold", "Fraktur-Regular", "Main-Bold", "Main-BoldItalic", "Main-Italic", "Main-Regular",
    "Math-BoldItalic", "Math-Italic", "SansSerif-Bold", "SansSerif-Italic", "SansSerif-Regular", "Script-Regular", "Size1-Regular", "Size2-Regular", "Size3-Regular",
    "Size4-Regular", "Typewriter-Regular"].map((f) => `/read/katex/KaTeX_${f}.woff2`).join(" ")}`.split(/\s+/);
for (const a of LIVE) check(`${a} is in the build`, files.includes(fileOf(a)));
check("nothing of an older build stays", !files.includes("old.html"));

// ---- Links, from the pages, the app and the App Store listing ----
const pages = files.filter((f) => f.endsWith(".html") && !f.startsWith("read/"));
const leads = (address) => files.includes(fileOf(address)) && (!address.includes("#") || read(fileOf(address)).includes(` id="${address.split("#")[1]}"`));
for (const f of pages) {
  const own = `/${f.replace(/index\.html$/, "")}`, lost = all(read(f), /\s(?:href|src|action)="([^"]*)"/g).filter((u) => !/^(https:|mailto:)/.test(u)).filter((u) => !leads(u.startsWith("#") ? own + u : u));
  check(`${f}: every link, picture and #place is there`, lost.length === 0, lost.join(" "));
}
for (const f of ["docs/app-store/metadata.json", "integrations/safari/SpacedownDrop/SpacedownDrop/PreviewHelp.swift", "README.md"]) {
  const named = all(fs.readFileSync(path.join(root, f), "utf8"), /https:\/\/spacedown\.console\.so([^\s"'`)\]>]*)/g);
  check(`${f}: every address of the site it names is in the build`, named.every((u) => leads(u || "/")), named.join(" "));
}

// ---- Headers: one value each, no script and no other host outside /read/ ----
const rules = read("_headers"), STRICT = "default-src 'none'; style-src 'self'; img-src 'self'; base-uri 'none'; form-action https://letters.console.so";
for (const f of files.filter((f) => f !== "_headers")) {
  const got = headersFor(rules, `/${f.replace(/index\.html$/, "")}`), policy = got["content-security-policy"], inRead = f.startsWith("read/");
  const right = inRead ? /^default-src 'none'; script-src 'self'/.test(policy) && !/letters|unsafe/.test(policy) : policy === STRICT;
  if (!right || got["x-content-type-options"] !== "nosniff" || got["referrer-policy"] !== (inRead ? "no-referrer" : "strict-origin-when-cross-origin")) check(`${f}: its headers`, false, JSON.stringify(got));
}
check("pictures are kept for a day", headersFor(rules, "/img/og.jpg")["cache-control"] === "public, max-age=86400");
for (const f of pages) {
  const html = read(f);
  check(`${f}: no script, no inline style, nothing from another host`, !/<script|<style|\sstyle\s*=|\son\w+\s*=|javascript:/i.test(html) && all(html, /(?:\ssrc|<link rel="(?:icon|stylesheet)" href)="([^"]*)"/g).every((u) => /^\/(?!\/)/.test(u)));
  check(`${f}: Cloudflare leaves the mail links alone`, !/mailto:|\w@\w/.test(html.replace(/<!--email_off-->.*?<!--\/email_off-->/g, "")));
}
check("site.css loads nothing", !/@import|url\(|https?:/i.test(read("site.css")));

// ---- The mail field: only on the home page, and the list knows this site by its host name ----
const home = read("index.html");
check("only the home page has a form", pages.filter((f) => read(f).includes("<form")).join() === "index.html");
check("the mail field sends what the list expects", home.includes('<form class="card tell" method="post" action="https://letters.console.so/join">') && home.includes('<input type="hidden" name="site" value="spacedown.console.so">') &&
  home.includes('<input name="leave_empty" tabindex="-1" autocomplete="off">') && /<input id="tell-mail" type="email" name="mail" [^>]*required><button>/.test(home));

// ---- The home page on a Mac and on a phone ----
check("a phone cannot install a Mac app: its button opens /read/, and a line below mails the link", home.includes('<a class="button slim" href="/read/">Read a Markdown file</a>') &&
  new URL((/href="(mailto:[^"]+)"/.exec(home) || [])[1]?.replace(/&amp;/g, "&") || "mailto:").searchParams.get("body") === "https://spacedown.console.so/");
check("it says which macOS it needs, on both, and names no kind of Mac: it runs on all", all(home, /(Needs macOS 13 or later\.)/g).length === 2 && pages.every((f) => !/Apple silicon|Intel/.test(read(f).replace(/<h2>More small Mac apps[\s\S]*/, ""))));
const shots = [...home.matchAll(/<img class="(before|after)" src="\/([^"]+)" alt="[^"]+" width="(\d+)" height="(\d+)">/g)];
check("the two pictures of the space key have one size and are small", shots.length === 2 && shots[0][3] === shots[1][3] && shots[0][4] === shots[1][4] && shots.reduce((sum, m) => sum + fs.statSync(path.join(out, m[2])).size, 0) < 250000);
check("the space key: the box stands before the pictures it switches, and the key is its label", /<input type="checkbox" id="space"[^>]*>\s*<div class="desk">[\s\S]*<label for="space"/.test(home) && home.indexOf('<p class="cap ') > home.indexOf('<div class="desk">'));

const privacy = read("privacy/index.html");
check("the privacy page tells about the mail list", /<h2>The mail list<\/h2>.*https:\/\/letters\.console\.so\/privacy/.test(privacy));
check("the privacy page has the sentence the Chrome Web Store asks for", privacy.includes("follows the Chrome Web Store User Data Policy, including the Limited Use requirements."));

// ---- What search engines and other sites show ----
const ORIGIN = "https://spacedown.console.so";
for (const f of [...pages, "read/index.html"]) {
  const html = read(f), jpg = f.startsWith("read/") ? "img/read.jpg" : "img/og.jpg", bytes = fs.readFileSync(path.join(out, jpg));
  const mark = crypto.createHash("md5").update(bytes).digest("hex").slice(0, 8);
  check(`${f}: one picture to share, with the mark of its content, under the 600 KB of WhatsApp`, all(html, /<meta property="og:image" content="([^"]*)">/g).join() === `${ORIGIN}/${jpg}?v=${mark}` && bytes.length < 600000);
  check(`${f}: its own address`, all(html, /<meta property="og:url" content="([^"]*)">/g).join() === `${ORIGIN}/${f.replace(/(index)?\.html$/, "")}`);
}
check("every page has a title of its own", new Set(pages.map((f) => all(read(f), /<title>(.+?)<\/title>/g)[0])).size === pages.length);
check("the sitemap lists every page but the 404", all(read("sitemap.xml"), /<loc>([^<]+)<\/loc>/g).sort().join() === pages.filter((f) => f !== "404.html").map((f) => all(read(f), /<link rel="canonical" href="([^"]+)">/g)[0]).sort().join());

// ---- live.js, which the deploy asks whether its version went live ----
const { against, settle } = require("../deploy/live.js"), version = (id, commit) => ({ id: id + "-0000", deployment_trigger: { metadata: { commit_hash: commit } } });
check("live.js: a newer version from this commit is right", against(version("bbbbbbbb", "c1"), "aaaaaaaa", "c1") === "");
check("live.js: the old version still live is wrong, from this commit too", /^nothing went live: aaaaaaaa/.test(against(version("aaaaaaaa", "c0"), "aaaaaaaa", "c1")) && /^nothing went live/.test(against(version("aaaaaaaa", "c1"), "aaaaaaaa", "c1")));
check("live.js: a version from another commit, or from none, is wrong", /something else deployed/.test(against(version("bbbbbbbb", "c2"), "aaaaaaaa", "c1")) && /something else deployed/.test(against({ id: "bbbbbbbb-0000" }, "aaaaaaaa", "c1")));

// ---- check.js, which the deploy runs against the live site: here against a server on this machine ----
(async () => {
  // Cloudflare as a list of answers: null is a lost one.
  const cloudflare = (...answers) => { const c = { asked: 0, ask: async () => { const a = answers[Math.min(c.asked++, answers.length - 1)]; if (!a) throw new Error("fetch failed"); return a; } }; return c; };
  const settled = (c) => settle(c.ask, (v) => against(v, "aaaaaaaa", "c1"), { pause: 0 }), old = version("aaaaaaaa", "c0"), fresh = version("bbbbbbbb", "c1");
  const lost = cloudflare(null, old, null, fresh), good = await settled(lost);
  check("live.js: lost answers do not turn a good run red", good.wrong === "" && good.live === fresh && lost.asked === 4, good.wrong);
  const silent = cloudflare(null), none = await settled(silent);
  check("live.js: with no answer at all it stops after 6 tries, red, and does not say that nothing went live", silent.asked === 6 && /^Cloudflare did not say what is live/.test(none.wrong), none.wrong);
  const same = cloudflare(old), stays = await settled(same);
  check("live.js: an old version that stays is red after 6 tries", same.asked === 6 && /^nothing went live/.test(stays.wrong), stays.wrong);

  const s = await serve(out), look = async () => (await checkSite(s.url, out, { tries: 1 })).wrong;
  const right = await look();
  check("check.js: the build as it is served is right", right.length === 0, right.join("; "));
  // The server sends this build. The one it is compared with is another: one page and one header differ.
  const other = fs.mkdtempSync(path.join(os.tmpdir(), "sd-site-other-"));
  fs.cpSync(out, other, { recursive: true });
  fs.appendFileSync(path.join(other, "support/index.html"), "<!-- newer -->");
  fs.writeFileSync(path.join(other, "new.txt"), "a file the server does not have");
  fs.writeFileSync(path.join(other, "_headers"), rules.replace("trusted-types sd", "trusted-types other"));
  const found = (await checkSite(s.url, other, { tries: 1 })).wrong;
  fs.rmSync(other, { recursive: true, force: true });
  check("check.js: it finds an old page, a missing file and a wrong policy", ["/support/: another content", "/new.txt: status 404", "/read/: content-security-policy is"].every((w) => found.some((f) => f.startsWith(w))), found.slice(0, 5).join("; "));
  s.close();
  const gone = (await checkSite(s.url, out, { tries: 1 })).wrong;
  check("check.js: a server that does not answer is wrong", gone.length === files.length, gone[0]);

  console.log(bad ? `site build: ${bad} of ${n} failed` : `site build: all ${n} passed`);
  process.exit(bad ? 1 : 0);
})();
