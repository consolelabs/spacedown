// changes.js: marks the passages that are new since the document was last opened, and says
// what to remember for the next time. Setting: markChanges. Sets page.changes for the line on
// top (reading.js).
// Render time runs everywhere, page time only in the browser page. Keep nothing about a
// document in a file variable: pass it on through `page`. Hooks: docs/contract-r1.md.
(function (global) {
  "use strict";
  if (!global.SD) return;

  global.SD.register({ id: "changes", order: 20 });
})(typeof globalThis !== "undefined" ? globalThis : this);
