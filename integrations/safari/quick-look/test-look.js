// test-look.js: the look of the page, rule by rule, read in the style sheets and in the CSS of
// the plug-ins. How a page looks needs a test machine; the numbers behind it do not.
// Run: node test-look.js  ->  exit 0 + "look: PASS".
"use strict";
const fs = require("fs"), path = require("path");
const { loadCore } = require("./load-core");

let fail = 0;
function check(name, cond) {
  if (cond) { console.log("  ok: " + name); } else { console.error("  FAIL: " + name); fail++; }
}

const SD = loadCore().SD;
const file = (f) => fs.readFileSync(path.join(__dirname, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const reading = file("Resources/ql-reading.css"), settings = file("Resources/ql-settings.css");
const base = file("../../../assets/vscode-preview-head.html");

// The rules of a sheet: [selector, declarations, the @media around them].
function rules(css) {
  const out = [], open = [];
  let at = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === "{") { open.push(css.slice(at, i).trim()); at = i + 1; }
    if (css[i] !== "}") continue;
    const head = open.pop();
    if (!head.startsWith("@")) out.push([head, css.slice(at, i).trim(), open.join(" ")]);
    at = i + 1;
  }
  return out;
}
const sheet = rules(reading), themes = rules(settings);
const css = (list, selector, media = "") => list.filter((r) => r[0] === selector && r[2] === media).map((r) => r[1]).join(";");
const value = (text, name) => (new RegExp("(?:^|[;\\s])" + name + ":\\s*([^;]+)").exec(text) || [])[1];
const theme = (id) => css(themes, ':root[data-sd-theme="' + id + '"]');
const magazine = (rest, media) => css(themes, ':root[data-sd-theme="magazine"] ' + rest, media);
const em = (v) => parseFloat(v);
const PHONE = "@media screen and (max-width: 600px)", WIDE = "@media screen and (min-width: 760px)";
const root = css(sheet, ":root"), PRINT = "@media print";

// ---- Page ----
check("1 only the body has side padding: 2rem, and 22 px in a narrow window", value(css(sheet, "html"), "padding") === "0" &&
  value(css(sheet, "body"), "padding") === "var(--ql-above) 2rem var(--ql-below)" &&
  /padding-left: 22px; padding-right: 22px/.test(css(sheet, "body", PHONE)));
check("2 the text is at most 36.5rem wide, and 33rem in Magazine", value(root, "--ql-measure") === "36.5rem" && !/--ql-measure/.test(theme("ia")) &&
  value(theme("magazine"), "--ql-measure") === "33rem");
const sizes = (of) => ["h1", "h2", "h3"].map(of);
check("3 the title is the largest text", sizes((h) => em(value(css(sheet, h), "font-size")) || 1).join() === "1.5,1.12,1" &&
  value(magazine("h1"), "font-size") === "2.1em" && em(value(magazine("h2"), "font-size")) < 2.1);
check("4 the space above an h2 is at least three times the space below", (() => {
  const [above, , below] = value(css(sheet, "h2"), "margin").split(" ").map(em);
  return above >= 3 * below && below > 0 && em(value(magazine("h2"), "margin-top")) >= 3 * below;
})());
check("5 headings are balanced, paragraphs have no lonely last word", value(css(sheet, "h1, h2, h3, h4, h5, h6"), "text-wrap") === "balance" &&
  value(css(sheet, "p, li, blockquote, td"), "text-wrap") === "pretty");
check("6 an opening quote mark hangs outside, on screen only", /hanging-punctuation: first/.test(css(sheet, "html", "@media screen")) &&
  sheet.filter((r) => /hanging-punctuation/.test(r[1])).length === 1);
check("7 the sign of a list stands outside its text", /position: absolute/.test(css(sheet, ".sd-slide ul > li:not(.task-list-item)::before")));
check("8 no empty line after the label of a callout", /\.sd-callout-head \+ p > br:first-child \{ display: none; \}/.test(base));
check("9 a colour with a meaning is mixed with the ink", /\.sd-callout-head \{[^}]*color-mix\([^;]*var\(--ql-ink\)\)/.test(base) &&
  /--sd-new:color-mix\(in srgb,#\w+ 62%,var\(--ql-ink\)\)/.test(file("Resources/changes.js")));
check("10 front matter has no lines, and one baseline", /table\.sd-frontmatter td \{[^}]*border: 0;[^}]*vertical-align: baseline/.test(base));
check("11 a code box is as wide as the text and has no frame", /width: auto;\s*border: 0/.test(css(sheet, "pre, pre.sourceCode")) &&
  /border: 1px/.test(css(sheet, "pre", PRINT)));
check("13 numbers in tables have one width and stand on the line", value(css(sheet, "table"), "font-variant-numeric") === "tabular-nums lining-nums");

// ---- Tables ----
const page = (md, cfg) => SD.render(md, Object.assign({}, cfg), { now: 1e12, modified: 1e12 - 6e5 });
const words = "word ".repeat(60), doc = "# Title\n\n" + words + "\n\n## One\n\n| Place | Fare |\n|---|---:|\n| North | 20 |\n| South | 45 |\n\n## Two\n\n" + words;
const all = page(doc);
check("14 one line under the head at 55 percent ink, hairlines between rows, no tint", /var\(--ql-ink\) 55%/.test(value(root, "--ql-head-rule")) &&
  /thead th::after\{[^}]*height:1px;background:var\(--ql-head-rule/.test(all.css) &&
  value(css(sheet, "table:not(.sd-frontmatter) tbody tr + tr:nth-child(n) td"), "border-top") === "1px solid var(--ql-rule)" &&
  value(css(sheet, "table:not(.sd-frontmatter) tbody tr:nth-child(n) td"), "background") === "none");
check("16 a table that is too wide scrolls in its own box", /overflow-x: auto/.test(css(sheet, "table.sd-wide")));

// ---- Magazine ----
const body = 'body:has(> .sd-slide > h2) > #sd-present:not(:checked) ~ .sd-slide';
check("18 from 760 px an h2 stands in the margin, only there", /float: left/.test(magazine(body + " > h2", WIDE)) &&
  themes.filter((r) => /float/.test(r[1])).every((r) => r[2] === WIDE));
check("19 the margin exists only with an h2, and not on a slide", themes.filter((r) => /--ql-side\)/.test(r[1])).every((r) => /:has\(> \.sd-slide > h2\)/.test(r[0])));

// ---- Paper ----
check("20 paper is black on white, with its margins", /@page \{ size: auto; margin: 20mm 18mm 22mm; \}/.test(reading) &&
  /--ql-paper: #fff; --ql-ink: #000/.test(css(themes, ":root[data-sd-theme]", PRINT)) &&
  themes.filter((r) => /var\(--sd-d-/.test(r[1])).every((r) => /^@media screen/.test(r[2])));
check("21 what fits on one page stays on one page", /break-inside: avoid/.test(css(sheet, "pre, blockquote, tr, img, figure, table:not(:has(tbody tr:nth-child(9)))", PRINT)));
check("22 tools and reading line are not printed", /@media print\{\.sd-ql-toolbar,\.sd-switch\{display:none\}\}/.test(all.css) && /@media print\{\.sd-line\{display:none\}\}/.test(all.css));

// ---- Themes ----
check("23 every theme has a light and a dark value for each colour", SD.ENUMS.theme.every((id) => ["paper", "ink", "accent", "code"].every((c) =>
  value(theme(id), "--sd-l-" + c) && value(theme(id), "--sd-d-" + c))));
check("Magazine is a theme, Quattro stays the default", SD.ENUMS.theme.includes("magazine") && SD.config({}).theme === "ia" && /data-sd-theme="magazine"/.test(page(doc, { theme: "magazine" }).attrs));

// ---- Quiet tools ----
const rest = "body:not(:has(>.sd-switch:is(:checked,:focus-visible)))>.sd-ql-toolbar:not(:hover,:focus-within)";
check("25 at rest the row is three dots at half strength", all.css.includes(rest + ">*{display:none}") && /::after\{content:"\\2022\\2022\\2022"/.test(all.css) &&
  /var\(--ql-ink\) 50%/.test(all.css.split(rest + "::after")[1]));
check("26 the reading line and the tools are in one row", /class="sd-ql-toolbar"[\s\S]*Outline|class="sd-ql-toolbar"[\s\S]*sd-line/.test(all.chrome) && all.top === "");
check("26 the keyboard reaches each switch, and it has a name", (all.chrome.match(/<input\b[^>]*>/g) || []).length >= 2 &&
  all.chrome.match(/<input\b[^>]*>/g).every((i) => /class="sd-switch" aria-label="[^"]+"/.test(i) && !/hidden/.test(i)));
check("26 a press of VoiceOver lands on the switch in focus, not on the page behind", /\.sd-switch:focus\{z-index:(\d+);pointer-events:auto\}/.test(all.css) &&
  +RegExp.$1 > +all.css.match(/\.sd-ql-toolbar\{[^}]*z-index:(\d+)/)[1]);
check("code and drawings keep the full width of a space", /word-spacing:\s*0/.test(css(sheet, "code, pre, kbd, samp")) && /word-spacing:\s*var\(--ql-words\)/.test(css(sheet, "body")));
check("28 with new passages the dots have the colour of the bars", /color:var\(--sd-dots,/.test(all.css.split(rest + "::after")[1]) && !/--sd-dots:/.test(all.css) &&
  /:root\{--sd-dots:var\(--sd-new\)\}/.test(file("Resources/changes.js")));
check("in the browser the tools stay in sight, beside the toolbar of the page", !page(doc, { surface: "cli" }).css.includes(rest) &&
  /body:has\(>\.sd-toolbar\)>\.sd-ql-toolbar\{right:/.test(page(doc, { surface: "cli" }).css));
check("30 no CSS anchors", SD.ENUMS.theme.every((id) => !/anchor-name|position-area|position-try/.test(page(doc, { theme: id }).css)) && !/anchor-name|position-area|position-try/.test(reading + settings));

console.log(fail ? "\nlook: " + fail + " FAILED" : "\nlook: PASS");
process.exit(fail ? 1 : 0);
