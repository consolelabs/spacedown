// background.js: a press on the icon, and the page engine. It sees no page: text comes in, HTML
// goes out. Its policy (manifest.json) lets it ask for files of the extension and nothing else.
"use strict";

// The same worker.js as on the web page. It answers with postMessage, here a plain call.
let answer;
self.postMessage = (page) => { answer = page; };

const SAY = {
  nothing: "No article here. Open a story, then press again.",
  unread: "Spacedown cannot read this page. Any other article will do.",
  loading: "This page is still on its way. Spacedown opens with it.",
  early: "This page is not here yet. Press again when you see it.",
  closed: "The browser keeps this page to itself. Any article or Markdown file will do.",
  file: "To read files on this computer, turn on \u201cAllow access to file URLs\u201d."
};

let pelePromise = null;
function loadPele() {
  if (self.pele) return Promise.resolve();
  if (pelePromise) return pelePromise;
  if (typeof document === "undefined") return Promise.resolve();
  pelePromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "pele.js";
    s.onload = () => resolve();
    s.onerror = () => { pelePromise = null; reject(new Error("pele load failed")); };
    (document.head || document.documentElement).appendChild(s);
  });
  return pelePromise;
}

function renderSync(job) {
  self.onmessage({ data: job });
  return answer;
}

function render(job) {
  if (!self.pele && job && typeof job.text === "string" && /mermaid/i.test(job.text) && typeof document !== "undefined") {
    return loadPele().then(() => renderSync(job), () => renderSync(job));
  }
  return renderSync(job);
}

async function font(file) {
  const bytes = new Uint8Array(await (await fetch(chrome.runtime.getURL(file))).arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}

let memorySaving = null;
function sessionStore() {
  try { return chrome.storage && chrome.storage.session ? chrome.storage.session : null; } catch (e) { return null; }
}
async function savePending(file) {
  memorySaving = file;
  const store = sessionStore();
  if (store && typeof store.set === "function") {
    try { await store.set({ saving: file }); } catch (e) { /* in-memory fallback */ }
  }
}
async function takePending() {
  const store = sessionStore();
  if (store && typeof store.get === "function") {
    try {
      const data = await store.get("saving");
      if (data && data.saving != null) {
        memorySaving = null;
        if (typeof store.remove === "function") await store.remove("saving").catch(() => {});
        return data.saving;
      }
    } catch (e) { /* in-memory fallback */ }
  }
  const file = memorySaving;
  memorySaving = null;
  return file;
}

function showToast(text) {
  const old = document.querySelector("spacedown-toast");
  if (old) old.remove();
  const host = document.createElement("spacedown-toast");
  const root = host.attachShadow({ mode: "closed" });
  const box = document.createElement("div");
  box.setAttribute("role", "status");
  box.textContent = text;
  box.style.cssText = "position:fixed;left:50%;bottom:max(24px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:2147483647;max-width:min(360px,calc(100vw - 32px));padding:10px 16px;border-radius:12px;background:#1c1c1e;color:#f5f5f7;border:1px solid rgba(255,255,255,.16);font:14px/1.4 -apple-system,system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.28);cursor:pointer;text-align:center;";
  root.appendChild(box);
  document.documentElement.appendChild(host);
  const done = () => host.remove();
  box.addEventListener("click", done);
  setTimeout(done, 3200);
}

async function inlineToast(tab, text) {
  await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: showToast, args: [text] });
}

const onTheWay = new Map(); // tab -> when its press came. A second one meanwhile is the same press.
const LATE = 1500;          // ms without an answer: the page is still loading
chrome.action.onClicked.addListener(async (tab) => {
  if (onTheWay.has(tab.id)) { if (Date.now() - onTheWay.get(tab.id) > LATE) tell(tab, "loading"); return; }
  onTheWay.set(tab.id, Date.now());
  const late = setTimeout(tell, LATE, tab, "loading");
  try {
    // Once more when the browser refuses: the tab may just have gone to another page.
    const state = await press(tab).catch(() => new Promise((ok) => setTimeout(ok, 250)).then(() => press(tab)));
    if (state === "nothing") await tell(tab, "nothing");
    // Defuddle came and is not where it should be: an element of the site with the id "exports" has it.
    if (state === "article") await tell(tab, "unread");
  } catch (e) {
    let allowedFile = true;
    if (chrome.extension && typeof chrome.extension.isAllowedFileSchemeAccess === "function") {
      try { allowedFile = await chrome.extension.isAllowedFileSchemeAccess(); } catch (err) { allowedFile = true; }
    }
    const file = /^file:/.test(tab.url || "") && !allowedFile;
    // The tab did not show the page yet when the press came. Chrome does not let us in then, and it
    // does not make up for it later: a new press is needed.
    await tell(tab, file ? "file" : tab.status === "loading" ? "early" : "closed");
  } finally {
    clearTimeout(late);
    onTheWay.delete(tab.id);
  }
});

async function press(tab) {
  const target = { tabId: tab.id };
  const run = async (what) => (await chrome.scripting.executeScript({ target, ...what }))[0].result;
  // The page is there already: the same press goes back, or opens it again. An element of the site
  // with this id is not it.
  let state = await run({ injectImmediately: true, func: () => Object.hasOwn(self, "spacedown") ? self.spacedown.press() : "new" });
  if (state === "new") state = await run({ files: ["style.js", "document.js", "wall.js", "article.js", "page.js"] });
  if (state !== "article") return state;
  await run({ files: ["defuddle.js"] });
  return run({ func: () => self.spacedown.press(true) });
}

// One sentence under the icon, or an inline toast where action.openPopup is unavailable (Safari iOS).
async function tell(tab, what) {
  const page = "say.html?" + what;
  const canPopup = chrome.action && typeof chrome.action.openPopup === "function" && typeof chrome.action.setPopup === "function";
  try {
    if (!canPopup) throw new Error("openPopup unavailable");
    await chrome.action.setPopup({ tabId: tab.id, popup: page });
    await chrome.action.openPopup({ windowId: tab.windowId });
  } catch (e) {
    if (what !== "saved" && tab && tab.id != null) {
      try {
        await inlineToast(tab, SAY[what] || SAY.closed);
        return;
      } catch (err) { /* fall back to a tab when script injection is blocked */ }
    }
    if (chrome.tabs && typeof chrome.tabs.create === "function") {
      await chrome.tabs.create({ url: page, windowId: tab.windowId, index: tab.index + 1, openerTabId: tab.id });
    }
  } finally {
    if (chrome.action && typeof chrome.action.setPopup === "function" && tab && tab.id != null) {
      try { await chrome.action.setPopup({ tabId: tab.id, popup: "" }); } catch (e) { /* unsupported */ }
    }
  }
}

async function applyAround(target, mode) {
  const act = mode === "on" ? "insertCSS" : "removeCSS";
  try {
    await chrome.scripting[act]({ target, origin: "USER", files: ["around.css"] });
  } catch (e) {
    try { await chrome.scripting[act]({ target, files: ["around.css"] }); } catch (err) { /* ignore */ }
  }
}

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const tab = sender.tab, target = tab && { tabId: tab.id };
  if (message.render) {
    const out = render(message.render);
    if (out && typeof out.then === "function") { out.then(reply); return true; }
    reply(out);
  }
  else if (message.font) { font(message.font).then(reply); return true; }
  else if (message.around) { applyAround(target, message.around).then(() => reply()); return true; }
  else if (message.save) { savePending(message.save).then(() => tell(tab, "saved")); return true; }
  else if (message.saving) { takePending().then(reply); return true; }
  else if (/^https?:/i.test(message.link)) chrome.tabs.create({ url: message.link, windowId: tab.windowId, index: tab.index + 1, openerTabId: tab.id });
  return false;
});
