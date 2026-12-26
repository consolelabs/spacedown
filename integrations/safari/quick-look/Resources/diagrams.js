// diagrams.js: a ```mermaid block becomes a picture, drawn by Pele. The picture is an <img> with
// the SVG as its address: a browser runs no script, follows no link and loads nothing in there,
// and no style leaves it. What cannot be drawn, or not in time, stays code.
// The engine is large, so the host keeps it packed and gives it only when a document has a
// diagram: SD_ENGINE(name) returns the text of the script, or null.
(function (global) {
  "use strict";
  if (!global.SD) return;

  var BLOCK = /<pre><code class="language-mermaid">([\s\S]*?)<\/code><\/pre>/g;
  // One diagram: characters of its text, arrows, characters of its picture. The page: milliseconds
  // and characters for all of them. There is no way to stop a script in the preview, so the first
  // two keep one diagram short and the clock is asked between two.
  var MAX_TEXT = 16384, MAX_EDGES = 500, MAX_PICTURE = 1e6, MAX_TIME = 1500, MAX_PAGE = 4e6;
  var OPTIONS = { links: false, images: false, limit: MAX_TEXT, maxEdges: MAX_EDGES, outputLimit: MAX_PICTURE };
  var UNESC = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };
  var engine;

  function load() {
    if (engine !== undefined) return engine;
    engine = null;
    var text = typeof global.SD_ENGINE === "function" ? global.SD_ENGINE("pele") : null;
    // The script is strict, so its one variable does not outlive the call: its value is the result.
    if (typeof text === "string" && text) engine = (0, eval)(text + "\n;pele");
    return engine;
  }

  // The address of a picture of the diagram, or "" when it cannot be drawn.
  function picture(source) {
    if (!source.trim() || source.length > MAX_TEXT) return "";
    try {
      // Pele 1.13.0 is said to cut an emoji in half in Apple's script engine (its issue 148; not so
      // on macOS 27.3), so each one goes in as a private character and comes back out as itself.
      var pairs = [], key = function (pair) {
        var i = pairs.indexOf(pair);
        return String.fromCharCode(0xf000 + (i < 0 ? pairs.push(pair) - 1 : i) % 0x800);
      };
      source = source.replace(/[\uf000-\uf7ff]/g, " ").replace(/[\ud800-\udbff][\udc00-\udfff]/g, key);
      var svg = load() && engine.render(source, OPTIONS).svg;
      if (typeof svg !== "string" || !/^<svg\s/.test(svg) || !/<\/svg>\s*$/.test(svg)) return "";
      svg = svg.replace(/[\uf000-\uf7ff]/g, function (c) { return pairs[c.charCodeAt(0) - 0xf000] || ""; });
      // Half a pair in the document itself makes this throw: the block stays code.
      return "data:image/svg+xml," + encodeURIComponent(svg).replace(/'/g, "%27");
    } catch (e) { return ""; }
  }

  global.SD.register({
    id: "diagrams",
    order: 5,
    transform: function (html, cfg, page) {
      if (html.indexOf('class="language-mermaid"') < 0 || page.facts.bodyOnly) return html;
      var end = Date.now() + MAX_TIME, left = MAX_PAGE;
      return html.replace(BLOCK, function (whole, body) {
        if (Date.now() > end || left <= 0) return whole;
        var source = body.replace(/<[^>]*>/g, "").replace(/&(amp|lt|gt|quot|#39);/g, function (m, name) { return UNESC[name]; });
        var src = picture(source);
        if (!src) return whole;
        left -= src.length;
        page.diagrams = true;
        return '<div class="sd-diagram"><img alt="Diagram" src="' + src + '"></div>';
      });
    },
    css: function (cfg, page) {
      if (!page.diagrams) return "";
      var turn = ".sd-diagram img{filter:invert(1) hue-rotate(180deg)}";
      return ".sd-diagram{margin:1.2em 0}.sd-diagram img{display:block;margin:auto;max-width:100%;height:auto}" +
        "@media (prefers-color-scheme:dark){:root:not([data-sd-appearance=\"light\"]) " + turn + "}" +
        ":root[data-sd-appearance=\"dark\"] " + turn;
    }
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
