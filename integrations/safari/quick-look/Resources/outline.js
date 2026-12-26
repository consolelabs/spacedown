// outline.js: the outline of the Quick Look preview, a toolbar button that opens a list of
// the headings. Setting: outlineInPreview. The browser page has its own outline.
// With the setting on, a link in the document to one of its headings also finds it. With it off
// no heading has an id and the body is the one of 1.2, so such a link goes nowhere, as in 1.2.
// Render time runs everywhere, page time only in the browser page. Keep nothing about a
// document in a file variable: pass it on through `page`. Hooks: docs/contract-r1.md.
//
// The panel runs no script, so a hidden checkbox #sd-outline is the switch: the button is one
// label for it, and an invisible label over the page is the other, so a click beside the list
// closes it. A click on a heading is a plain link, and the list stays open.
(function (global) {
  "use strict";
  if (!global.SD) return;

  var SD = global.SD;
  var FEWEST = 3; // headings a document needs to get an outline
  var DEEPEST = 3; // the last heading level in the list
  var OURS = "body>", OPEN = OURS + "#sd-outline:checked ~ "; // a document may write the same names

  var LIGHT = "--sd-ol-btn:#e7e7e9;--sd-ol-btn-ink:#1a1a1a;--sd-ol-on:#1a1a1a;--sd-ol-on-ink:#fff;" +
    "--sd-ol-ground:#fff;--sd-ol-ink:#33363d;--sd-ol-hover:rgba(0,0,0,.06);" +
    "--sd-ol-shadow:0 0 0 .5px rgba(0,0,0,.2),0 10px 30px rgba(0,0,0,.2);";
  var DARK = "--sd-ol-btn:#38383b;--sd-ol-btn-ink:#e2e2e4;--sd-ol-on:#e2e2e4;--sd-ol-on-ink:#1a1a1a;" +
    "--sd-ol-ground:#2a2a2c;--sd-ol-ink:#d2d2d6;--sd-ol-hover:rgba(255,255,255,.1);" +
    "--sd-ol-shadow:0 0 0 .5px #000,inset 0 0 0 .5px rgba(255,255,255,.2),0 10px 30px rgba(0,0,0,.5);";

  // A heading that was jumped to stands clear of the toolbar.
  var CLEAR = "h1,h2,h3,h4,h5,h6{scroll-margin-top:44px}";

  var CSS = [
    ":root{" + LIGHT + "}",
    "@media (prefers-color-scheme:dark){:root:not([data-sd-appearance=\"light\"]){" + DARK + "}}",
    ":root[data-sd-appearance=\"dark\"]{" + DARK + "}",
    ".sd-ol-btn{padding:3px 9px;border:1px solid transparent;border-radius:4px;cursor:pointer;" +
      "background:var(--sd-ol-btn);color:var(--sd-ol-btn-ink);user-select:none;-webkit-user-select:none}",
    OPEN + ".sd-ql-toolbar .sd-ol-btn{background:var(--sd-ol-on);color:var(--sd-ol-on-ink)}",
    OURS + ".sd-ol-away," + OURS + ".sd-ol{display:none}",
    // Under the toolbar (10), over the page.
    OPEN + ".sd-ol-away{display:block;position:fixed;inset:0;z-index:8}",
    OPEN + ".sd-ol{display:block;position:fixed;top:38px;right:12px;z-index:9;box-sizing:border-box;" +
      "width:252px;max-height:calc(100vh - 50px);overflow-y:auto;overscroll-behavior:contain;padding:6px;" +
      "border-radius:10px;background:var(--sd-ol-ground);color:var(--sd-ol-ink);box-shadow:var(--sd-ol-shadow);" +
      "font:13px/1.35 -apple-system,BlinkMacSystemFont,sans-serif;letter-spacing:normal}",
    OURS + "#sd-outline ~ .sd-ol a{display:block;padding:5px 10px;border-radius:5px;color:inherit;" +
      "text-decoration:none;overflow-wrap:anywhere}",
    OURS + "#sd-outline ~ .sd-ol a:hover{background:var(--sd-ol-hover)}",
    OURS + "#sd-outline ~ .sd-ol .sd-ol-2{padding-left:22px}",
    OURS + "#sd-outline ~ .sd-ol .sd-ol-3{padding-left:34px}",
    OURS + "#sd-outline ~ .sd-ol .sd-ol-title{font-weight:600}",
    CLEAR,
    "@media print{" + OPEN + ".sd-ol-away," + OPEN + ".sd-ol{display:none}}"
  ].join("\n");

  // A heading with the id of a control: a link would stop at the control, so the heading gets
  // an id from SD.headings like one without.
  var TAKEN = /(<h[1-6]\b[^<>]*?)\sid\s*=\s*(["']?)sd-(?:outline|xray|present)\2(?=[\s\/>])/gi;

  function decode(s) {
    return s.replace(/&(amp|lt|gt|quot|#39);/g, function (w, n) {
      return { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" }[n];
    });
  }

  // { name: id } for the names a writer uses for a heading. GitHub: each space is a hyphen, only
  // letters, digits, - and _ stay. Our browser page: pandoc's rule. Repeats get -1, -2.
  function names(headings) {
    var all = Object.create(null);
    [function (t) { return t.replace(/[^\p{L}\p{M}\p{N}_\- ]/gu, "").replace(/ /g, "-"); },
      function (t) {
        return t.replace(/[^\p{L}\p{N}_\-. ]/gu, "").trim().replace(/ +/g, "-").replace(/^[^\p{L}]+/u, "") || "section";
      }].forEach(function (rule) {
      var seen = Object.create(null);
      headings.forEach(function (h) {
        var base = rule(h.text.toLowerCase()), n = seen[base] || 0;
        while (n && seen[base + "-" + n]) n++;
        var name = n ? base + "-" + n : base;
        seen[base] = n + 1;
        seen[name] = seen[name] || 1;
        if (name && !all[name]) all[name] = h.id;
      });
    });
    return all;
  }

  // Call fn(place of the tag, place of the value) for each attribute that starts as `written`,
  // ` name="`. The cleaner of the core writes tags in this one shape, with no "<", ">" or quote
  // in a value (test-sanitize.js), so the nearest "<" or ">" tells a tag from text.
  function eachAttr(html, written, fn) {
    for (var at = html.indexOf(written); at >= 0; at = html.indexOf(written, at + 1)) {
      var tag = html.lastIndexOf("<", at);
      if (tag >= 0 && html.lastIndexOf(">", at) < tag) fn(tag, at + written.length);
    }
  }

  // html with each link to a heading pointed at the id the heading has here, or null when there
  // is none. An id or a name the document wrote itself comes first.
  function jumps(html, headings) {
    if (html.indexOf(' href="#') < 0) return null;
    var own = Object.create(null), all = names(headings), found = false;
    [' id="', ' name="'].forEach(function (written) {
      eachAttr(html, written, function (tag, at) { own["#" + decode(html.slice(at, html.indexOf('"', at)))] = 1; });
    });
    var out = "", from = 0;
    eachAttr(html, ' href="#', function (tag, at) {
      var end = html.indexOf('"', at), name = decode(html.slice(at, end));
      if (!name || html.slice(tag, tag + 3) !== "<a ") return;
      try { name = decodeURIComponent(name); } catch (e) { /* as written */ }
      var id = own["#" + name] ? null : all[name] || all[name.toLowerCase()];
      if (!id) return;
      found = true;
      out += html.slice(from, at) + address(id);
      from = end;
    });
    return found ? out + html.slice(from) : null;
  }

  // The CLI builds nav#TOC for its own page, and a bare body gets nothing added.
  function wanted(cfg, page) {
    return cfg.outlineInPreview && cfg.surface !== "cli" && !page.facts.bodyOnly;
  }

  // The browser encodes the rest of the address itself; only a "%" would read as a code.
  function address(id) { return SD.escape(id.replace(/%/g, "%25")); }

  function link(heading, top) {
    return '<a class="sd-ol-' + (heading.level - top + 1) + (heading.level === 1 ? " sd-ol-title" : "") +
      '" href="#' + address(heading.id) + '">' + SD.escape(heading.text) + "</a>";
  }

  SD.register({
    id: "outline",
    order: 15,

    transform: function (html, cfg, page) {
      if (!wanted(cfg, page)) return html;
      var mayBeTaken = html.indexOf(' id="s') >= 0 || html.indexOf(' id="S') >= 0;
      var found = SD.headings(mayBeTaken ? html.replace(TAKEN, "$1") : html);
      var list = found.headings.filter(function (h) { return h.level <= DEEPEST && h.text.trim() !== ""; });
      var linked = jumps(found.html, found.headings);
      page.jumps = linked !== null;
      if (list.length >= FEWEST) page.outline = list;
      return linked || (page.outline ? found.html : html);
    },

    controls: function (cfg, page) {
      if (!page.outline) return "";
      var top = Math.min.apply(null, page.outline.map(function (h) { return h.level; }));
      return '<input type="checkbox" id="sd-outline" hidden>' +
        '<label class="sd-ol-away" for="sd-outline" aria-hidden="true"></label>' +
        '<nav class="sd-ol" aria-label="Outline">' +
        page.outline.map(function (h) { return link(h, top); }).join("") + "</nav>";
    },

    toolbar: function (cfg, page) {
      return page.outline
        ? '<label class="sd-ol-btn" for="sd-outline" title="Outline: the headings of this document">Outline</label>' : "";
    },

    css: function (cfg, page) { return page.outline ? CSS : page.jumps ? CLEAR : ""; }
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
