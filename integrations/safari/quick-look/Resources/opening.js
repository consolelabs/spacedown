// opening.js: how a document opens. The height of the preview window (fitWindow), and going
// on where the reader stopped in the browser page (resumeReading).
// Render time runs everywhere, page time only in the browser page. Keep nothing about a
// document in a file variable: pass it on through `page`. Hooks: docs/contract-r1.md.
(function (global) {
  "use strict";
  if (!global.SD) return;

  global.SD.register({ id: "opening", order: 40 });
})(typeof globalThis !== "undefined" ? globalThis : this);
