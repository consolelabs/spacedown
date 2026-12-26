// reading.js: the page itself. Always on: a box in the place of a picture that cannot be shown,
// a larger picture on click, a table header that stays in view. With a setting: wide tables
// (wideTables). Still to come: the line on top (topLine), wrapped code (wrapCode) and the copy
// button of the browser page.
// Render time runs everywhere, page time only in the browser page. Keep nothing about a
// document in a file variable: pass it on through `page`. Hooks: docs/contract-r1.md.
(function (global) {
  "use strict";
  if (!global.SD) return;
  var SD = global.SD;

  // ---- Pictures --------------------------------------------------------------------------

  var MB = 1024 * 1024;
  var MAX_PICTURE = 8 * MB; // imageMaxSingle in MarkdownPreviewProvider.swift
  var ICON = '<svg viewBox="0 0 26 26" aria-hidden="true"><rect x="2.5" y="4.5" width="21" height="17" rx="2"/>' +
    '<path d="m3 19 6-6 4 4 3.5-3.5 6.5 6"/><circle cx="17.5" cy="9.5" r="1.8"/></svg>';

  function decode(s) {
    return s.replace(/&(amp|lt|gt|quot|#39);/g, function (w, n) {
      return { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'" }[n];
    });
  }

  // { folder, name } of a picture's address, as a person reads it.
  function place(src) {
    var path = src.replace(/^file:\/\/(localhost)?/i, "").split(/[?#]/)[0];
    try { path = decodeURIComponent(path); } catch (e) { /* keep as written */ }
    var cut = path.lastIndexOf("/");
    return { folder: path.slice(0, cut + 1).replace(/^(\.\/)+/, "").replace(/(.)\/$/, "$1"),
      name: path.slice(cut + 1) || "This picture" };
  }

  // 14 MB, 8.1 MB, 300 KB. Rounded up, so a file over the limit never reads as the limit.
  function size(bytes) {
    if (bytes < MB) return Math.ceil(bytes / 1024) + " KB";
    var mb = Math.ceil(bytes / MB * 10) / 10;
    return (mb < 10 ? mb : Math.round(mb)) + " MB";
  }

  // The box: what is wrong, and one next step. src is plain text. <samp>, because X-ray leaves
  // the words of a program alone; sd-aside, because the reading modes skip words that are ours.
  function box(src, state, bytes, surface) {
    var at = place(src), title, step;
    if (state === "web") {
      var address = src.replace(/^(https?:)?\/\//i, "");
      if (address.length > 120) address = address.slice(0, 119) + "\u2026";
      title = "This picture is on the web";
      step = address + ". Save it beside the document to see it here.";
    } else if (state === "missing") {
      title = at.name + " is not here yet";
      step = at.folder ? "Put it in the folder " + at.folder + " to see it here."
        : "Put it in the same folder as this document.";
    } else if (state === "denied" && surface === "quicklook") {
      title = at.name + " is on another disk";
      step = "Copy it into your home folder to see it here.";
    } else if (state === "denied") {
      title = at.name + " cannot be read";
      step = "Allow reading in its Get Info window to see it here.";
    } else if (state === "too-large") {
      title = at.name + " is " + size(bytes);
      step = (bytes > MAX_PICTURE ? "The preview shows pictures up to 8 MB."
        : "The preview shows up to 24 MB of pictures in one document.") + " Make a smaller copy to see it here.";
    } else {
      title = at.name + " cannot be shown here";
      step = "Save it as a PNG or JPEG file beside the document to see it here.";
    }
    return '<samp class="sd-gone sd-aside">' + ICON + "<span><b>" + SD.escape(title) + "</b><span>" +
      SD.escape(step) + "</span></span></samp>";
  }

  var TAG_RE = /<!--[\s\S]*?-->|<(\/?)([a-z][a-z0-9-]*)\b((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
  // A click on a picture in one of these already does something, or the picture must stay a child.
  var KEEPS_CLICK = { a: 1, summary: 1, label: 1, button: 1, picture: 1 };

  function pictures(html, cfg, page) {
    if (!/<img\b/i.test(html)) return html;
    var states = page.pictures(html), depth = 0;
    return html.replace(TAG_RE, function (tag, closing, name, attrs) {
      if (!name) return tag;
      name = name.toLowerCase();
      if (KEEPS_CLICK[name]) { depth = closing ? Math.max(0, depth - 1) : depth + 1; return tag; }
      if (name !== "img") return tag;
      var src = /\bsrc="([^"]*)"/.exec(attrs);
      var known = src && Object.prototype.hasOwnProperty.call(states, src[1]) ? states[src[1]] : null;
      // The browser loads a web picture, unless the page is for a reader with no network.
      if (known && known.state !== "ok" && (known.state !== "web" || page.facts.offline)) {
        return box(decode(src[1]), known.state, known.bytes, cfg.surface);
      }
      return depth ? tag : '<label class="sd-pic"><input type="checkbox" aria-label="Larger picture">' + tag + "</label>";
    });
  }

  // The label takes the place of a picture that was alone in its paragraph, so the skin's rules
  // for such a picture and the caption below it are repeated for the label.
  var CAPTIONS = {
    panel: [".7em", "font-size:.82em;line-height:1.5;opacity:.72"],
    ia: [".7em", "font-size:.82em;line-height:1.5;opacity:.72;text-align:center"],
    paper: [".6em", "font-size:.85em;line-height:1.5;color:var(--paper-muted)"]
  };

  function pictureCss(cfg) {
    var cli = cfg.surface === "cli", cap = CAPTIONS[cli ? cfg.theme : "panel"], alone = "p:has(>.sd-pic:only-child)";
    var dark = "--sd-soft:#9b9ba3;--sd-hair:rgba(255,255,255,.2)", open = ".sd-pic>input:checked";
    return ".sd-gone{--sd-soft:#63636a;--sd-hair:rgba(0,0,0,.16)}" +
      '@media (prefers-color-scheme:dark){:root:not([data-sd-appearance="light"]) .sd-gone{' + dark + "}}" +
      ':root[data-sd-appearance="dark"] .sd-gone{' + dark + "}" +
      ".sd-gone{display:flex;gap:14px;align-items:center;box-sizing:border-box;padding:14px 16px;" +
      "border:1px dashed var(--sd-hair);border-radius:6px;background:none;font:inherit;font-size:.82em;line-height:1.5;" +
      "text-align:left;color:var(--sd-soft);overflow-wrap:anywhere}" +
      ".sd-gone+.sd-gone,.sd-gone+br+.sd-gone{margin-top:8px}" +
      ".sd-gone svg{flex:none;width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:1.4;" +
      "stroke-linejoin:round;stroke-linecap:round}" +
      ".sd-gone span{display:block;min-width:0}.sd-gone b{font-weight:600;color:var(--ql-ink)}" +
      ".sd-pic{cursor:zoom-in}" +
      ".sd-pic>input{position:absolute;width:1px;height:1px;margin:0;opacity:0;pointer-events:none}" +
      ".sd-pic>input:focus-visible+img{outline:2px solid var(--ql-accent);outline-offset:3px}" +
      (cap ? alone + "{margin-bottom:" + cap[0] + "}" + alone + "+p{" + cap[1] + "}" : "") +
      (cli && cfg.theme === "ia" ? 'p>.sd-pic:only-child>img[src^="data:image/svg+xml"]:not([width]),' +
        'p>.sd-pic:only-child>img[src$=".svg"]:not([width]){width:100%}' : "") +
      // The picture itself fills the window, no second copy of its data. The space below the page
      // stands in for the gap it leaves, so the page cannot jump and closing finds the same place.
      "@media screen{" + open + "+img{position:fixed;inset:0;z-index:2000;box-sizing:border-box;" +
      "width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;margin:0;" +
      "padding:14px;object-fit:contain;background:var(--ql-paper);filter:none!important;cursor:zoom-out}" +
      "html:has(" + open + "){overflow:hidden;overflow-anchor:none}" +
      "body:has(" + open + "){padding-bottom:1000vh!important}" +
      "table:has(" + open + "){transform:none!important;clip-path:none!important}}" +
      "@media print{.sd-pic>input{display:none}}";
  }

  // ---- Tables ----------------------------------------------------------------------------

  var MIN_CHARS = 14; // a column of text is not pressed below this
  var MONTH = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\.?";
  var DAY = "\\d{1,2}(?:st|nd|rd|th|\\.)?";
  // Numbers, times and dates with a space or a hyphen a line could break at.
  var UNBROKEN = new RegExp("\\b" + DAY + "[ -]" + MONTH + "(?:,?[ -]\\d{4})?\\b|\\b" + MONTH + " " + DAY +
    "(?:,? \\d{4})?\\b|\\b\\d{1,2}(?:[:.]\\d{2})? [ap]\\.?m\\b\\.?|\\b\\d{1,3}(?: \\d{3})+(?:[.,]\\d+)?(?: [%\u20AC$\u00A3\u20AB])?" +
    "|\\b\\d[\\d.,]* [%\u20AC$\u00A3\u20AB]|[\u20AC$\u00A3\u20AB] \\d[\\d.,]*", "gi");

  // Width of a text in letters of the usual width. The Quattro face of ia and paper has four widths.
  function widthOf(text, theme) {
    if (tableScale(theme) !== 0.875) return text.length;
    var thin = /[iljI|!']/, small = /[rtf ]/, broad = /[mwMW]/;
    return text.split("").reduce(function (sum, c) {
      return sum + (thin.test(c) ? 0.5 : small.test(c) ? 0.75 : broad.test(c) ? 1.5 : 1);
    }, 0);
  }

  function textOf(html) {
    return decode(html.replace(/<math\b[\s\S]*?<\/math>/g, "").replace(/<[^>]*>/g, "")).trim();
  }

  // The width of the longest piece of a cell that cannot break. Code in a cell never breaks.
  function longestPiece(html, theme) {
    function solid(s) { return s.replace(/[\s-]/g, "x"); }
    var text = textOf(html.replace(/<code\b[^>]*>[\s\S]*?<\/code>/g, function (w) { return solid(textOf(w)) + "x"; }))
      .replace(UNBROKEN, solid);
    return Math.max.apply(null, text.split(/\s+|[-\u2010-\u2014]|[\u3000-\u9FFF\uAC00-\uD7AF]/)
      .map(function (p) { return widthOf(p, theme); }));
  }

  function addClass(attrs, name) {
    return / class="/.test(attrs) ? attrs.replace(/ class="/, function (w) { return w + name + " "; })
      : attrs + ' class="' + name + '"';
  }

  // Keep numbers, times and dates in one piece: the whole cell, or the words inside a longer one.
  function unbroken(attrs, body) {
    var whole = textOf(body);
    if (whole && whole.replace(UNBROKEN, "") === "") return [addClass(attrs, "sd-nb"), body];
    var code = 0;
    return [attrs, body.replace(/<[^>]*>|[^<]+/g, function (part) {
      if (part.charAt(0) === "<") {
        if (/^<\/?(code|math)\b/.test(part)) code += part.charAt(1) === "/" ? -1 : 1;
        return part;
      }
      return code > 0 ? part : part.replace(UNBROKEN, '<span class="sd-nb">$&</span>');
    })];
  }

  // Size of the table text beside the reading size, from ql-reading.css and ql-settings.css.
  function tableScale(theme) { return theme === "ia" || theme === "paper" ? 0.875 : 0.82; }

  // The core marks a table that cannot fit the text column well (sd-wide). Such a table takes the
  // window: sd-full on its thead, one floor per column on its first row (sd-m<n>), and sd-w<n>, the window
  // width from which it needs no box of its own. The panel has no script to measure, so that
  // width is a guess on the large side. The page measures.
  function wideTables(html, cfg, page) {
    var windows = {}, em = cfg.textSize * tableScale(cfg.theme);
    html = html.replace(/<table class="sd-wide">([\s\S]*?)<\/table>/g, function (whole, inner) {
      var longest = [], piece = [];
      inner = inner.replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/g, function (row) {
        var i = 0;
        return row.replace(/<(t[hd])\b([^>]*)>([\s\S]*?)<\/\1>/g, function (cell, tag, attrs, body) {
          var length = textOf(body).length;
          longest[i] = Math.max(longest[i] || 0, length);
          piece[i] = Math.max(piece[i] || 0, / class="sd-tight"/.test(attrs) 
            ? widthOf(textOf(body), cfg.theme) : longestPiece(body, cfg.theme));
          i++;
          var kept = unbroken(attrs, body);
          return "<" + tag + kept[0] + ">" + kept[1] + "</" + tag + ">";
        });
      });
      var floors = longest.map(function (n) { return Math.min(MIN_CHARS, Math.max(1, n)); });
      inner = inner.replace(/<tr\b[^>]*>[\s\S]*?<\/tr>/, function (row) {
        var i = 0;
        return row.replace(/<(t[hd])\b([^>]*)>/g, function (cell, tag, attrs) {
          return "<" + tag + addClass(attrs, "sd-m" + floors[i++]) + ">";
        });
      });
      var need = em * floors.reduce(function (sum, n, i) { return sum + Math.max(n, piece[i]) * 0.6 + 1; }, 0);
      // 58 points of margin; the empty space after the last column may use some of it.
      var width = Math.ceil((need - em + 58) / 10) * 10;
      windows[width] = 1;
      return '<table class="sd-wide">' + inner.replace("<thead>", '<thead class="sd-full sd-w' + width + '">') + "</table>";
    });
    page.reading = { windows: Object.keys(windows).map(Number) };
    return html;
  }

  // A table that fits: the window scrolls, and the header stops at `top`, with a cover over the
  // rows that pass above it. The clip keeps the cover inside the table, so it hides nothing
  // before the header has to stay. Its lower edge repeats the table's top rule.
  function inWindow(sel, top, rule) {
    return sel + "{display:table;overflow:visible;max-height:none;padding-left:0;margin-left:0;clip-path:inset(0 -60px -2px)}" +
      sel + " thead th{top:" + top + "px}" +
      (top ? sel + ' thead th::before{content:"";position:absolute;left:0;right:0;bottom:100%;' +
        "box-sizing:border-box;height:" + (top + 1) + "px;border-bottom:1px solid " + rule + ";background:var(--ql-paper)}" : "");
  }
  // One that does not: it scrolls in its own box, and the header stays there. The 18 points on
  // the left are room for the bar beside a new row, which the box would cut off.
  function inBox(sel) {
    return sel + "{display:block;overflow:auto;max-height:80vh;box-sizing:content-box;" +
      "padding-left:18px;margin-left:-18px;clip-path:none}" +
      sel + " thead th{top:0}" + sel + " thead th::before{content:none}";
  }

  var TABLE = "table:not(.sd-frontmatter):not(.sd-data)";
  var RULE = { ia: "var(--ia-table-rule)", paper: "var(--paper-rule-strong)", tm: "var(--tm-fg4)" };
  // The marks sit on the thead: the core and the browser page know the table tag as it is.
  function marked(cls) { return TABLE + ":has(>." + cls + "):not(li *,blockquote *,details *,td *)"; }

  function tableCss(cfg, page) {
    var cli = cfg.surface === "cli", reading = page && page.reading;
    var rule = cli ? RULE[cfg.theme] || "var(--sd-rule)" : "var(--ql-rule)";
    var css = TABLE + " thead th{position:sticky;top:0;z-index:2}" + TABLE +
      ' thead th::after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:1px;background:' + rule + "}";
    // The browser page of this theme fills its header cells already.
    if (!(cli && cfg.theme === "tm")) css += TABLE + " thead th{background-color:var(--ql-paper)}";
    if (cli) css += TABLE + ":not(:has(>.sd-full)){max-width:100%!important}" + inBox(TABLE + ".sd-scroll") + inWindow(TABLE + ".sd-fit", 0, rule) + inWindow(TABLE + ".sd-fit.sd-low", 52, rule);
    // The rules of the box start where its text starts.
    else css += inBox(TABLE + ".sd-wide") + TABLE + ".sd-wide{border-image:linear-gradient(90deg,transparent 18px," +
      "var(--ql-rule) 18px) 1}" + inWindow(TABLE + ":not(.sd-wide)", 37, rule);
    if (reading && reading.windows.length) {
      css += ":root{--sd-room:calc(100vw - 58px)}" +
        (cli ? "html.sd-has-toc:not(.sd-toc-collapsed){--sd-room:calc(100vw - 312px)}" : "") +
        "table:has(>.sd-full) :is(th,td){min-width:0!important}.sd-nb{white-space:nowrap}" +
        marked("sd-full") + "{position:relative;left:50%;margin-left:0;transform:translateX(calc(-50% - 9px));width:max-content;min-width:100%;" +
        "max-width:var(--sd-room)!important}#sd-present:checked~.sd-slide{--sd-room:100%}";
      if (cli) css += marked("sd-full") + ".sd-fit{transform:translateX(-50%)}";
      for (var n = 1; n <= MIN_CHARS; n++) css += "table .sd-full .sd-m" + n + "{min-width:" + n + "ch!important}";
      if (!cli) {
        reading.windows.forEach(function (w) {
          css += "@media (min-width:" + w + "px){" + inWindow(marked("sd-w" + w) + ".sd-wide", 37, rule) +
            marked("sd-w" + w) + ".sd-wide{transform:translateX(-50%);border-image:none}}";
        });
      }
    }
    return "@media screen{" + css + "}";
  }

  // ---- The browser page ------------------------------------------------------------------

  // Measure each table: does it fit, and does the page's toolbar stand over its header?
  function fitTables(doc) {
    var win = doc.defaultView, all = Array.prototype.slice.call(doc.querySelectorAll(TABLE));
    all.forEach(function (t) { t.classList.remove("sd-scroll", "sd-low"); t.classList.add("sd-fit"); });
    var bar = doc.querySelector(".sd-toolbar"), edge = bar ? bar.getBoundingClientRect().left : Infinity;
    all.map(function (t) {
      var around = win.getComputedStyle(t.parentNode), max = win.getComputedStyle(t).maxWidth;
      var room = t.parentNode.clientWidth - parseFloat(around.paddingLeft) - parseFloat(around.paddingRight);
      if (/px$/.test(max)) room = Math.max(room, parseFloat(max));
      var at = t.getBoundingClientRect();
      return [t, at.width > room + 1, at.right > edge];
    }).forEach(function (r) {
      if (r[1]) { r[0].classList.remove("sd-fit"); r[0].classList.add("sd-scroll"); }
      else if (r[2]) r[0].classList.add("sd-low");
    });
  }

  function init(doc) {
    if (!doc.querySelectorAll) return;
    var win = doc.defaultView, waiting = 0;
    fitTables(doc);
    if (win.ResizeObserver) {
      new win.ResizeObserver(function () {
        win.cancelAnimationFrame(waiting);
        waiting = win.requestAnimationFrame(function () { fitTables(doc); });
      }).observe(doc.body);
    }
  }

  SD.register({
    id: "reading",
    order: 30,
    transform: function (html, cfg, page) {
      if (page.facts.bodyOnly) return html;
      html = pictures(html, cfg, page);
      return cfg.wideTables ? wideTables(html, cfg, page) : html;
    },
    css: function (cfg, page) { return pictureCss(cfg) + "\n" + tableCss(cfg, page); },
    init: init
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
