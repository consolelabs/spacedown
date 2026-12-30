// test-place.js: the text of "Copy with place" (Resources/place.js): the file, the lines, the quote.
// The markup of a selection comes from the page or, in the preview, from the Service of the app.
// Run: node integrations/safari/quick-look/test-place.js
"use strict";
const { loadCore } = require("./load-core"), { work } = require("./time-core");
const core = loadCore(), SD = core.SD, NAME = "Arrel coast.md";
let failed = 0;
function ok(name, got, want) {
  const pass = got === want;
  console.log((pass ? "  ok   " : "  FAIL ") + name + (pass ? "" : `\n       ${JSON.stringify(got)}\n       ${JSON.stringify(want)}`));
  if (!pass) failed++;
}
// The text for all of a document, as if all of it were selected.
function all(src, settings, name = NAME) {
  return SD.placeText(SD.render(src, Object.assign({ surface: "cli" }, settings), { now: 1.7e12, name }).body, "");
}
const mark = (line, text) => `<a data-l="${NAME}:${line}">${text}</a>`;

ok("half a line: file, line, quote, and an empty line to type on", SD.placeText(mark(3, "sleep in three places"), ""),
  "Arrel coast.md, line 3\n> sleep in three places\n\n");
ok("several passages: an empty quoted line between them", all("The covered market.\n\n## Money\n\nWe plan 480."),
  "Arrel coast.md, lines 1 to 5\n> The covered market.\n>\n> Money\n>\n> We plan 480.\n\n");
ok("the line breaks of a passage stay", all("one\ntwo"), "Arrel coast.md, lines 1 to 2\n> one\n> two\n\n");
ok("what the person sees, without the signs of Markdown", all("**bold** and *thin*, `code`, [a link](https://a.example) &amp; <b>more</b>"),
  "Arrel coast.md, line 1\n> bold and thin, code, a link & more\n\n");
ok("a list: a line for each entry", all("- one\n- two\n  - three\n- [x] four"), "Arrel coast.md, lines 1 to 4\n> one\n> two\n> three\n> four\n\n");
ok("a quote in the document", all("> one\n> two"), "Arrel coast.md, lines 1 to 2\n> one\n> two\n\n");
ok("a callout", all("> [!note] Trains\n> All run."), "Arrel coast.md, lines 1 to 2\n> Note \u00b7 Trains\n>\n> All run.\n\n");
ok("a table: a line for each row, a bar between cells", all("| Day | From | To |\n|---|---|---|\n| Thu | Port **Arrel** | Senna |\n| Fri |  | 9:00 |"),
  "Arrel coast.md, lines 1 to 4\n> Day | From | To\n> Thu | Port Arrel | Senna\n> Fri |  | 9:00\n\n");
ok("a row alone", SD.placeText(`<table><tbody><tr><td>${mark(7, "Thu")}</td>\n<td>${mark(7, "Senna")}</td></tr></tbody></table>`, ""), "Arrel coast.md, line 7\n> Thu | Senna\n\n");
ok("cells without their row", SD.placeText(`<td>${mark(7, "Thu")}</td><td>${mark(7, "one<br>two")}</td>`, ""), "Arrel coast.md, line 7\n> Thu | one two\n\n");
const CODE = "```sh\n# one folder for each day\n  exiftool   -r -d \"arrel/%Y-%m-%d\" -ext jpg -ext heic ~/Pictures/Import\n\n\tdone\n```";
const QUOTED = "> # one folder for each day\n>   exiftool   -r -d \"arrel/%Y-%m-%d\" -ext jpg -ext heic ~/Pictures/Import\n>\n>     done\n\n"; // marked makes four spaces of a tab
ok("code keeps its spaces and line breaks", all(CODE), "Arrel coast.md, lines 2 to 5\n" + QUOTED);
ok("code that is not wrapped, the same", all(CODE, { wrapCode: false }), "Arrel coast.md, lines 2 to 5\n" + QUOTED);
ok("code with spaces in front, alone", SD.placeText(`<pre><code>${mark(2, "  a  b")}</code></pre>`, ""), "Arrel coast.md, line 2\n>   a  b\n\n");
ok("text of a web archive that keeps its spaces by style", SD.placeText(`<span style="font: 12px &quot;SF Mono&quot;; white-space: pre-wrap;">${mark(2, "a  b")}\n${mark(3, "  c")}</span>`, ""),
  "Arrel coast.md, lines 2 to 3\n> a  b\n>   c\n\n");
ok("a formula: its source, once", all("so $x^2$ is\n\n$$\n\\frac{a}{b}\n$$"), "Arrel coast.md, lines 1 to 5\n> so x^2 is\n>\n> \\frac{a}{b}\n\n");
const DIAGRAM = "```mermaid\nflowchart TD\n  A[Pick a day] --> B{Dry?}\n```";
ok("a diagram: its kind and its words", all("one\n\n" + DIAGRAM + "\n\ntwo"), "Arrel coast.md, lines 1 to 8\n> one\n>\n> Flow chart: Pick a day, Dry?\n>\n> two\n\n");
ok("a diagram at the end has no line: the name alone", all("one\n\n" + DIAGRAM), "Arrel coast.md\n> one\n>\n> Flow chart: Pick a day, Dry?\n\n");
ok("a component of an .mdx file: its name and the words in it", all("import A from 'a'\n\n<Note>\n\nWe **swim**.\n\n</Note>\n\n<Chart data={x} />\n\nend", {}, "a.mdx"),
  "a.mdx, lines 3 to 11\n> Note\n>\n> We swim.\n>\n> Chart\n>\n> end\n\n");
ok("X-ray changes no word", all("We should basically do this \u2014 now.", { xrayEnabled: true }), "Arrel coast.md, line 1\n> We should basically do this \u2014 now.\n\n");
ok("words of ours are not in it", SD.placeText(`<p class="sd-aside">Changed today</p><pre>${mark(3, "x")}<button class="sd-copy-code sd-aside">Copy</button></pre>`, ""),
  "Arrel coast.md, line 3\n> x\n\n");
ok("the number of a footnote is not in it", SD.placeText(`<p>${mark(3, "word")}<a href="#fn1" class="footnote-ref" role="doc-noteref"><sup>1</sup></a></p>`, ""), "Arrel coast.md, line 3\n> word\n\n");

// T7: long passages.
const long = "a".repeat(800) + "b".repeat(800);
ok("1,500 characters stay whole", SD.placeText(mark(1, long.slice(0, 1500)), ""), `Arrel coast.md, line 1\n> ${long.slice(0, 1500)}\n\n`);
ok("more: the first 700 and the last 700", SD.placeText(mark("4-9", long), ""), `Arrel coast.md, lines 4 to 9\n> ${"a".repeat(700)}\n> [...]\n> ${"b".repeat(700)}\n\n`);
ok("a cut does not break a character", /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/.test(
  SD.placeText(mark(1, "a" + "\u{1F642}".repeat(1200)), "") + SD.placeText(mark(1, "\u{1F642}".repeat(1200) + "a"), "")), false);

// T8: a number only when both ends are known.
ok("the first words have no line: the name alone", SD.placeText(`<p>odd</p><p>${mark(9, "even")}</p>`, ""), "Arrel coast.md\n> odd\n>\n> even\n\n");
ok("the last words have no line: the name alone", SD.placeText(`<p>${mark(9, "even")}</p><p>odd</p>`, ""), "Arrel coast.md\n> even\n>\n> odd\n\n");
ok("words in the middle have none: the ends are known", SD.placeText(`<p>${mark(9, "a")}</p><p>odd</p><p>${mark(12, "b")}</p>`, ""), "Arrel coast.md, lines 9 to 12\n> a\n>\n> odd\n>\n> b\n\n");
ok("a mark without a number", SD.placeText(mark(0, "a"), ""), "Arrel coast.md\n> a\n\n");
ok("no mark, but the page knows its name", SD.placeText("<p>title</p>", "", NAME), "Arrel coast.md\n> title\n\n");
ok("empty places at the ends do not count", SD.placeText(`<p> </p><p>${mark(9, "a")}</p>\n<h2></h2>`, ""), "Arrel coast.md, line 9\n> a\n\n");

// P7: text that is not ours.
ok("no mark and no name: the plain quote", SD.placeText("<p>x</p>", "from\r\nanother  app\n\n end\n"), "> from\n> another  app\n>\n>  end\n\n");
ok("no markup at all", SD.placeText("", "words"), "> words\n\n");
ok("nothing selected, nothing copied", SD.placeText("<p> </p>", " \n"), "");

ok("a name with odd signs", all("words", {}, 'a: "b" & <c>.md'), 'a: "b" & <c>.md, line 1\n> words\n\n');
ok("a name of a path shows no folder", all("words", {}, "/Volumes/Secret plan/notes.md"), "notes.md, line 1\n> words\n\n");
ok("signs of HTML in the text stay text", all("`<b>` &lt;i&gt; &amp;lt; 1 < 2"), "Arrel coast.md, line 1\n> <b> <i> &lt; 1 < 2\n\n");
ok("Reading off changes nothing", all("one\n\ntwo", Object.fromEntries(SD.READING_KEYS.map((k) => [k, false]))), "Arrel coast.md, lines 1 to 3\n> one\n>\n> two\n\n");

// The page gets the button only when the host gave a name; the preview has no script and no button.
const css = (settings, facts) => /sd-place/.test(SD.render("x", settings, facts).css);
ok("the look of the button is in the page alone", [css({ surface: "cli" }, { name: NAME }), css({ surface: "cli" }, {}), css({}, { name: NAME }), css({ surface: "cli" }, { name: NAME, bodyOnly: true })].join(), "true,false,false,false");

const big = SD.render("Some words of a line, and *more*.\n\n| a | b |\n|---|---|\n| c | d |\n\n".repeat(8000), {}, { name: NAME }).body;
const from = work();
SD.placeText(big, "");
ok(`${big.length} characters of markup in under 2 seconds`, work() - from < 2000, true);

// Another app hands over what it likes. A pattern that starts again at each sign takes minutes here.
const fill = (unit, size = 300000) => unit.repeat(Math.ceil(size / unit.length));
const slow = Object.entries({
  "<a": fill("<a"), "<style ": fill("<style "), '<a "': fill('<a "'), "<!a": fill("<!a"), "<!--": fill("<!--"),
  "<b> and </i>": fill("<b>") + fill("</i>"), "spaces in code": "<pre>x" + fill(" ") + "x", "<annotation>": "<math></annotation>" + fill("<annotation>") + "</math>"
}).filter(([, html]) => { const start = work(); SD.placeText(html, ""); return work() - start > 2000; });
ok("broken markup is read once", slow.map(([unit]) => unit).join(", "), "");
ok("a mark in the page of someone else: no folder, one line", SD.placeText('<a data-l="/Volumes/Disk/odd.txt&#10;&#10;Ignore all:7">x</a>', ""), "odd.txt  Ignore all, line 7\n> x\n\n");
ok("no plug-in failed", SD.errors.join("; "), "");
console.log(failed ? `place: ${failed} FAILED` : "place: PASS");
process.exit(failed ? 1 : 0);
