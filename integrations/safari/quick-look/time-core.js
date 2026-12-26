// time-core.js: how long the core takes for one document, for the tests. The preview runs scripts
// without a compiler, and node hides what is slow there, so this uses the script engine of macOS
// with its compiler off. Where that is missing: node, which finds the worst cases only.
//   msToRender(src, name, limit) -> milliseconds, or Infinity: stopped at the limit, or an error
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm"), cp = require("child_process");
const { loadCore } = require("./load-core");
const JSC = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc";
const RES = path.join(__dirname, "Resources");

const SCRIPT = `
var res = arguments[0] + "/";
read(res + "load-order.txt").split("\\n").forEach(function (f) { if (/\\.js$/.test(f.trim())) load(res + f.trim()); });
var src = read(arguments[1]), from = Date.now();
SD.render(src, {}, { now: 1, name: arguments[2] });
print(SD.errors.length ? "error" : Date.now() - from);`;

exports.msToRender = function (src, name, limit) {
  if (fs.existsSync(JSC)) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "time-core-"));
    try {
      fs.writeFileSync(path.join(dir, "doc"), src);
      fs.writeFileSync(path.join(dir, "run.js"), SCRIPT);
      const said = cp.execFileSync(JSC, ["--useJIT=false", path.join(dir, "run.js"), "--", RES, path.join(dir, "doc"), name],
        { encoding: "utf8", timeout: limit + 2000, stdio: ["ignore", "pipe", "ignore"] });
      const ms = +said.trim().split("\n").pop();
      return ms <= limit ? ms : Infinity;
    } catch (e) { return Infinity; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  const own = loadCore(), from = Date.now();
  own.SRC = src;
  own.NAME = name;
  try { vm.runInContext("SD.render(SRC, {}, { now: 1, name: NAME })", own, { timeout: limit }); } catch (e) { return Infinity; }
  return own.SD.errors.length ? Infinity : Date.now() - from;
};
