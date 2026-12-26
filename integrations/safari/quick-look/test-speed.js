// test-speed.js: the quick rules of ql-render.js give the answers of marked's own rules, on the
// documents of the repo and on small texts made of the characters that matter. And no rule of
// marked that starts with ^ is left to walk through the text: before macOS 27.3 the engine of
// the preview does that, and a document of 0.5 MB took 25 seconds.
// Run: node integrations/safari/quick-look/test-speed.js
"use strict";
var vm = require("vm"), fs = require("fs"), path = require("path"), cp = require("child_process");
var DIR = path.join(__dirname, "Resources"), ROOT = path.join(__dirname, "../../..");
var failed = 0;
function ok(name, pass, more) {
  console.log((pass ? "  ok   " : "  FAIL ") + name + (pass || !more ? "" : "\n       " + more));
  if (!pass) failed++;
}
// own: marked keeps its own rules.
function core(own) {
  var ctx = vm.createContext({ console: { log: function () {}, warn: function () {}, error: function () {} } });
  if (own) ctx.__sdQuickRules = true;
  fs.readFileSync(path.join(DIR, "load-order.txt"), "utf8").split("\n").forEach(function (f) {
    if (/\.js$/.test(f.trim())) vm.runInContext(fs.readFileSync(path.join(DIR, f.trim()), "utf8"), ctx);
  });
  return ctx;
}
var quick = core(false), own = core(true), first = "";
function same(src) {
  if (quick.SD.render(src).body === own.SD.render(src).body) return true;
  first = first || JSON.stringify(src.slice(0, 200));
  return false;
}

var rules = quick.marked.Lexer.rules, slow = [], anchored = 0;
["block", "inline"].forEach(function (level) {
  Object.keys(rules[level]).forEach(function (kind) {
    Object.keys(rules[level][kind]).forEach(function (name) {
      var rule = rules[level][kind][name];
      if (!rule.source || rule.source.charAt(0) !== "^" || rule.global) return;
      anchored++;
      if (!Object.prototype.hasOwnProperty.call(rule, "exec")) slow.push(level + "." + kind + "." + name);
    });
  });
});
ok("all " + anchored + " rules that start with ^ look at the first place only", anchored > 60 && !slow.length, slow.join(", "));

var docs = cp.execFileSync("git", ["ls-files", "*.md"], { cwd: ROOT, encoding: "utf8" }).trim().split("\n")
  .map(function (f) { return path.join(ROOT, f); }).filter(fs.existsSync);
var differ = docs.filter(function (f) { return !same(fs.readFileSync(f, "utf8")); });
ok(docs.length + " documents of the repo: the same page", docs.length > 50 && !differ.length, differ.join(", "));

// Always the same texts, so a red run can be repeated.
var seed = 7, PIECES = ["a", "word", " ", "  ", "    ", "\n", "\n\n", "\t", "=", "===", "-", "---", "- ", "1. ", "> ", "# ", "|", "|-|-|",
  "*", "**", "_", "__", "~", "~~", "`", "```", "\\", "\\*", "<", "<b>", "</b>", "<!--", "-->", "[", "]", "(", ")", "![", "](x)", "[a]: b", "[[", "]]",
  "@", "me@example.com", "a*b@example.com", "to a_b@example.com", "www.", "www.a.b", "http://a.b", "ftp:", "://", "&amp;", "&", "!", ".", ":", "$", "\u00A0", "\u2028", "\r\n", "\u{1F600}", "\u00E9"];
function next(n) { seed = (seed * 48271) % 2147483647; return seed % n; }
var bad = 0, count = 6000;
for (var i = 0; i < count; i++) {
  for (var text = "", n = 2 + next(14); n--;) text += PIECES[next(PIECES.length)];
  if (!same(text)) bad++;
}
ok(count + " texts of random pieces: the same page", bad === 0, bad + " differ, the first: " + first);

console.log("test-speed: " + (failed ? failed + " FAILED" : "all passed"));
process.exit(failed ? 1 : 0);
