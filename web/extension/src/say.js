// say.js: the sentences under the icon.
"use strict";
const what = location.search.slice(1), line = document.querySelector("p"), button = document.querySelector("button");
const SAY = {
  nothing: "No article here. Open a story, then press again.",
  unread: "Spacedown cannot read this page. Any other article will do.",
  loading: "This page is still on its way. Spacedown opens with it.",
  early: "This page is not here yet. Press again when you see it.",
  closed: "The browser keeps this page to itself. Any article or Markdown file will do.",
  file: "To read files on this computer, turn on \u201cAllow access to file URLs\u201d."
};

function isIOSWebKit() {
  const ua = navigator.userAgent || "";
  return /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function save(file) {
  if (isIOSWebKit() && typeof navigator.share === "function" && typeof File === "function") {
    const mdFile = new File([file.text], file.name, { type: "text/markdown" });
    const data = { files: [mdFile], title: file.name };
    if (typeof navigator.canShare !== "function" || navigator.canShare(data)) {
      navigator.share(data).catch((err) => {
        if (err && err.name === "AbortError") return;
        if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          navigator.clipboard.writeText(file.text).catch(() => {});
        }
      });
      return;
    }
  }
  if (isIOSWebKit() && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    navigator.clipboard.writeText(file.text).catch(() => {});
    return;
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([file.text], { type: "text/markdown" }));
  link.download = file.name;
  link.click();
}

if (what === "saved") {
  chrome.runtime.sendMessage({ saving: true }).then((file) => {
    if (!file) return close();
    save(file);
    line.textContent = file.name + " is saved.";
  });
} else line.textContent = SAY[what] || SAY.closed;
if (what === "loading" || what === "early") setTimeout(close, 2600);

const hasChromeFileSwitch = chrome.extension && typeof chrome.extension.isAllowedFileSchemeAccess === "function" && !/^safari-web-extension:/i.test(location.protocol);
if (what === "file" && hasChromeFileSwitch) {
  button.hidden = false;
  button.textContent = "Show me the switch";
  button.onclick = () => chrome.tabs.create({ url: "chrome://extensions/?id=" + chrome.runtime.id });
}
