// background.js: a press on the icon, and the page engine. It sees no page: text comes in, HTML
// goes out. Its policy (manifest.json) lets it ask for files of the extension and nothing else.
"use strict";

// The same worker.js as on the web page. It answers with postMessage, here a plain call.
let answer;
self.postMessage = (page) => { answer = page; };
importScripts("worker.js");
// worker.js asks for the diagram engine only when a document has a diagram. A script that comes
// that late has to be known since the extension was installed.
self.addEventListener("install", () => importScripts("pele.js"));

function render(job) {
  self.onmessage({ data: job });
  return answer;
}

async function font(file) {
  const bytes = new Uint8Array(await (await fetch(chrome.runtime.getURL(file))).arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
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
    const file = /^file:/.test(tab.url || "") && !(await chrome.extension.isAllowedFileSchemeAccess());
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

// One sentence under the icon. The page of the person stays as it is.
async function tell(tab, what) {
  const page = "say.html?" + what;
  try {
    await chrome.action.setPopup({ tabId: tab.id, popup: page });
    await chrome.action.openPopup({ windowId: tab.windowId });
  } catch (e) { // an older browser, or no window in front
    await chrome.tabs.create({ url: page, windowId: tab.windowId, index: tab.index + 1, openerTabId: tab.id });
  } finally {
    await chrome.action.setPopup({ tabId: tab.id, popup: "" });
  }
}

let saving = null;
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const tab = sender.tab, target = tab && { tabId: tab.id };
  if (message.render) reply(render(message.render));
  else if (message.font) { font(message.font).then(reply); return true; }
  else if (message.around) chrome.scripting[message.around === "on" ? "insertCSS" : "removeCSS"]({ target, origin: "USER", files: ["around.css"] }).then(() => reply(), () => reply());
  else if (message.save) { saving = message.save; tell(tab, "saved"); }
  else if (message.saving) { reply(saving); saving = null; }
  else if (/^https?:/i.test(message.link)) chrome.tabs.create({ url: message.link, windowId: tab.windowId, index: tab.index + 1, openerTabId: tab.id });
  return !!message.around;
});
