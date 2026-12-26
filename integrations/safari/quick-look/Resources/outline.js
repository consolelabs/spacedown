// outline.js: the outline of the Quick Look preview, a toolbar button that opens a list of
// the headings. Setting: outlineInPreview. The browser page has its own outline.
// Render time runs everywhere, page time only in the browser page. Keep nothing about a
// document in a file variable: pass it on through `page`. Hooks: docs/contract-r1.md.
(function (global) {
  "use strict";
  if (!global.SD) return;

  global.SD.register({ id: "outline", order: 15 });
})(typeof globalThis !== "undefined" ? globalThis : this);
