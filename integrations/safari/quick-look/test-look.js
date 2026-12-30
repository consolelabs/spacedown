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
check("5 headings are balanced, text fills its lines, only a cell of a table has no lonely last word", value(css(sheet, "h1, h2, h3, h4, h5, h6"), "text-wrap") === "balance" &&
  sheet.concat(themes).filter((r) => /text-wrap/.test(r[1])).map((r) => r[0]).join() === "td,h1, h2, h3, h4, h5, h6" && value(css(sheet, "td"), "text-wrap") === "pretty");
// A bar that is always shown takes its room on the right only.
const EDGES = "scrollbar-gutter: stable both-edges", FROM_EDGE = "html:is(.sd-has-toc:not(.sd-toc-collapsed), :has(#sd-present:checked))";
check("the left side gives as much room as the scroll bar takes on the right, on screen only", css(sheet, "html", "@media screen").includes(EDGES) &&
  value(css(sheet, "html", "@media screen @supports not (" + EDGES + ")"), "padding-left") === "calc(100vw - 100%)" &&
  sheet.concat(themes).filter((r) => /scrollbar-gutter/.test(r[1])).every((r) => r[2] === "@media screen"));
check("not beside the open outline of the browser page, and not on a slide", value(css(sheet, FROM_EDGE, "@media screen"), "scrollbar-gutter") === "auto" &&
  value(css(sheet, FROM_EDGE, "@media screen"), "padding-left") === "0");
// Quattro: airy. The other themes keep the numbers they had.
const AIR = { "--ql-leading": "1.7", "--ql-gap": "1.4em", "--ql-item": ".45em" };
check("Quattro: lines 1.7, paragraphs 1.4em, list items .45em apart, and no space taken from between the words",
  Object.keys(AIR).every((n) => value(theme("ia"), n) === AIR[n]) && !/word-spacing/.test(reading + settings));
check("the other themes keep their spacing", value(root, "--ql-gap") === "1.15em" && value(root, "--ql-item") === ".32em" && value(root, "--ql-number") === "0em" &&
  [["magazine", "1.6", "1em"], ["tm", "1.65"], ["paper", "1.6"], ["read", "1.6"], ["mono", "1.6"]].every(([id, leading, gap]) => value(theme(id), "--ql-leading") === leading &&
    value(theme(id), "--ql-gap") === gap && !/--ql-(item|number)/.test(theme(id))));
check("the number of a list stands off its text, and the text keeps its edge", value(css(sheet, "ol"), "padding-left") === "calc(var(--ql-list) * 1.1em - var(--ql-number))" &&
  value(css(sheet, "ol > li"), "padding-left") === "var(--ql-number)");
check("in WebKit the iA faces need that room, in other browsers a space stands there",
  value(css(themes, ':root:is([data-sd-theme="ia"], [data-sd-theme="paper"])', "@supports (font: -apple-system-body)"), "--ql-number") === ".3em");
check("on paper the numbers of a list have room for two digits, or three", value(css(sheet, "ol", PRINT), "padding-left") === "2.4em" &&
  value(css(sheet, "ol:has(> li:nth-child(100))", PRINT), "padding-left") === "3em");
check("list items stand apart by one measure, also in a list inside a list", ["li", "li > :is(ul, ol):is(*, :first-child)"].every((s) => value(css(sheet, s), "margin") === "var(--ql-item) 0"));
check("6 an opening quote mark hangs outside, on screen only", /hanging-punctuation: first/.test(css(sheet, "html", "@media screen")) &&
  sheet.filter((r) => /hanging-punctuation/.test(r[1])).length === 1);
check("7 the sign of a list stands outside its text", /position: absolute/.test(css(sheet, ".sd-slide ul > li:not(.task-list-item)::before")));
check("8 no empty line after the label of a callout", ["> [!note]\n> one\n> two", "> [!note] Name\n>\n> one\n> two"].every((md) => ["", "x ".repeat(110000)].every((more) =>
  /<\/p>\s*<p>(<a [^>]*>)?one(<\/a>)?<br>(<a [^>]*>)?two/.test(SD.render(md + "\n\n" + more, {}, { name: "a.md" }).body))) && !/\bbr\b[^{}]*\{/.test(base));
check("9 a colour with a meaning is mixed with the ink", /\.sd-callout-head \{[^}]*color-mix\([^;]*var\(--ql-ink\)\)/.test(base) &&
  /--sd-new:color-mix\(in srgb,#\w+ 62%,var\(--ql-ink\)\)/.test(file("Resources/changes.js")));
check("10 front matter has no lines, and one baseline", /table\.sd-frontmatter td \{[^}]*border: 0;[^}]*vertical-align: baseline/.test(base));
check("11 a code box is as wide as the text and has no frame", /width: auto;\s*border: 0/.test(css(sheet, "pre, pre.sourceCode")) &&
  /border: 1px/.test(css(sheet, "pre", PRINT)));
check("code on the page in the browser stands as far from the next text as in the preview", value(css(sheet, "div.sourceCode"), "margin") === "0 0 calc(var(--ql-gap) * .84)" &&
  em(value(css(sheet, "pre, pre.sourceCode"), "font-size")) === 0.84);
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

// The contrast of WCAG 2: text on its ground.
const rgb = (c) => { const n = /^#(\w\w)(\w\w)(\w\w)$/.exec(c); return n ? n.slice(1).map((x) => parseInt(x, 16)).concat(1) : c.match(/[\d.]+/g).map(Number); };
const over = (top, share, ground) => top.slice(0, 3).map((v, i) => v * share + ground[i] * (1 - share));
const light = (c) => c.slice(0, 3).map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const soft = parseFloat(/var\(--ql-ink\) (\d+)%/.exec(value(root, "--ql-ink-soft"))[1]) / 100;
const darks = themes.filter((r) => /var\(--sd-d-ink\)/.test(r[1])), marks = { l: value(root, "--ql-mark"), d: value(darks[0][1], "--ql-mark") };
check("both dark blocks mark a word alike", darks.length === 2 && value(darks[1][1], "--ql-mark") === marks.d);
SD.ENUMS.theme.forEach((id) => {
  const got = ["l", "d"].map((s) => {
    const [ink, paper] = ["ink", "paper"].map((c) => rgb(value(theme(id), "--sd-" + s + "-" + c))), mark = rgb(marks[s]);
    return [contrast(ink, paper), contrast(over(ink, soft, paper), paper), contrast(ink, over(mark, mark[3], paper))];
  });
  check(id + ": ink at least 7 to 1, soft ink and a marked word 4.5, light and dark", got.every(([a, b, c]) => a >= 7 && b >= 4.5 && c >= 4.5));
  if (process.env.SD_SHOW) console.log("       " + got.map((g) => g.map((n) => n.toFixed(1)).join(" ")).join(" | "));
});

// ---- E-ink ----
// Its rules, whatever stands in front: [what follows the theme, declarations, media].
const EINK = '[data-sd-theme="eink"]', inks = themes.filter((r) => r[0].includes(EINK));
const eink = (rest, media = "") => inks.filter((r) => r[2] === media && r[0].split(/,\s*/).concat(r[0]).some((s) => s.replace(/^(:root)+/, "") === EINK + rest)).map((r) => r[1]).join(";");
const DARK = "@media screen and (prefers-color-scheme: dark)", AUTO = ':not([data-sd-appearance="light"])', FORCED = '[data-sd-appearance="dark"]';
check("E-ink: the paper, ink and code colours", Object.entries({ "l-paper": "#e8e9e4", "l-ink": "#111111", "l-code": "#dfe0da", "d-paper": "#191917", "d-ink": "#d8d7d0", "d-code": "#232320" })
  .every(([n, c]) => value(theme("eink"), "--sd-" + n) === c) && value(theme("eink"), "--ql-ink-soft") === "#55554f" && value(theme("eink"), "--ql-mark") === "#c9c9c2");
const calm = [["l", eink("")], ["d", eink(AUTO, DARK)], ["d", eink(FORCED, "@media screen")]];
check("E-ink: soft ink, a marked word, a callout and a bar are read at 4.5 to 1, light and dark", calm.every(([s, tokens]) => {
  const [paper, ink, code] = ["paper", "ink", "code"].map((c) => rgb(value(theme("eink"), "--sd-" + s + "-" + c)));
  const [quiet, mark, raised, bar] = ["ink-soft", "mark", "raised", "bar"].map((n) => rgb(value(tokens, "--ql-" + n)));
  return [paper, code, raised].every((ground) => contrast(quiet, ground) >= 4.5) && [mark, raised, bar, code].every((ground) => contrast(ink, ground) >= 7);
}));
check("E-ink: dark is the same with the Mac and by choice", inks.filter((r) => r[2] === DARK).length > 3 && inks.filter((r) => r[2] === DARK).every((r) => eink(r[0].replace(/^(:root)+/, "").slice(EINK.length).replace(AUTO, FORCED), "@media screen").includes(r[1])));
// Grey: the three parts of a colour lie at most 10 apart.
const colours = inks.concat([["", theme("eink"), ""]]).map((r) => r[1]).join(";").replace(/url\([^)]*\)/g, "");
const hues = (colours.match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)/gi) || []).filter((c) => { const v = rgb(c.length === 4 ? c.replace(/\w/g, "$&$&") : c).slice(0, 3); return Math.max(...v) - Math.min(...v) > 10; });
check("E-ink: no colour has a hue", colours.length > 1000 && !hues.length);
if (hues.length) console.log("       " + hues.join(" "));
const named = [...(reading + base + settings + all.css + ["abbr", "bars", "changes", "outline", "xray"].map((f) => file("Resources/" + f + ".js")).join("") + file("Resources/hljs-theme.css")).matchAll(/(--(?:hl|sd-(?:bar|new|ab|ol|xr))[\w-]*):\s*(?:#|rgb|color-mix)/g)].map((m) => m[1]);
check("E-ink: every colour of the code and of the plug-ins has its grey", new Set(named).size > 25 && [...new Set(named)].filter((n) => n !== "--sd-bar" && !value(eink(""), n)).join() === "");
check("E-ink: selected text is ink turned over, light and dark", value(eink(" ::selection"), "background") === "rgba(27, 27, 27, .99)" && value(eink(" ::selection"), "color") === "#f0f0ea" &&
  [eink(AUTO + " ::selection", DARK), eink(FORCED + " ::selection", "@media screen")].every((r) => value(r, "background") === "rgba(216, 215, 208, .99)" && value(r, "color") === "#191917"));
check("E-ink: nothing moves, and only there", ["", " *", " *::before", " :not(.sd-ab)::after"].every((s) => /transition: none !important; animation: none !important/.test(eink(s))) &&
  value(eink(" .sd-ab::after"), "animation-duration") === "0s !important" && themes.filter((r) => /transition: none|animation/.test(r[1])).every((r) => r[0].includes(EINK)));
check("E-ink: pictures and diagrams are grey in every view", [" img", " .sd-diagram img"].every((s) => /filter: grayscale\(1\)[^;]*!important/.test(eink(s)) &&
  /filter: grayscale\(1\)[^;]*!important/.test(eink(AUTO + s, DARK)) && !/invert/.test(settings)));
check("E-ink: the frame of a diagram is as wide as the column at least, the picture keeps its own width", /width: max\(100%, var\(--sd-w\)\); margin-left: calc\(50% - max\(100%, var\(--sd-w\)\) \/ 2\)/.test(eink(" .sd-draw")) &&
  eink(" .sd-diagram label:not(:has(> input:checked)) img") === "width: var(--sd-w); margin: 0 auto;");
check("E-ink: the first face has every letter of Vietnamese", /^Georgia,/.test(value(theme("eink"), "--ql-body-font")) && !/Iowan/.test(value(theme("eink"), "--ql-body-font")));
check("E-ink: the text of a quote and of a callout starts where changes.js counts, 1.15em and 2px", eink(" blockquote").includes("border-left: 1px solid var(--ql-head-rule); padding-left: calc(1.15em + 1px)") &&
  /border-left: 3px solid var\(--ql-ink\); padding: .85em 1.15em .9em calc\(1.15em - 1px\)/.test(eink(" blockquote.sd-callout")));
check("E-ink: no rule of it reaches another look", inks.every((r) => r[0].split(/,\s*(?=:root)/).every((s) => s.includes(EINK))));

// A mix with var() in it is not dropped by an engine that cannot mix: the whole value is lost. So
// each place that mixes has plain colours in a block of its own.
check("a Mac without color-mix gets plain colours", [reading, base, all.css, file("Resources/changes.js")].every((text) => /@supports not \(color: ?color-mix\(in srgb, ?red, ?red\)\)/.test(text)) &&
  ["--ql-ink-soft", "--ql-rule", "--ql-head-rule", "--ql-dots"].every((n) => value(css(sheet, ":root", "@supports not (color: color-mix(in srgb, red, red))"), n)));

// ---- Quiet tools ----
const rest = "body:not(:has(>.sd-switch:is(:checked,:focus-visible)))>.sd-ql-toolbar:not(:hover,:focus-within)";
check("25 at rest the row is three dots at half strength", all.css.includes(rest + ">:not(.sd-line){display:none}") && /::after\{content:"\\2022\\2022\\2022"/.test(all.css) &&
  /var\(--sd-dots,var\(--ql-dots\)\)/.test(all.css) && /var\(--ql-ink\) 50%/.test(value(root, "--ql-dots")));
check("at rest VoiceOver still finds the reading line, and the pointer does not", all.css.includes(rest + ">.sd-line{position:absolute;right:0;opacity:0;pointer-events:none}"));
check("26 the reading line and the tools are in one row", /class="sd-ql-toolbar"[\s\S]*Outline|class="sd-ql-toolbar"[\s\S]*sd-line/.test(all.chrome) && all.top === "");
check("26 the keyboard reaches each switch, and it has a name", (all.chrome.match(/<input\b[^>]*>/g) || []).length >= 2 &&
  all.chrome.match(/<input\b[^>]*>/g).every((i) => /class="sd-switch" aria-label="[^"]+"/.test(i) && !/hidden/.test(i)));
check("26 a press of VoiceOver lands on the switch in focus, not on the page behind", /\.sd-switch:focus\{z-index:(\d+);pointer-events:auto\}/.test(all.css) &&
  +RegExp.$1 > +all.css.match(/\.sd-ql-toolbar\{[^}]*z-index:(\d+)/)[1]);
check("28 with new passages the dots have the colour of the bars", /color:var\(--sd-dots,/.test(all.css.split(rest + "::after")[1]) && !/--sd-dots:/.test(all.css) &&
  /:root\{--sd-dots:var\(--sd-new\)\}/.test(file("Resources/changes.js")));
check("in the browser the tools stay in sight, beside the toolbar of the page", !page(doc, { surface: "cli" }).css.includes(rest) &&
  /body:has\(>\.sd-toolbar\)>\.sd-ql-toolbar\{right:/.test(page(doc, { surface: "cli" }).css));
check("30 no CSS anchors", SD.ENUMS.theme.every((id) => !/anchor-name|position-area|position-try/.test(page(doc, { theme: id }).css)) && !/anchor-name|position-area|position-try/.test(reading + settings));

console.log(fail ? "\nlook: " + fail + " FAILED" : "\nlook: PASS");
process.exit(fail ? 1 : 0);
