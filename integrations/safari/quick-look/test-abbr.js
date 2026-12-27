// test-abbr.js: explained abbreviations (Resources/abbr.js), rule by rule.
// Run: node test-abbr.js  ->  "abbr: PASS".
"use strict";
const { loadCore } = require("./load-core");
const { timesPlain } = require("./time-core");

let fail = 0;
function check(name, cond, detail) {
  if (cond) { console.log("  ok: " + name); } else { console.error("  FAIL: " + name + (detail ? "\n       " + detail : "")); fail++; }
}
const core = loadCore(), SD = core.SD;
const show = (md, settings, facts) => SD.render(md, settings || {}, Object.assign({ now: 1e12 }, facts));
const marks = (md, settings, facts) => [...show(md, settings, facts).body.matchAll(/<abbr class="sd-ab" data-sd-m="([^"]*)"[^>]*>([^<]*)<\/abbr>/g)].map((m) => m[2] + "=" + m[1]).join("; ");
const same = (name, md, want, settings, facts) => { const got = marks(md, settings, facts); check(name, got === want, "got: " + got); };
const NAS = "Network attached storage (NAS) at home.\n\n";

// ---- Where a meaning comes from ----
same("words, then the letters in brackets", NAS + "The NAS hums.", "NAS=Network attached storage");
same("the letters, then the words", "NAS (network attached storage) at home.\n\nThe NAS hums.", "NAS=Network attached storage");
same("abbr with a title", '<abbr title="World Health Organization">WHO</abbr>.\n\nThe WHO says so.', "WHO=World Health Organization");
same("a line *[NAS]: ...", "The NAS hums.\n\n*[NAS]: network attached storage", "NAS=Network attached storage");
same("F4 a capital at the start, the rest as written", "Uses mutual TLS (mTLS).\n\nWith mTLS on.", "mTLS=Mutual TLS");
same("a meaning further down counts", "The NAS hums.\n\n" + NAS, "NAS=Network attached storage");
same("a heading can give a meaning", "# Network attached storage (NAS)\n\nThe NAS hums.", "NAS=Network attached storage");
same("letters inside a word, small words, X for Cross and Ex, W3C, one of many",
  "Hypertext Transfer Protocol (HTTP), Internet of Things (IoT), Cross-Site Scripting (XSS), Extensible Markup Language (XML), World Wide Web Consortium (W3C), virtual machines (VMs), PersistentVolumeClaim (PVC).\n\nHTTP, IoT, XSS, XML, W3C, VM, PVC.",
  "HTTP=Hypertext Transfer Protocol; IoT=Internet of Things; XSS=Cross-Site Scripting; XML=Extensible Markup Language; W3C=World Wide Web Consortium; VM=Virtual machines; PVC=PersistentVolumeClaim");
same("Vietnamese", "Ủy ban nhân dân (UBND) mở cửa lúc tám giờ.\n\nHỏi UBND.", "UBND=Ủy ban nhân dân");
same("Vietnamese in two parts for each letter", "Ủy ban nhân dân (UBND) mở cửa.\n\nHỏi UBND.".normalize("NFD"), "UBND=" + "Ủy ban nhân dân".normalize("NFD"));

// ---- No meaning, no mark ----
same("no built-in words", "The API and the CPU.", "");
same("letters that do not fit the words", "trí tuệ nhân tạo (AI) giúp đọc.\n\nHỏi AI.", "");
same("letters from the middle of words", "Smart mode (SAM) is on.\n\nUse SAM.", "");
same("half a word", "Activation-aware Weight Quantization (AWQ).\n\nUse AWQ.", "");
same("F11 two meanings", NAS + "The NAS hums.\n\nNational Academy of Sciences (NAS).\n\nThe NAS again.\n\nWorld Health Organization (WHO).\n\nThe WHO.", "WHO=World Health Organization");
same("the same meaning twice, in other clothes", NAS + "Network-Attached Storages (NAS).\n\nThe NAS hums.", "NAS=Network attached storage");

// ---- F2: where the line stands ----
same("one for each paragraph", NAS + "The NAS hums, the NAS blinks.\n\nThe NAS rests.", "NAS=Network attached storage; NAS=Network attached storage");
same("not where it is explained", NAS.trim() + " The NAS hums.", "");
same("not in headings, table headers, links, code, formulas and diagrams", NAS +
  "## NAS\n\n| NAS |\n|---|\n| x |\n\n[NAS](a.md), `NAS`, $NAS$\n\n```\nNAS\n```\n\n    NAS\n\n```mermaid\nflowchart LR\n  A[NAS] --> B\n```\n", "");
same("code gives no meaning, and a word in it gets no mark", "`Network attached storage (NAS)`\n\n    Network attached storage (NAS)\n\nThe NAS.\n\nWorld Health Organization (WHO).\n\n`WHO` and <kbd>WHO</kbd>", "");
same("in a cell, a list and a quote", NAS + "| a | b |\n|---|---|\n| x | NAS |\n\n- NAS\n\n> NAS", Array(3).fill("NAS=Network attached storage").join("; "));
same("not as a piece of a name, a path or an address", NAS + "NAS-4, x/NAS/y, NAS.md, NAS_HOST, @NAS, #NAS, NAS 4, XNAS.", "");
same("not in words that are all capitals", "Information technology (IT) helps.\n\nPLEASE DO IT NOW.", "");
same("front matter stays as it is", "---\ntitle: NAS\n---\n\n" + NAS, "");
const spaced = show(NAS + "Tom &amp; the NAS &lt;b&gt; hum.").body;
check("the text beside it is not changed", spaced.replace(/<\/?abbr[^>]*>/g, "") === show(NAS + "Tom &amp; the NAS &lt;b&gt; hum.", { explainWords: false }).body);
const hostile = show('<abbr title="a&quot; onclick=&quot;x&lt;b&gt;">QQ</abbr>.\n\nThe QQ.').body;
check("a hostile meaning stays text", /data-sd-m="A&quot; onclick=&quot;x&lt;b&gt;"/.test(hostile) && !/ onclick="/.test(hostile), hostile);
const cut = show("*[Eacute]: some thing\n*[NAS]: network attached storage\n\n&Eacute;cole &amp; NAS.").body;
check("an entity is never cut", cut.includes("&Eacute;cole &amp; ") && cut.includes(">NAS</abbr>."), cut);
same("a word with & before a semicolon", "Weights & Biases (W&B) draws.\n\nUse W&B; it draws.", "W&B=Weights &amp; Biases");
check("the page with line marks", marks(NAS + "The NAS hums.", {}, { name: "a.md" }) === "NAS=Network attached storage");

// ---- The look ----
const css = show(NAS + "The NAS hums.").css;
const rule = (sel) => { const at = css.indexOf(sel + "{"); return at < 0 ? "" : css.slice(at + sel.length + 1, css.indexOf("}", at)); };
check("F1 a dotted grey line, 1.5px, no colour of its own", /underline dotted var\(--sd-ab-line\);text-decoration-thickness:1\.5px/.test(rule(".sd-ab")) && !/(^|;)(color|font-weight):/.test(rule(".sd-ab")));
check("F3 after 0.25 s, within 0.12 s", css.includes("animation:sd-ab .12s .25s both"));
check("F5 above the line, held on both sides", /left:0;right:0;width:fit-content;margin:-\.45em auto 0;transform:translateY\(-100%\)/.test(rule(".sd-ab::after")));
check("F6 the box, light and dark", css.includes("--sd-ab-paper:#fff") && css.includes("--sd-ab-paper:#2c2c2e;--sd-ab-ink:#ececec") && rule(".sd-ab::after").includes("font:400 .86em/1.4 -apple-system"));
check("F7 no CSS anchors: they hang the preview on macOS 27.3.1", !/anchor-|position-area|position-try|anchor\(/.test(css));
check("F5 below the line only where the system can do it, else above", css.includes("@supports (animation-timeline:view()){") && !css.split("@supports (animation-timeline:view()){")[0].includes("view-timeline"));
check("F8 the box is there only while it shows, and no text of the page",
  !/content:/.test(rule(".sd-ab::after")) && /:is\(\.sd-ab:hover,\.sd-ab:focus-visible\)::after\{content:attr\(data-sd-m\)/.test(css) && rule(".sd-ab::after").includes("pointer-events:none"));
check("F10 not printed, not in Word", /@media print\{\.sd-ab\{text-decoration:none\}[^@]*content:none/.test(css) && marks(NAS + "The NAS hums.", {}, { bodyOnly: true }) === "");

// ---- F9: the keyboard, on the page only ----
const stops = (settings) => (show(NAS + "The NAS hums.\n\nThe NAS rests.\n\n## Two\n\nThe NAS again.", settings).body.match(/tabindex="0"/g) || []).length;
check("F9 one stop for each word and section on the page, none in the preview", stops({ surface: "cli" }) === 2 && stops() === 0);

// ---- The switch ----
const bare = loadCore().SD;
bare.register({ id: "abbr" });
const parts = (r) => JSON.stringify([r.body, r.css, r.chrome, r.top, r.attrs, r.height, r.memory]);
const doc = NAS + "The NAS hums.", at = { now: 1e12, modified: 9e11, name: "a.md" };
["quicklook", "cli"].forEach((surface) => check("B3 off, " + surface + ": the page without this plug-in, byte for byte",
  parts(SD.render(doc, { surface, explainWords: false }, at)) === parts(bare.render(doc, { surface }, at)) && parts(SD.render(doc, { surface }, at)) !== parts(bare.render(doc, { surface }, at))));
check("B4 no hit, no style", parts(SD.render("The API.", {}, at)) === parts(bare.render("The API.", {}, at)));

// ---- Mark what changed ----
const memory = JSON.parse(bare.render(doc, {}, at).memory);
check("nothing looks new because the marks came", !SD.render(doc, {}, Object.assign({}, at, { memory })).body.includes("data-sd-new=") &&
  SD.render(doc + "\n\nOne more line of words.", {}, Object.assign({}, at, { memory })).body.includes("data-sd-new="));

// ---- Time ----
const fill = (s) => s.repeat(Math.ceil(200000 / s.length));
[["brackets with letters that nearly fit", fill("aa aa aa aa aa aa aa aa aa aa aa aa (AAAAAAAAAAAA) ")], ["brackets that never close", fill("(NAS network ")],
  ["long words", fill("Aaaaaaaaaaaaaaaa ".repeat(16) + "(AAAAAAAAAAAA) ")]].forEach(([name, src]) => {
  const times = timesPlain(src, "");
  check("steady time: " + name + " (" + times + " times ordinary text)", times < 12);
});
// These grow slowly, so the text is long and the limit low.
const long = (s) => s.repeat(Math.ceil(500000 / s.length));
[["brackets with one end", long("(") + ")"], ["small brackets", long("(AB) ")], ["many words in a piece with an entity", "Network attached storage (NAS).\n\n" + "&amp; " + long("x/NAS ")]].forEach(([name, src]) => {
  const times = timesPlain(src, "");
  check("steady time, 0.5 MB: " + name + " (" + times + " times ordinary text)", times < 2.5);
});
check("no hook failed", SD.errors.length === 0, SD.errors.join("; "));
if (fail) { console.error("\nabbr: " + fail + " FAILED"); process.exit(1); }
console.log("\nabbr: PASS");
