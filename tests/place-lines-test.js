// place-lines-test.js: the line marks in the page of the CLI. The page puts footnotes, tables and
// numbered formulas in place before the core sees the text, and a mark still names the line in the
// file. With the folder of an older version, also: without its marks every page is the page of before.
// Opens no browser. Run: node tests/place-lines-test.js [root of an older version]
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), cp = require("child_process");
const ROOT = path.join(__dirname, "..");
if (process.platform !== "darwin") { console.log("skip: osascript is on macOS only"); process.exit(0); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "secret-folder-"));
let failed = 0;
function ok(name, pass, more) {
  console.log((pass ? "  ok   " : "  FAIL ") + name + (pass || !more ? "" : "\n       " + more));
  if (!pass) failed++;
}
let files = 0;
function render(root, src, standalone = "1") {
  const out = path.join(dir, `out${files++}.html`);
  return new Promise((done, no) => cp.execFile("osascript", ["-l", "JavaScript", path.join(root, "assets/sd-cli-render.js"), "root=" + root,
    "resources=" + path.join(root, "integrations/safari/quick-look/Resources"), "src=" + src, "out=" + out, "title=t", "standalone=" + standalone],
  (error) => error ? no(error) : done(fs.readFileSync(out, "utf8"))));
}
// The document in the page: no head and no scripts. The words <body> stand in the head too.
function body(html) {
  const from = html.indexOf("\n</head>\n<body>\n");
  if (from < 0) throw new Error("no body in the page");
  return html.slice(from, html.indexOf("<script", from));
}

(async () => {
const src = path.join(dir, "a $note$.md");
fs.writeFileSync(src, ["---", "title: x", "---", "first[^1]", "", "[^1]: a note", "  over two lines", "", "second", "", "```csv", "a,b", "\"c", "", "d\",e", "```", "",
  "third", "", "$$ x $$ {#eq:one}", "", "fourth", "", "```sh", "echo $HOME", "```", "", "fifth"].join("\n"));
const page = await render(ROOT, src);
const marks = [...body(page).matchAll(/<a data-l="([^"]*):([\d-]+)">([\s\S]*?)<\/a>/g)];
const line = (word) => (marks.find((m) => m[3].includes(word)) || [])[2];
["first 4", "second 9", "third 18", "fourth 22", "echo 25", "fifth 28"].forEach((want) => {
  const [word, at] = want.split(" ");
  ok(`"${word}" stands on line ${at}`, line(word) === at, String(line(word)));
});
ok("each mark has the name of the file", marks.length > 6 && marks.every((m) => m[1] === "a $note$.md"), marks.map((m) => m[1]).join());
ok("no mark names the folder", !/data-l="[^"]*secret-folder/.test(page));
ok("the page can make the button", /SD\.boot\([^\n]*"name":"a \$note\$\.md"/.test(page) && /\.sd-place\{/.test(page));
ok("a bare body has no marks", !/data-l="/.test(await render(ROOT, src, "0")));
const broken = path.join(dir, "walrus\nfolder");
fs.mkdirSync(broken);
fs.writeFileSync(path.join(broken, "n.md"), "words");
const odd = await render(ROOT, path.join(broken, "n.md"));
ok("a folder with a line break in its name stays out", /"name":"n\.md"/.test(odd) && !/walrus/.test(odd.replace(/<base href="[^"]*">/, "")));

const before = process.argv[2] && path.resolve(process.argv[2]);
if (before) {
  const docs = cp.execFileSync("git", ["ls-files", "*.md"], { cwd: ROOT, encoding: "utf8" }).trim().split("\n").map((f) => path.join(ROOT, f))
    .filter((f) => !/^```mermaid/m.test(fs.readFileSync(f, "utf8"))); // a diagram was code before 1.4
  const bare = (html) => {
    const open = [];
    // The line on top goes with the clock: "changed 4 min ago".
    return html.replace(/(<span class="sd-line-changed">)[^<]*/g, "$1").replace(/<a data-l="[^"]*"([^>]*)>|<a\b[^>]*>|<\/a>/g, (all, rest) => {
      if (all === "</a>") return open.pop() ? "" : all;
      open.push(rest === "");
      return rest === undefined ? all : rest ? "<a" + rest + ">" : "";
    });
  };
  const differ = [], queue = docs.slice();
  let total = 0;
  await Promise.all([1, 2, 3, 4].map(async () => {
    for (let f; (f = queue.pop());) {
      const [now, old] = [body(await render(ROOT, f)), body(await render(before, f))];
      total += now.split("<a data-l=").length - 1;
      if (bare(now) !== bare(old)) differ.push(path.relative(ROOT, f));
    }
  }));
  ok(`${docs.length} documents, ${total} marks: without them the page of before`, docs.length > 50 && total > 5000 && !differ.length, `${differ.length}: ${differ.slice(0, 5).join(", ")}`);
}
fs.rmSync(dir, { recursive: true, force: true });
console.log(failed ? `place-lines: ${failed} FAILED` : "place-lines: PASS");
process.exit(failed ? 1 : 0);
})();
