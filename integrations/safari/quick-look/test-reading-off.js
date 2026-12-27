// test-reading-off.js: with the nine Reading settings off, a document looks as it did before
// they existed. Every fixture is rendered twice, with all nine off and in a core that does
// not have the six Reading plug-ins at all, and the two must be the same bytes.
// Pictures are taken out of the documents first: the box for a missing picture and the larger
// picture are always on and have no setting. The always-on style (sticky table header) changes
// `css`, so `css` is not compared. This file is not frozen.
// Run: node test-reading-off.js  ->  exit 0 + "reading-off: PASS".
const fs = require("fs");
const path = require("path");
const { loadCore } = require("./load-core");

const SAME = ["body", "chrome", "top", "height", "memory"];
const root = path.join(__dirname, "..", "..", "..");
const fixtures = path.join(root, "tests", "fixture");
const files = fs.readdirSync(fixtures).filter((f) => f.endsWith(".md")).map((f) => path.join(fixtures, f))
  .concat(path.join(root, "scripts", "showcase.md"), path.join(root, "docs", "contract-r1.md"));

// A document with links to its headings: they get no new address either.
// And an explained word and a table with numbers.
const LINKS = "# One\n\n[two](#two) [three](#three)\n\n## Two\n\n## Three\n\nNetwork attached storage (NAS).\n\nThe NAS.\n\n" +
  "| a | Photos |\n|---|---|\n| x | 10 |\n| y | 20 |\n| z | 40 |\n";
const now = loadCore().SD;
const before = loadCore().SD;
["outline", "changes", "reading", "opening", "abbr", "bars"].forEach((id) => before.register({ id }));
const off = {};
now.READING_KEYS.forEach((k) => { off[k] = false; });

let fail = 0;
for (const file of files.concat("links to headings")) {
  const src = (files.includes(file) ? fs.readFileSync(file, "utf8") : LINKS).replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/<img\b[^>]*>/g, "");
  const facts = () => ({ now: 1e12, modified: 9e11, memory: { any: 1 }, documentId: "x" });
  const a = before.render(src, off, facts()), b = now.render(src, off, facts());
  const differ = SAME.filter((part) => a[part] !== b[part]);
  if (/<h[1-6][^>]* id="sd-h-/.test(b.body)) differ.push("a heading has an id");
  if (differ.length) { console.error("  FAIL: " + path.basename(file) + ": " + differ.join(", ")); fail++; }
  else console.log("  ok: " + path.basename(file));
}
if (now.errors.length) { console.error("  FAIL: " + now.errors.join("; ")); fail++; }
if (fail) { console.error("\nreading-off: " + fail + " FAILED"); process.exit(1); }
console.log("\nreading-off: PASS");
