// test-outline.js: the outline of the preview (Resources/outline.js), rule by rule, without a
// DOM. What a click does is checked in a browser: docs/verification/outline-panel/browser-check.js.
// Run: node test-outline.js  ->  exit 0 + "outline: PASS".
const { loadCore } = require("./load-core");

let fail = 0;
function check(name, cond) {
  if (cond) { console.log("  ok: " + name); } else { console.error("  FAIL: " + name); fail++; }
}

const SD = loadCore().SD;
const DOC = "# Trip\n\nText.\n\n## Before we go\n\n### Bags\n\n#### Straps\n\n## The route\n";
const list = (page) => (/<nav class="sd-ol"[^>]*>([\s\S]*?)<\/nav>/.exec(page.chrome) || ["", ""])[1];
const links = (page) => [...list(page).matchAll(/<a class="([^"]*)" href="#([^"]*)">([\s\S]*?)<\/a>/g)]
  .map((m) => ({ cls: m[1], href: m[2], text: m[3] }));
const hasNone = (page) => !/sd-ol|sd-outline/.test(page.chrome + page.css + page.body) && !/id="sd-h-/.test(page.body);

const page = SD.render(DOC, {});
const items = links(page);

check("the Outline button stands left of X-ray",
  page.chrome.indexOf('for="sd-outline" title') > page.chrome.indexOf('class="sd-ql-toolbar"') &&
  page.chrome.indexOf(">Outline</label>") < page.chrome.indexOf('class="sd-xr-toggle"'));
check("the switch, the list and the cover are at body level, before the toolbar",
  /^<input type="checkbox" id="sd-outline" class="sd-switch" aria-label="Outline"><label class="sd-ol-away" for="sd-outline"[^>]*><\/label><nav /.test(page.chrome));
check("the list starts closed", !/id="sd-outline"[^>]*checked/.test(page.chrome) && /body>\.sd-ol-away,body>\.sd-ol\{display:none\}/.test(page.css));
check("the list holds headings of level 1 to 3 in order",
  JSON.stringify(items.map((i) => i.text)) === '["Trip","Before we go","Bags","The route"]');
check("deeper headings step in, only the title is bold",
  JSON.stringify(items.map((i) => i.cls)) === '["sd-ol-1 sd-ol-title","sd-ol-2","sd-ol-3","sd-ol-2"]');
check("every link has its heading in the body",
  items.every((i) => page.body.includes(' id="' + i.href + '"')));
check("a document that starts at level 2 has no empty step",
  links(SD.render("## A\n\n### B\n\n## C", {})).map((i) => i.cls).join() === "sd-ol-1,sd-ol-2,sd-ol-1");

check("two headings: no button, no list, no ids", hasNone(SD.render("# A\n\n## B\n\n#### C\n\n#### D", {})));
check("a heading with no words does not count", hasNone(SD.render("# A\n\n## B\n\n## ![](x.png)", {})));
check("three headings are enough", links(SD.render("# A\n\n## B\n\n## C", {})).length === 3);
check("headings inside code are not headings", hasNone(SD.render("```\n# A\n## B\n## C\n```", {})));

check("turned off: the page is the page without the plug-in", (() => {
  const bare = loadCore();
  bare.SD.register({ id: "outline" });
  const off = SD.render(DOC, { outlineInPreview: false }), none = bare.SD.render(DOC, { outlineInPreview: false });
  return hasNone(off) && ["body", "css", "chrome", "top", "attrs"].every((k) => off[k] === none[k]);
})());
check("the browser page keeps its own outline only", hasNone(SD.render(DOC, { surface: "cli" })));
check("a bare body gets nothing added", hasNone(SD.render(DOC, {}, { bodyOnly: true })));
check("one render leaves nothing for the next", (() => { SD.render(DOC, {}); return hasNone(SD.render("Text.", {})); })());

const odd = SD.render("# A <b>&amp;</b> `<i>`\n\n## Đi chợ\n\n## 100% \"sure\"\n\n## Same\n\n## Same", {});
check("a heading is shown as text, never as HTML", links(odd)[0].text === "A &amp; &lt;i&gt;" && !/<(b|i)>/.test(list(odd)));
check("same words get their own link", new Set(links(odd).map((i) => i.href)).size === 5);
const own = SD.render('<h2 id="50%25 &quot;x">One</h2>\n\n## Two\n\n## Three', {});
check("an id of the document cannot leave the link", links(own).length === 3 &&
  links(own)[0].href === "50%2525 &quot;x");

const taken = SD.render('<h1 id="sd-outline">One</h1>\n\n<h2 class="a" id=sd-xray>Two</h2>\n\n<h2 id=\'sd-present\'>Three</h2>\n\n<h2 id="sd-present-2">Four</h2>', {});
check("a heading with the id of one of our controls gets another, and its link", links(taken).map((i) => i.href).join() === "sd-h-one,sd-h-two,sd-h-three,sd-h-four" &&
  links(taken).every((i) => taken.body.split(' id="' + i.href + '"').length === 2) && !/id=.?sd-(outline|xray|present)/.test(taken.body));
check("a list a document writes does not open as ours", page.css.split("\n").filter((rule) => /\.sd-ol(-away)?[ {]/.test(rule))
  .every((rule) => /^(@media print\{)?body>/.test(rule)));

check("neither button nor list is printed",
  /@media print\{body>#sd-outline:checked ~ \.sd-ol-away,body>#sd-outline:checked ~ \.sd-ol\{display:none\}\}/.test(page.css) &&
  /@media print\{\.sd-ql-toolbar,\.sd-switch\{display:none\}\}/.test(page.css));
check("no script and no address outside the page", !/<script|\son\w+=|https?:|url\(/i.test(page.chrome) &&
  !/https?:|url\(/i.test(/--sd-ol-ground[\s\S]*?@media print\{body>#sd-outline[^\n]*/.exec(page.css)[0]));
// Links to a heading, written with the name GitHub or our browser page gives it.
const JUMPS = "# Trip & more\n\n[a](#trip--more) [b](#Trip-more) [c](#the-r%C3%BAta) [d](#same-1) [e](#nowhere) [f](#mine) " +
  "[g](https://x.test/#same) [h](#100-sure) [i](#v1.2) [j](#deep)\n\n" +
  "## The Rúta\n\n## Same\n\n## Same\n\n## 100% \"sure\"\n\n## v1.2\n\n#### Deep\n\n<p id=\"mine\">x</p>\n\n## Mine\n";
const goes = (body) => { const at = {}; for (const m of body.matchAll(/<a href="([^"]*)">([a-z])<\/a>/g)) at[m[2]] = m[1]; return at; };
const jump = SD.render(JUMPS, {}), to = goes(jump.body);
const target = (letter) => (new RegExp('<h\\d id="' + (to[letter] || "").slice(1) + '">([^<]*)<').exec(jump.body) || [])[1];
check("a link to a heading finds it: the name GitHub gives", target("a") === "Trip &amp; more" && target("c") === "The Rúta" &&
  target("h") === "100% &quot;sure&quot;" && target("j") === "Deep");
check("a link to a heading finds it: the name our browser page gives", target("b") === "Trip &amp; more" && target("i") === "v1.2");
check("the second heading with the same words is -1", target("d") === "Same" && jump.body.indexOf('id="' + to.d.slice(1) + '"') > jump.body.indexOf(">Same<") + 1);
check("a link to nothing, to another page or to an id of the document stays as written",
  to.e === "#nowhere" && to.g === "https://x.test/#same" && to.f === "#mine");
check("a short document has no outline, but its links work", (() => {
  const p = SD.render("# A\n\n[x](#b)\n\n## B", {});
  return goes(p.body).x === "#sd-h-b" && p.body.includes('<h2 id="sd-h-b">') && !/sd-ol|sd-outline/.test(p.chrome + p.css) && /scroll-margin-top/.test(p.css);
})());
check("a link in code or in a title is text", (() => {
  const p = SD.render('# B\n\n`<a href="#b">`\n\n<p title=\'<a href="#b">\'>t</p>', {});
  return !/sd-h-/.test(p.body);
})());
check("turned off: a document with links is the page without the plug-in", (() => {
  const bare = loadCore();
  bare.SD.register({ id: "outline" });
  const off = { outlineInPreview: false };
  return SD.render(JUMPS, off).body === bare.SD.render(JUMPS, off).body;
})());
check("the browser page and a bare body keep the link as written", ["surface", ""].every((k) =>
  goes(SD.render(JUMPS, k ? { surface: "cli" } : {}, k ? undefined : { bodyOnly: true }).body).a === "#trip--more"));

check("no hook failed", SD.errors.length === 0);

if (fail) { console.error("\noutline: " + fail + " FAILED"); process.exit(1); }
console.log("\noutline: PASS");
