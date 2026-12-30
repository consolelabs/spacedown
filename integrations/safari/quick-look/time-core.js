// time-core.js: does the core read a document in steady time? For the tests. The preview runs scripts
// without a compiler, and node hides what is slow there, so this uses the script engine of macOS
// with its compiler off. It counts processor time and never the clock on the wall: beside other
// programs that come and go, the clock said 0.4 to 21 times for a text that takes 5 to 6 times the work.
// Without that engine: node, and 2 seconds.
//   timesPlain(src, name) -> how many times the work of ordinary text of that length, or Infinity: stopped, or an error
//   work() -> milliseconds of processor time this process has used, for what node itself runs
"use strict";
const fs = require("fs"), os = require("os"), path = require("path"), vm = require("vm"), cp = require("child_process");
const { loadCore } = require("./load-core");
const JSC = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc";
const RES = path.join(__dirname, "Resources");
const ROUNDS = 5, LONG = 4e5;

const SCRIPT = `
var res = arguments[0] + "/", src = read(arguments[1]), name = arguments[2];
read(res + "load-order.txt").split("\\n").forEach(function (f) { if (/\\.js$/.test(f.trim())) load(res + f.trim()); });
function show(text) { SD.render(text, {}, { now: 1, name: name }); }
show("Some words.\\n\\n".repeat(200));
if (src) show(src);
if (SD.errors.length) throw new Error(SD.errors[0]);`;
const LINE = "We walk to the harbor in the **morning** and look at the boats.\n\n";

exports.work = function () { const used = process.cpuUsage(); return (used.user + used.system) / 1000; };

// The seconds of the processor for one run on the text of that file. A run that needs over 30 is stopped.
function seconds(dir, file, name) {
  const run = cp.spawnSync("/bin/bash", ["-c", 'ulimit -t 30; TIMEFORMAT="%3U %3S"; time "$@" >/dev/null 2>&1', "time-core",
    JSC, "--useJIT=false", path.join(dir, "run.js"), "--", RES, path.join(dir, file), name], { encoding: "utf8", env: Object.assign({}, process.env, { LC_ALL: "C" }) });
  const used = run.stderr.trim().split("\n").pop().split(" ").map(Number);
  return run.status === 0 ? used[0] + used[1] : Infinity;
}

exports.timesPlain = function (src, name) {
  if (fs.existsSync(JSC)) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "time-core-")), least = { none: Infinity, plain: Infinity, it: Infinity };
    // The ordinary text is long, because a few milliseconds more or less would move the answer.
    const plain = LINE.repeat(Math.ceil(Math.max(src.length, LONG) / LINE.length));
    try {
      fs.writeFileSync(path.join(dir, "run.js"), SCRIPT);
      Object.entries({ none: "", plain, it: src }).forEach(([file, text]) => fs.writeFileSync(path.join(dir, file), text));
      // A busy machine or a slow core only ever adds, so the least of a few runs is the closest. The
      // three take turns. A text that is slow by itself is slow in each round.
      for (let i = 0; i < ROUNDS; i++) for (const file in least) {
        const took = seconds(dir, file, name);
        if (took === Infinity) return Infinity;
        least[file] = Math.min(least[file], took);
      }
      return Math.round((least.it - least.none) / (least.plain - least.none) * plain.length / src.length * 10) / 10;
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  const own = loadCore();
  own.SRC = src;
  own.NAME = name;
  try { vm.runInContext("SD.render(SRC, {}, { now: 1, name: NAME })", own, { timeout: 2000 }); } catch (e) { return Infinity; }
  return own.SD.errors.length ? Infinity : 0;
};
