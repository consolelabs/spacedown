// diagrams.js: a ```mermaid block becomes a picture, drawn by Pele. The picture is an <img> with
// the SVG as its address: a browser runs no script, follows no link and loads nothing in there,
// and no style leaves it. What cannot be drawn, or not in time, stays code with one line below it.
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
  var UNESC = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" };
  var LARGE = " This diagram is very large.";
  var engine;

  // ---- Colours ----
  // A picture cannot see the colours and fonts of the page, so they are written into it. Paper and
  // ink of each theme, light then dark, from ql-settings.css. test-diagrams.js compares them.
  var COLOURS = {
    ia: ["#fcfcfc", "#1a1a1a", "#1a1a1a", "#cccccc"], magazine: ["#ffffff", "#1f2124", "#17181a", "#d4d6d9"],
    // E-ink draws on the ground of a code block, and its boxes have the paper (INKS).
    "eink-paper": ["#e9e5db", "#111111", "#232320", "#d8d7d0"], eink: ["#dfe0da", "#111111", "#232320", "#d8d7d0"],
    tm: ["#ffffff", "#282828", "#1b1a19", "#e6e2dc"], paper: ["#fbfaf7", "#242321", "#1f1e1c", "#e4e1da"],
    read: ["#fcfcfc", "#1f1f1f", "#1a1a1a", "#d6d6d6"], mono: ["#fcfcfc", "#1a1a1a", "#1a1a1a", "#cccccc"]
  };
  var GREYS = [
    { muted: "#63636a", line: "#5a5a60", surface: "#f1f1f3", "surface-alt": "#e6e6e9", border: "#b4b4ba", accent: "#5a5a60" },
    { muted: "#9b9ba3", line: "#a9a9b0", surface: "#2b2b2e", "surface-alt": "#38383b", border: "#5f5f65", accent: "#a9a9b0" }
  ];
  function inks(paper) {
    return [
      { muted: "#55554f", line: "#2d2e29", surface: paper, "surface-alt": "#d0cfc8", border: "#2d2e29", accent: "#2d2e29" },
      { muted: "#9e9d95", line: "#a9a8a0", surface: "#191917", "surface-alt": "#3a3a35", border: "#8f8e86", accent: "#a9a8a0" }
    ];
  }
  var INKS = { "eink-paper": inks("#f2efe7"), eink: inks("#e8e9e4") };
  // The parts of a chart. No blue: that is the colour of a new passage.
  var SERIES = ["#8a8a90", "#b08a4f", "#6f9a78", "#b5746a", "#8d7a98", "#a3a35a", "#7a6a5c", "#c2a27c"];
  // E-ink prints them grey: eight greys, no two alike side by side.
  var GREY_SERIES = ["#5c5c56", "#a9a8a2", "#7d7c75", "#bdbcb6", "#6c6c65", "#9b9a94", "#8c8b85", "#b3b2ac"];
  var FONTS = "--pele-font:-apple-system,system-ui,sans-serif;--pele-font-mono:ui-monospace,Menlo,monospace";

  function style(cfg, dark) {
    var set = COLOURS[cfg.theme] || COLOURS.ia, ink = INKS[cfg.theme], grey = (ink || GREYS)[dark ? 1 : 0];
    var out = "--pele-bg:" + set[dark ? 2 : 0] + ";--pele-fg:" + set[dark ? 3 : 1];
    for (var name in grey) out += ";--pele-" + name + ":" + grey[name];
    (ink ? GREY_SERIES : SERIES).forEach(function (c, i) { out += ";--pele-series-" + (i + 1) + ":" + c; });
    return "<style>svg{" + out + ";" + FONTS + "}</style>";
  }

  // ---- The words of a diagram, for a reader who cannot see it ----
  var KINDS = { flowchart: "Flow chart", sequence: "Sequence diagram", "class": "Class diagram", state: "State diagram",
    er: "Entity relationship diagram", gantt: "Gantt chart", pie: "Pie chart", mindmap: "Mind map", gitGraph: "Git graph",
    timeline: "Timeline", journey: "User journey", quadrantChart: "Quadrant chart", xychart: "Chart", kanban: "Kanban board",
    sankey: "Sankey diagram", requirement: "Requirement diagram" };
  var MAX_ALT = 300;

  function decode(s) {
    return s.replace(/&(amp|lt|gt|quot|#39);/g, function (m, name) { return UNESC[name]; });
  }

  function words(svg, type) {
    var nodes = [], arrows = [], open = [], seen = Object.create(null), re = /<g\b([^>]*)>|<\/g>|<text\b[^>]*>([\s\S]*?)<\/text>/g, m;
    while ((m = re.exec(svg))) {
      if (m[0] === "</g>") open.pop();
      else if (m[2] === undefined) { if (!/\/$/.test(m[1])) open.push(/pele-edge-labels/.test(m[1])); }
      else {
        var text = decode(m[2].replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
        // Numbers without a word are the marks of an axis.
        if (!text || seen[text] || /^[\d.,:%\s-]+$/.test(text)) continue;
        seen[text] = 1;
        (open.indexOf(true) >= 0 ? arrows : nodes).push(text);
      }
    }
    var all = (type === "flowchart" ? nodes : nodes.concat(arrows)).join(", ");
    return (KINDS[type] || "Diagram") + (all ? ": " + (all.length > MAX_ALT ? all.slice(0, MAX_ALT) + "..." : all) : "");
  }

  // ---- Drawing ----
  function load() {
    if (engine !== undefined) return engine;
    engine = null;
    var text = typeof global.SD_ENGINE === "function" ? global.SD_ENGINE("pele") : null;
    // The script is strict, so its one variable does not outlive the call: its value is the result.
    if (typeof text === "string" && text) engine = (0, eval)(text + "\n;pele");
    return engine;
  }

  // { svg, width, height, alt } or, when it cannot be drawn, { why }.
  function draw(source, now) {
    if (source.length > MAX_TEXT) return { why: LARGE };
    try {
      // Pele 1.13.0 is said to cut an emoji in half in Apple's script engine (its issue 148; not so
      // on macOS 27.3), so each one goes in as a private character and comes back out as itself.
      var pairs = [], key = function (pair) {
        var i = pairs.indexOf(pair);
        return String.fromCharCode(0xf000 + (i < 0 ? pairs.push(pair) - 1 : i) % 0x800);
      };
      source = source.replace(/[\uf000-\uf7ff]/g, " ").replace(/[\ud800-\udbff][\udc00-\udfff]/g, key);
      var got = load() && engine.render(source, { links: false, images: false, limit: MAX_TEXT, maxEdges: MAX_EDGES, outputLimit: MAX_PICTURE, now: now });
      var svg = got && got.svg;
      if (typeof svg !== "string" || !/^<svg\s/.test(svg) || !/<\/svg>\s*$/.test(svg) || !(got.width > 0 && got.height > 0)) return { why: "" };
      svg = svg.replace(/[\uf000-\uf7ff]/g, function (c) { return pairs[c.charCodeAt(0) - 0xf000] || ""; });
      // Half a pair in the document itself makes this throw: the block stays code.
      encodeURIComponent(svg);
      return { svg: svg, width: Math.ceil(got.width), height: Math.ceil(got.height), alt: words(svg, got.type) };
    } catch (e) {
      if (e && e.code === "limit") return { why: LARGE };
      return { why: e && e.code === "syntax" && e.line > 0 ? " Line " + Math.floor(e.line) + " is not finished yet." : "" };
    }
  }

  function address(svg, cfg, dark) {
    var at = svg.indexOf(">") + 1;
    return "data:image/svg+xml," + encodeURIComponent(svg.slice(0, at) + style(cfg, dark) + svg.slice(at)).replace(/'/g, "%27");
  }

  // The label makes it larger on a click, as reading.js does for a picture; it leaves this one alone.
  function figure(got, source, cfg) {
    var esc = global.SD.escape, dark = cfg.surface !== "cli" && cfg.appearance === "dark";
    // The themes of the browser page follow the Mac, whatever the setting says.
    var both = cfg.surface === "cli" || cfg.appearance === "system";
    return '<p class="sd-diagram"><span class="sd-draw" style="--sd-wide:' + got.width + ";--sd-high:" + got.height +
      '"><label class="sd-pic"><input type="checkbox" aria-label="Larger picture"><picture>' +
      (both ? '<source media="screen and (prefers-color-scheme:dark)" srcset="' + address(got.svg, cfg, true) + '">' : "") +
      '<img alt="' + esc(got.alt) + '" width="' + got.width + '" height="' + got.height + '" data-sd-code="' + esc(source) +
      '" src="' + address(got.svg, cfg, dark) + '"></picture></label></span></p>';
  }

  // ---- The look ----
  // --sd-w: its own width. Wider than the column: the column. Wider than one and a half columns:
  // the window. A percentage is of the column here and in the margin that centres it.
  var OPEN = ".sd-diagram label:has(>input:checked)";
  function css(cfg) {
    var soft = "--sd-soft:#9b9ba3";
    return ".sd-draw{--sd-own:calc(var(--sd-wide)*1px);--sd-window:calc(100vw - 58px);--sd-w:min(var(--sd-own),max(100%,min(var(--sd-window),(var(--sd-own) - 150%)*9999)));" +
      "display:block;width:var(--sd-w);margin-left:calc(50% - var(--sd-w)/2)}" +
      (cfg.surface === "cli" ? "html.sd-has-toc:not(.sd-toc-collapsed) .sd-draw{--sd-window:calc(100vw - 312px)}" : "") +
      (cfg.wideTables ? "" : ".sd-draw{--sd-window:100%!important}") +
      ":is(li,blockquote,details,td,th,.sd-mdx) .sd-draw{--sd-window:100%!important}" +
      "@media print{.sd-draw{--sd-window:100%!important}}" +
      ".sd-diagram{text-indent:0}.sd-diagram label{display:block;cursor:zoom-in}" +
      ".sd-diagram img{display:block;width:100%;max-width:none;height:auto;margin:0;filter:none!important}" +
      ".sd-diagram input{position:absolute;width:1px;height:1px;margin:0;opacity:0;pointer-events:none}" +
      ".sd-diagram input:focus-visible+picture{display:block;outline:2px solid var(--ql-accent);outline-offset:3px}" +
      ".sd-undrawn{--sd-soft:#63636a;display:block;margin:-1.5em 0 1.8em;background:none;font:inherit;font-size:.76em;color:var(--sd-soft)}" +
      '@media (prefers-color-scheme:dark){:root:not([data-sd-appearance="light"]) .sd-undrawn{' + soft + "}}" +
      ':root[data-sd-appearance="dark"] .sd-undrawn{' + soft + "}" +
      // As large as the window holds, and never below its own size: then it scrolls.
      "@media screen{" + OPEN + "{position:fixed;inset:0;z-index:2000;display:flex;box-sizing:border-box;padding:14px;overflow:auto;" +
      "background:var(--ql-paper);cursor:zoom-out}" + OPEN + " picture{flex:none;margin:auto;" +
      "width:max(var(--sd-own),min(100vw - 28px,(100vh - 28px)*var(--sd-wide)/var(--sd-high)))}}";
  }

  global.SD.register({
    id: "diagrams",
    order: 6,
    transform: function (html, cfg, page) {
      if (html.indexOf('class="language-mermaid"') < 0 || page.facts.bodyOnly) return html;
      var end = Date.now() + MAX_TIME, left = MAX_PAGE;
      return html.replace(BLOCK, function (whole, body) {
        var source = decode(body.replace(/<[^>]*>/g, "")).replace(/\n$/, "");
        if (!source.trim()) return whole;
        page.diagrams = true;
        var got = Date.now() > end || left <= 0 ? { why: LARGE } : draw(source, page.facts.now);
        // <samp>: X-ray does not look for words in it.
        if (!got.svg) return whole + '<samp class="sd-undrawn sd-aside">Shown as code.' + got.why + "</samp>";
        var out = figure(got, source, cfg);
        left -= out.length;
        return out;
      });
    },
    css: function (cfg, page) { return page.diagrams ? css(cfg) : ""; }
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
