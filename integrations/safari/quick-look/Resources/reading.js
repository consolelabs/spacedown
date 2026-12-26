// reading.js: the page itself. The line on top (topLine), wide tables (wideTables), wrapped
// code (wrapCode), and always on: a box for a missing picture, the sticky table header, a
// larger picture on click, the copy button of the browser page.
// Render time runs everywhere, page time only in the browser page. Keep nothing about a
// document in a file variable: pass it on through `page`. Hooks: docs/contract-r1.md.
(function (global) {
  "use strict";
  if (!global.SD) return;

  global.SD.register({ id: "reading", order: 30 });
})(typeof globalThis !== "undefined" ? globalThis : this);
