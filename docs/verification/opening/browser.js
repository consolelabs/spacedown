// browser.js: the page of the Quick Look panel, and a headless browser to look at it.
// Needs node 22 and a Chromium-family browser (SPACEDOWN_TEST_BROWSER names it).
const fs = require("fs"), os = require("os"), path = require("path");
const { spawn, execFileSync } = require("child_process");
const root = path.join(__dirname, "..", "..", "..");
const { loadCore } = require(path.join(root, "integrations/safari/quick-look/load-core.js"));
const res = (f) => fs.readFileSync(path.join(root, "integrations/safari/quick-look/Resources", f), "utf8");
const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml" };

const core = loadCore();
let head = "";
// The same parts in the same order as buildPreviewHTML, with the iA fonts embedded.
function panelPage(src, settings, dir) {
  if (!head) {
    const skin = execFileSync(path.join(root, "scripts/build-ql-skin")).toString().trim();
    head = "<style>" + res("katex.min.css") + "</style>" + fs.readFileSync(path.join(root, "assets/vscode-preview-head.html"), "utf8") +
      "<style>" + res("hljs-theme.css") + "</style><style>" + fs.readFileSync(skin, "utf8") + "</style><style>" + res("ql-settings.css") + "</style>";
    fs.unlinkSync(skin);
  }
  // What the host tells the core about pictures: is each one there, and how large is the file?
  const pictures = (srcs) => Object.fromEntries(srcs.map((s) => {
    if (/^(https?:)?\/\//.test(s)) return [s, { state: "web" }];
    const file = dir && path.join(dir, decodeURIComponent(s));
    return [s, file && fs.existsSync(file) ? { state: "ok", bytes: fs.statSync(file).size } : { state: "missing" }];
  }));
  const p = core.SD.render(src, settings || {}, { pictures });
  const body = p.body.replace(/(<img\b[^>]*?\bsrc=")([^"]*)"/g, (whole, a, target) => {
    const file = dir && path.join(dir, decodeURIComponent(target)), mime = MIME[path.extname(target).slice(1).toLowerCase()];
    return mime && !/:/.test(target) && fs.existsSync(file) ? a + "data:" + mime + ";base64," + fs.readFileSync(file).toString("base64") + '"' : whole;
  });
  return { html: '<!doctype html><html lang="en" ' + p.attrs + '><head><meta charset="utf-8">' +
    "<meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:\">" +
    "<style>body { margin: 0; padding: 16px 22px; }</style>" + head + "<style>" + p.css + "</style></head><body>" +
    p.chrome + p.top + body + "</body></html>", render: p };
}

async function launch() {
  const bin = process.env.SPACEDOWN_TEST_BROWSER;
  if (!bin) throw new Error("set SPACEDOWN_TEST_BROWSER to a Chromium-family browser");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sd-browser-"));
  const child = spawn(bin, ["--headless", "--remote-debugging-port=0", "--user-data-dir=" + dir, "--use-mock-keychain",
    "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const url = await new Promise((ok, no) => {
    let log = "";
    child.stderr.on("data", (d) => { log += d; const m = /ws:\/\/\S+/.exec(log); if (m) ok(m[0]); });
    child.on("exit", () => no(new Error("the browser ended: " + log)));
  });
  const ws = new WebSocket(url), waiting = {}, events = [];
  await new Promise((ok) => { ws.onopen = ok; });
  let n = 0;
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id) { const w = waiting[m.id]; delete waiting[m.id]; m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); }
    else events.filter((x) => x.method === m.method && x.session === m.sessionId).forEach((x) => { events.splice(events.indexOf(x), 1); x.ok(m.params); });
  };
  const send = (method, params, sessionId) => new Promise((ok, no) => { waiting[++n] = { ok, no }; ws.send(JSON.stringify({ id: n, method, params: params || {}, sessionId })); });
  async function tab(o) {
    o = Object.assign({ width: 820, height: 640, dark: false, scripts: true }, o);
    const ctx = o.context || (await send("Target.createBrowserContext")).browserContextId;
    const { targetId } = await send("Target.createTarget", { url: "about:blank", browserContextId: ctx });
    const { sessionId: s } = await send("Target.attachToTarget", { targetId, flatten: true });
    const call = (m, p) => send(m, p, s);
    await call("Page.enable");
    await call("Emulation.setDeviceMetricsOverride", { width: o.width, height: o.height, deviceScaleFactor: o.scale || 1, mobile: false });
    await call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: o.dark ? "dark" : "light" }] });
    if (!o.scripts) await call("Emulation.setScriptExecutionDisabled", { value: true });
    const t = {
      context: ctx, call,
      async go(url) { const done = new Promise((ok) => events.push({ method: "Page.loadEventFired", session: s, ok })); await call("Page.navigate", { url }); await done; await t.eval("document.fonts.ready.then(() => 1)"); },
      async eval(expression) {
        const r = await call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      },
      async click(x, y) { for (const type of ["mousePressed", "mouseReleased"]) await call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); await t.wait(60); },
      async clickOn(css) { const [x, y] = await t.eval(`(() => { const r = document.querySelector(${JSON.stringify(css)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`); await t.click(x, y); },
      wheel: async (x, y, deltaY) => { await call("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX: 0, deltaY }); await t.wait(250); },
      wait: (ms) => new Promise((ok) => setTimeout(ok, ms)),
      async shot(file) { const r = await call("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(file, Buffer.from(r.data, "base64")); },
      close: () => send("Target.closeTarget", { targetId })
    };
    return t;
  }
  return { tab, close() { ws.close(); child.removeAllListeners("exit"); child.kill(); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { /* still closing */ } } };
}
module.exports = { root, core, panelPage, launch };
