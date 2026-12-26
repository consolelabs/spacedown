// time-core.js: does the core read a document in steady time? For the tests. The preview runs scripts
// without a compiler, and node hides what is slow there, so this uses the script engine of macOS
// with its compiler off. It counts in times of an ordinary text of the same length, taken right
// before and after: a slow or busy machine slows both. Without that engine: node, and 2 seconds.
//   timesPlain(src, name) -> how many times as long as ordinary text, or Infinity: stopped, or an error
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm"), cp = require("child_process");
const { loadCore } = require("./load-core");
const JSC = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc";
const RES = path.join(__dirname, "Resources");

const SCRIPT = `
var res = arguments[0] + "/", name = arguments[2];
read(res + "load-order.txt").split("\\n").forEach(function (f) { if (/\\.js$/.test(f.trim())) load(res + f.trim()); });
function time(text) { var from = preciseTime(); SD.render(text, {}, { now: 1, name: name }); return preciseTime() - from; }
var src = read(arguments[1]), line = "We walk to the harbor in the **morning** and look at the boats.\\n\\n";
var plain = line.repeat(Math.ceil(src.length / line.length));
time(plain);
var before = time(plain), it = time(src), after = time(plain);
print(SD.errors.length ? "error" : it / Math.max(before, after));`;

exports.timesPlain = function (src, name) {
  if (fs.existsSync(JSC)) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "time-core-"));
    try {
      fs.writeFileSync(path.join(dir, "doc"), src);
      fs.writeFileSync(path.join(dir, "run.js"), SCRIPT);
      const said = cp.execFileSync(JSC, ["--useJIT=false", path.join(dir, "run.js"), "--", RES, path.join(dir, "doc"), name],
        { encoding: "utf8", timeout: 30000, stdio: ["ignore", "pipe", "ignore"] });
      const times = +said.trim().split("\n").pop();
      return times >= 0 ? Math.round(times * 10) / 10 : Infinity;
    } catch (e) { return Infinity; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  const own = loadCore();
  own.SRC = src;
  own.NAME = name;
  try { vm.runInContext("SD.render(SRC, {}, { now: 1, name: NAME })", own, { timeout: 2000 }); } catch (e) { return Infinity; }
  return own.SD.errors.length ? Infinity : 0;
};
