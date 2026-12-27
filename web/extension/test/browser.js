// browser.js: a browser of our own with the extension in it, and a way to press its icon. It talks
// over a pipe, so it can only ever reach the browser it started. browser-test.js and look.js use it.
const fs = require("fs"), os = require("os"), path = require("path");
const { spawn } = require("child_process");
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
// Chrome lets an extension in once the tab shows the page. A press before the first paint is refused, so
// every page of the tests has something to see.
const painted = "performance.getEntriesByType('paint').length > 0";

async function launch(extension) {
  const bin = process.env.SPACEDOWN_TEST_BROWSER;
  if (!bin) throw new Error("set SPACEDOWN_TEST_BROWSER to a Chromium-family browser");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sd-ext-browser-")), downloads = path.join(dir, "downloads");
  fs.mkdirSync(downloads);
  const child = spawn(bin, ["--headless=new", "--remote-debugging-pipe", "--enable-unsafe-extension-debugging", "--user-data-dir=" + dir,
    "--use-mock-keychain", "--ignore-certificate-errors", "--host-resolver-rules=MAP *.spacedown-test.org 127.0.0.1", "--no-first-run", "--lang=en-US", "--window-size=1100,800", "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] });
  const waiting = {}, seen = [];
  let n = 0, rest = "";
  child.stdio[4].on("data", (part) => {
    rest += part;
    for (let i; (i = rest.indexOf("\0")) >= 0; rest = rest.slice(i + 1)) {
      const m = JSON.parse(rest.slice(0, i));
      if (m.id) { const w = waiting[m.id]; delete waiting[m.id]; m.error ? w.no(new Error(w.method + ": " + m.error.message)) : w.ok(m.result); } else seen.push(m);
    }
  });
  const send = (method, params, sessionId) => new Promise((ok, no) => { waiting[++n] = { ok, no, method }; child.stdio[3].write(JSON.stringify({ id: n, method, params: params || {}, sessionId }) + "\0"); });
  const targets = async () => (await send("Target.getTargets", { filter: [{}] })).targetInfos;
  const { id } = await send("Extensions.loadUnpacked", { path: path.resolve(extension) });
  // The icon answers once the browser has installed the background script. A press before that meets nobody.
  async function ready() {
    for (const end = Date.now() + 60000; Date.now() < end; await wait(60)) {
      const t = (await targets()).find((t) => t.type === "service_worker" && t.url.includes(id));
      // The old one may still be listed, and hang: it gets 2 s to answer.
      if (t && await Promise.race([wait(2000), inExtension(t, "chrome.action.onClicked.hasListeners() && !!self.registration.active && self.registration.active.state === 'activated'").catch(() => false)])) return wait(300);
    }
    throw new Error("the background script did not start");
  }
  // Loaded again, as after an update: the new background script is there when this comes back.
  async function reload() { await send("Extensions.loadUnpacked", { path: path.resolve(extension) }); await ready(); }
  await ready();
  await send("Browser.setDownloadBehavior", { behavior: "allow", downloadPath: downloads });

  async function open(url, o) {
    o = Object.assign({ width: 1100, height: 800, dark: false, wait: 0 }, o);
    const { targetId } = await send("Target.createTarget", { url: "about:blank", newWindow: true }); // the press goes to the tab in front
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const to = (method, params) => send(method, params, sessionId);
    // Every page has a window of its own here, so its tab is the one in that window.
    const windowOf = async (t) => (await send("Browser.getWindowForTarget", { targetId: t }).catch(() => ({}))).windowId, own = await windowOf(targetId);
    let tab;
    for (const t of await targets()) if (t.type === "tab" && await windowOf(t.targetId) === own) tab = t.targetId;
    if (!tab) throw new Error("no tab for " + url);
    await to("Page.enable"); await to("DOM.enable"); await to("Runtime.enable");
    if (process.env.SPACEDOWN_TEST_SLOW) await to("Emulation.setCPUThrottlingRate", { rate: Number(process.env.SPACEDOWN_TEST_SLOW) });
    await to("Emulation.setDeviceMetricsOverride", { width: o.width, height: o.height, deviceScaleFactor: o.scale || 1, mobile: false });
    await to("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: o.dark ? "dark" : "light" }] });
    await to("Page.navigate", { url });
    await wait(o.wait);
    const page = {
      targetId, to,
      // In the world of the site.
      async site(js) {
        const r = await to("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(js.slice(0, 60) + ": " + (r.exceptionDetails.exception || {}).description);
        return r.result.value;
      },
      // In our page: `root` is its closed tree. null when it is not there.
      async ours(js) {
        const { root } = await to("DOM.getDocument", { depth: -1, pierce: true });
        const find = (node) => node.localName === "spacedown-page" ? node : (node.children || []).map(find).find(Boolean);
        const host = find(root);
        if (!host || !host.shadowRoots) return null;
        const { object } = await to("DOM.resolveNode", { backendNodeId: host.shadowRoots[0].backendNodeId });
        const r = await to("Runtime.callFunctionOn", { objectId: object.objectId, functionDeclaration: `async function () { const root = this; ${js} }`, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(js.slice(0, 60) + ": " + (r.exceptionDetails.exception || {}).description);
        return r.result.value;
      },
      async until(js, ms) {
        for (const end = Date.now() + (ms || 30000); Date.now() < end; await wait(60)) { const v = await page.ours(js).catch(() => null); if (v) return v; }
        return null;
      },
      // The same in the world of the site.
      async siteUntil(js, ms) {
        for (const end = Date.now() + (ms || 30000); Date.now() < end; await wait(60)) { const v = await page.site(js).catch(() => null); if (v) return v; }
        return null;
      },
      // Our page goes, however slow the machine is.
      async gone(ms) {
        for (const end = Date.now() + (ms || 30000); Date.now() < end; await wait(60)) if (await page.siteUntil("!document.querySelector('spacedown-page') && 1", 60)) return true;
        return false;
      },
      // The way back with the icon. Two presses within 0.35 s are one, so it takes its time first.
      async leave() { await wait(400); await page.press(); const gone = await page.gone(); await wait(400); return gone; },
      // A press on the icon.
      async press() { await send("Extensions.triggerAction", { id, targetId: tab }); },
      async read() { await page.press(); return page.until("return root.querySelector('[data-view=page]') && 1", o.patience); },
      async click(selector) {
        const at = await page.ours(`const r = root.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]`);
        for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) await to("Input.dispatchMouseEvent", { type, x: at[0], y: at[1], button: type === "mouseMoved" ? "none" : "left", clickCount: 1 });
      },
      async type(name, code) { for (const type of ["keyDown", "keyUp"]) await to("Input.dispatchKeyEvent", { type, key: name, code: name, windowsVirtualKeyCode: code }); },
      async picture(file) { fs.writeFileSync(file, Buffer.from((await to("Page.captureScreenshot", { format: "png" })).data, "base64")); },
      async paper() { return Buffer.from((await to("Page.printToPDF")).data, "base64"); },
      errors: () => seen.filter((m) => m.sessionId === sessionId && m.method === "Runtime.exceptionThrown").map((m) => (m.params.exceptionDetails.exception || {}).description || m.params.exceptionDetails.text),
      close: () => send("Target.closeTarget", { targetId }),
    };
    // On a busy machine the page comes later than the wait above.
    for (const end = Date.now() + 40000; Date.now() < end && url !== "about:blank"; await wait(60)) if (await page.site("location.href !== 'about:blank' && document.readyState === 'complete' && " + painted).catch(() => false)) break;
    page.url = await page.site("location.href").catch(() => url);
    return page;
  }
  async function inExtension(target, js) {
    const { sessionId } = await send("Target.attachToTarget", { targetId: target.targetId, flatten: true });
    const r = await send("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true }, sessionId);
    await send("Target.detachFromTarget", { sessionId });
    return r.result.value;
  }
  // The sentence under the icon that fits: a popup, or a tab where the browser shows no popup. On a slow
  // machine "still on its way" may come before it. None: the last one that was seen.
  async function said(fits, ms) {
    let last = "";
    for (const end = Date.now() + (ms || 30000); Date.now() < end; await wait(80)) {
      const t = (await targets()).find((x) => x.url.startsWith(`chrome-extension://${id}/say.html`) && x.type !== "tab");
      const text = t && await inExtension(t, "document.querySelector('p').textContent + '|' + (document.querySelector('button').hidden ? '' : document.querySelector('button').textContent)").catch(() => "");
      if (!text || text === "|") continue;
      last = text;
      if (fits.test(text)) { await wait(200); await send("Target.closeTarget", { targetId: t.targetId }).catch(() => 0); break; }
    }
    return last;
  }
  return {
    id, path: path.resolve(extension), send, targets, open, reload, said, seen, wait, painted,
    // The words of a file, once it is saved.
    async saved(name, ms) {
      const file = path.join(downloads, name);
      for (const end = Date.now() + (ms || 20000); Date.now() < end; await wait(60)) if (fs.existsSync(file) && fs.statSync(file).size) return fs.readFileSync(file, "utf8");
      return null;
    },
    async background(js) { return inExtension((await targets()).find((t) => t.type === "service_worker" && t.url.includes(id)), js); },
    async close() { child.kill(); await wait(400); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); },
  };
}
module.exports = { launch, wait };
