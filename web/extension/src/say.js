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

function save(file) {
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

if (what === "file") {
  button.hidden = false;
  button.textContent = "Show me the switch";
  button.onclick = () => chrome.tabs.create({ url: "chrome://extensions/?id=" + chrome.runtime.id });
}
