// reading.js: the page itself. Always on: a box in the place of a picture that cannot be shown,
// a larger picture on click, a table header that stays in view, the copy button of the browser
// page. With a setting: the line on top (topLine), wide tables (wideTables), wrapped code (wrapCode).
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
  function box(src, state, bytes, facts, more) {
    var at = place(src), title, step, alone = "The App Store version may read only the document itself.";
    if (state === "web") {
      var address = src.replace(/^(https?:)?\/\//i, "");
      if (address.length > 120) address = address.slice(0, 119) + "\u2026";
      title = "This picture is on the web";
      step = address + ". " + (facts.documentOnly ? alone : "Save it beside the document to see it here.");
    } else if (facts.documentOnly && state !== "too-large") {
      title = at.name + " cannot be shown here";
      step = alone;
    } else if (state === "missing") {
      title = at.name + " is not here yet";
      step = at.folder ? "Put it in the folder " + at.folder + " to see it here."
        : "Put it in the same folder as this document.";
    } else if (state === "denied" && facts.surface === "quicklook") {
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
    return '<samp class="sd-gone sd-aside' + (more ? " sd-more" : "") + '">' + ICON + "<span><b>" + SD.escape(title) + "</b><span>" +
      SD.escape(step) + "</span></span></samp>";
  }

  // A click on a picture in one of these already does something, or the picture must stay a child.
  var KEEPS_CLICK = { a: 1, summary: 1, label: 1, button: 1, picture: 1 };
  // These and the pictures. No attribute holds a "<" (SD.sanitize, test-sanitize.js), so none of
  // them is part of another tag.
  var TAG_RE = /<!--[\s\S]*?-->|<(\/?)(a|summary|label|button|picture|img)(?![a-z0-9-])((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;

  // Words that go on in the paragraph of a picture, after a line break or not.
  var TEXT_NEXT = /^(?:\s|<br\s*\/?>)*(?:[^\s<]|<(?:a|b|em|i|strong|code|mark|del|span|sub|sup|kbd)\b(?!><img))/i;

  function pictures(html, cfg, page) {
    if (!/<img\b/i.test(html)) return html;
    var states = page.pictures(html), depth = 0;
    return html.replace(TAG_RE, function (tag, closing, name, attrs, at) {
      if (!name) return tag;
      name = name.toLowerCase();
      if (KEEPS_CLICK[name]) { depth = closing ? Math.max(0, depth - 1) : depth + 1; return tag; }
      if (name !== "img") return tag;
      var src = /^(?: [a-z-]+="[^"]*")*? src="([^"]*)"/.exec(attrs);
      var known = src && Object.prototype.hasOwnProperty.call(states, src[1]) ? states[src[1]] : null;
      // The browser loads a web picture, unless the page is for a reader with no network.
      if (known && known.state !== "ok" && (known.state !== "web" || page.facts.offline)) {
        return box(decode(src[1]), known.state, known.bytes, page.facts,
          TEXT_NEXT.test(html.slice(at + tag.length, at + tag.length + 200)));
      }
      return depth ? tag : '<label class="sd-pic"><input type="checkbox" aria-label="Larger picture">' + tag + "</label>";
    });
  }

  // The label takes the place of a picture that was alone in its paragraph, so the skin's rules
  // for such a picture and the caption below it are repeated for the label. A box or another
  // picture below it is no caption.
  var CAPTIONS = {
    panel: [".7em", "font-size:.82em;line-height:1.5;opacity:.72"],
    ia: [".7em", "font-size:.82em;line-height:1.5;opacity:.72;text-align:center"],
    paper: [".6em", "font-size:.85em;line-height:1.5;color:var(--paper-muted)"]
  };

  function pictureCss(cfg) {
    var cli = cfg.surface === "cli", cap = CAPTIONS[cli ? cfg.theme : "panel"], alone = "p:has(>.sd-pic:only-child)";
    var dark = "--sd-soft:#9b9ba3;--sd-hair:rgba(255,255,255,.2)", open = "label.sd-pic>input:checked";
    return ".sd-gone{--sd-soft:#63636a;--sd-hair:rgba(0,0,0,.16)}" +
      '@media (prefers-color-scheme:dark){:root:not([data-sd-appearance="light"]) .sd-gone{' + dark + "}}" +
      ':root[data-sd-appearance="dark"] .sd-gone{' + dark + "}" +
      ".sd-gone{display:flex;gap:14px;align-items:center;box-sizing:border-box;padding:14px 16px;" +
      "border:1px dashed var(--sd-hair);border-radius:6px;background:none;font:inherit;font-size:.82em;line-height:1.5;" +
      "text-align:left;color:var(--sd-soft);overflow-wrap:anywhere}" +
      ".sd-gone+.sd-gone,.sd-gone+br+.sd-gone{margin-top:8px}" +
      // 1.6em of the text, the space below a paragraph.
      ".sd-more{margin-bottom:1.95em}.sd-gone+br{display:none}" +
      ".sd-gone svg{flex:none;width:26px;height:26px;fill:none;stroke:currentColor;stroke-width:1.4;" +
      "stroke-linejoin:round;stroke-linecap:round}" +
      ".sd-gone span{display:block;min-width:0}.sd-gone b{font-weight:600;color:var(--ql-ink)}" +
      ".sd-pic{cursor:zoom-in}" +
      ".sd-pic>input{position:absolute;width:1px;height:1px;margin:0;opacity:0;pointer-events:none}" +
      ".sd-pic>input:focus-visible+img{outline:2px solid var(--ql-accent);outline-offset:3px}" +
      (cap ? alone + "{margin-bottom:" + cap[0] + "}" + alone + "+p:not(.sd-diagram,:has(>.sd-gone,>.sd-pic:only-child)){" + cap[1] + "}" : "") +
      (cli && cfg.theme === "ia" ? 'p>.sd-pic:only-child>img[src^="data:image/svg+xml"]:not([width]),' +
        'p>.sd-pic:only-child>img[src$=".svg"]:not([width]){width:100%}' : "") +
      // The picture itself fills the window, no second copy of its data. The space below the page
      // stands in for the gap it leaves, so the page cannot jump and closing finds the same place.
      "@media screen{" + open + "+img{position:fixed;inset:0;z-index:2000;box-sizing:border-box;" +
      "width:100vw!important;height:100vh!important;max-width:none!important;max-height:none!important;margin:0;" +
      "padding:14px;object-fit:contain;background:var(--ql-paper);filter:none!important;cursor:zoom-out}" +
      "html:has(" + open + "){overflow:hidden;overflow-anchor:none}" +
      "body:has(" + open + "){padding-bottom:1000vh!important}" +
      "table:has(" + open + "){transform:none!important;clip-path:none!important}" +
      "th:has(" + open + "){position:static!important}}" +
      "@media print{.sd-pic>input{display:none}}";
  }

  // ---- Tables ----------------------------------------------------------------------------

  var MIN_CHARS = 14; // a column of text is not pressed below this in a table that scrolls
  var MAX_CELL = 4000; // a cell of more characters is no table text: its numbers are left alone
  var MONTH = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\.?";
  var DAY_OF = "\\d{1,2}(?:st|nd|rd|th|\\.)?";
  // Numbers, times and dates with a space or a hyphen a line could break at. The longer form
  // comes first: two dates before one, a date before a number.
  var TO = " ?[-\u2013] ?", CLOCK = "\\d{1,2}:\\d{2}(?::\\d{2})?(?: ?[ap]\\.?m\\b\\.?)?", MINUS = "[-+\u2212]?\\b";
  var DATE = "(?:(?:\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}|\\d{1,2}[-/.]\\d{1,2}[-/.]\\d{2,4})(?!\\d)" +
    "|(?:\\d{1,2}" + TO + ")?" + DAY_OF + "[ -]" + MONTH + "(?:,?[ -]\\d{4})?\\b" +
    "|" + MONTH + " (?:\\d{1,2}" + TO + ")?" + DAY_OF + "(?:,? \\d{4})?\\b" +
    // 12 thg 5 2026, 12 tháng 5, 2026, 12 tháng 5 năm 2026
    "|\\d{1,2} (?:thg|th(?:\u00E1|a\u0301)ng) \\d{1,2}(?:,? (?:n\u0103m )?\\d{4})?\\b)" +
    "(?:(?:T|,? )" + CLOCK + "(?:Z|[-+]\\d{2}:?\\d{2})?)?";
  var UNBROKEN = new RegExp("\\b" + DATE + "(?:" + TO + DATE + ")?|\\b" + CLOCK + TO + CLOCK +
    // +84 92 123 4567, (555) 123-4567, 092 123 4567
    "|\\+\\d{1,3}(?:[ .-]\\(?\\d{1,4}\\)?){2,6}|\\(\\+?\\d{1,4}\\) ?\\d{2,4}(?:[ .-]\\d{2,4}){1,4}|\\b0\\d{1,3}(?: \\d{2,4}){2,4}\\b" +
    "|\\b\\d{1,2}(?:[:.]\\d{2})? [ap]\\.?m\\b\\.?|" + MINUS + "\\d{1,3}(?: \\d{3})+(?:[.,]\\d+)?(?: [%\u20AC$\u00A3\u20AB])?" +
    "|" + MINUS + "\\d[\\d.,]* [%\u20AC$\u00A3\u20AB]|[\u20AC$\u00A3\u20AB] \\d[\\d.,]*" +
    // 2024-2026, 555-123-4567, and a minus sign with its number
    "|\\b\\d+(?:[-\u2013]\\d+)+|[-+\u2212]\\d[\\d.,]*", "gi");

  // Width of a text in letters of the usual width. The Quattro face of ia and paper has four widths.
  function widthOf(text, theme) {
    if (tableScale(theme) !== 0.875) return text.length;
    for (var sum = 0, i = 0; i < text.length; i++) sum += WIDTHS.get(text.charAt(i)) || 1;
    return sum;
  }
  var WIDTHS = new Map();
  [["iljI|!'", 0.5], ["rtf ", 0.75], ["mwMW", 1.5]].forEach(function (w) {
    w[0].split("").forEach(function (c) { WIDTHS.set(c, w[1]); });
  });

  // Give each piece from a start tag to its end tag to fn(match of the start, text between). The
  // end is looked up, not matched, and one that is missing is looked for once: many start
  // tags without an end take one pass.
  function pieces(html, start, end, fn) {
    var out = "", from = 0, none = {}, m;
    while ((m = start.exec(html))) {
      var close = end || "</" + m[1] + ">", at = none[close] ? -1 : html.indexOf(close, start.lastIndex);
      if (at < 0) { none[close] = true; continue; }
      out += html.slice(from, m.index) + fn(m, html.slice(start.lastIndex, at));
      start.lastIndex = from = at + close.length;
    }
    return out + html.slice(from);
  }

  // html without the line mark around all of it (ql-render.js), the usual case in a cell. The number
  // in a mark is no number of the text.
  function bare(html) {
    var at = html.startsWith("<a data-l=") && html.endsWith("</a>") ? html.indexOf(">") + 1 : 0;
    return at && html.indexOf("</a>", at) === html.length - 4 ? html.slice(at, -4) : html;
  }

  function textOf(html) {
    html = bare(html);
    if (html.indexOf("<") < 0 && html.indexOf("&") < 0) return html.trim();
    return decode(html.replace(/<math\b[\s\S]*?<\/math>/g, "").replace(/<[^>]*>/g, "")).trim();
  }

  // The width of the longest piece of a cell that cannot break. Code in a cell never breaks.
  function longestPiece(html, theme) {
    function solid(s) { return s.replace(/[\s-]/g, "x"); }
    html = bare(html);
    if (html.indexOf("<code") >= 0) html = html.replace(/<code\b[^>]*>[\s\S]*?<\/code>/g, function (w) { return solid(textOf(w)) + "x"; });
    var text = textOf(html);
    if (/\d/.test(text)) text = text.replace(UNBROKEN, solid);
    return Math.max.apply(null, text.split(/\s+|[-\u2010-\u2014]|[\u3000-\u9FFF\uAC00-\uD7AF]/)
      .map(function (p) { return widthOf(p, theme); }));
  }

  function addClass(attrs, name) {
    return / class="/.test(attrs) ? attrs.replace(/ class="/, function (w) { return w + name + " "; })
      : attrs + ' class="' + name + '"';
  }

  // Keep numbers, times and dates in one piece: the whole cell, or the words inside a longer one.
  function unbroken(attrs, body) {
    var inner = bare(body);
    if (inner.length > MAX_CELL || !/\d/.test(inner)) return [attrs, body]; // each of them has a digit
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
  // window: sd-full on its thead, one floor per column on its first row (sd-m<n>), sd-w<n>, the window
  // width from which it needs no box of its own, and sd-o<n>, its width with every cell on one
  // line. The panel has no script to measure, so sd-w is a guess on the large side (the page
  // measures); sd-o only has to say whether the table is wider than the text column.
  function wideTables(html, cfg, page) {
    if (html.indexOf('<table class="sd-wide">') < 0) return html;
    var windows = {}, naturals = {}, em = cfg.textSize * tableScale(cfg.theme);
    html = pieces(html, /<table class="sd-wide">/g, "</table>", function (table, inner) {
      var longest = [], piece = [], line = [];
      inner = pieces(inner, /<tr\b[^>]*>/g, "</tr>", function (tr, row) {
        var i = 0;
        return tr[0] + pieces(row, /<(t[hd])\b([^>]*)>/g, "", function (cell, body) {
          var tag = cell[1], attrs = cell[2], length = textOf(body).length;
          longest[i] = Math.max(longest[i] || 0, length);
          (body.indexOf("<br") < 0 ? [length] : body.split(/<br\b[^>]*>/).map(function (l) { return textOf(l).length; }))
            .forEach(function (n) { line[i] = Math.max(line[i] || 0, n); });
          piece[i] = Math.max(piece[i] || 0, / class="sd-tight"/.test(attrs)
            ? widthOf(textOf(body), cfg.theme) : longestPiece(body, cfg.theme));
          i++;
          var kept = unbroken(attrs, body);
          return "<" + tag + kept[0] + ">" + kept[1] + "</" + tag + ">";
        }) + "</tr>";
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
      var natural = Math.ceil(em * line.reduce(function (sum, n) { return sum + n * 0.6 + 1; }, -1) / 10) * 10;
      naturals[natural] = 1;
      return '<table class="sd-wide">' + inner.replace("<thead>", '<thead class="sd-full sd-w' + width + " sd-o" + natural + '">') + "</table>";
    });
    page.reading.windows = Object.keys(windows).map(Number);
    page.reading.naturals = Object.keys(naturals);
    return html;
  }

  // A table that fits: the window scrolls, and the header stops at `top`, with a cover over the
  // rows that pass above it. The clip keeps the cover inside the table, so it hides nothing
  // before the header has to stay. Its lower edge repeats the table's top rule.
  function inWindow(sel, top, rule) {
    return sel + "{display:table;overflow:visible;max-height:none;padding-left:0;margin-left:0;clip-path:inset(0 -100vw -2px)}" +
      sel + " thead th{top:" + top + "px}" +
      (top ? sel + ' thead th::before{content:"";position:absolute;left:0;right:0;bottom:100%;' +
        "box-sizing:border-box;height:" + (top + 1) + "px;border-bottom:1px solid " + rule + ";background:var(--ql-paper)}" + sel + " thead th:first-child::before{box-shadow:-18px 0 var(--ql-paper)}" : "");
  }
  // One that does not: it scrolls in its own box, and the header stays there. The 18 points on
  // the left are room for the bar beside a new row, which the box would cut off.
  function inBox(sel) {
    return sel + "{display:block;overflow:auto;max-height:80vh;box-sizing:content-box;" +
      "padding-left:18px;margin-left:-18px;clip-path:none}" +
      sel + " thead th{top:0}" + sel + " thead th::before{content:none}";
  }

  var TABLE = "table:not(.sd-frontmatter):not(.sd-data)";
  var CENTRED = "{transform:translateX(calc(var(--sd-way,-1)*50%))}";
  var RULE = { ia: "var(--ia-table-rule)", paper: "var(--paper-rule-strong)", tm: "var(--tm-fg4)" };
  // The marks sit on the thead: the core and the browser page know the table tag as it is.
  function marked(cls) { return TABLE + ":has(>." + cls + "):not(li *,blockquote *,details *,td *)"; }

  function tableCss(cfg, page) {
    var cli = cfg.surface === "cli", reading = page && page.reading;
    var rule = cli ? RULE[cfg.theme] || "var(--sd-rule)" : "var(--ql-rule)";
    var css = TABLE + " thead th{position:sticky;top:0;z-index:2}" + TABLE +
      ' thead th::after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:1px;background:' + rule + "}" +
      // The bar of a new row stands left of the table; it goes away under the header too.
      TABLE + " thead th:first-child{box-shadow:-18px 0 var(--ql-paper)}";
    // The browser page of this theme fills its header cells already.
    if (!(cli && cfg.theme === "tm")) css += TABLE + " thead th{background-color:var(--ql-paper)}";
    if (cli) css += TABLE + ":not(:has(>.sd-full)){max-width:100%!important}" + inBox(TABLE + ".sd-scroll") + inWindow(TABLE + ".sd-fit", 0, rule) + inWindow(TABLE + ".sd-fit.sd-low", 52, rule);
    // The rules of the box start where its text starts.
    else css += inBox(TABLE + ".sd-wide") + TABLE + ".sd-wide{border-image:linear-gradient(90deg,transparent 18px," +
      "var(--ql-rule) 18px) 1}" + inWindow(TABLE + ":not(.sd-wide)", 37, rule);
    if (reading && reading.windows && reading.windows.length) {
      css += ":root{--sd-room:calc(100vw - 58px)}" +
        (cli ? "html.sd-has-toc:not(.sd-toc-collapsed){--sd-room:calc(100vw - 312px)}" : "") +
        "table:has(>.sd-full) :is(th,td){min-width:0!important}.sd-nb{white-space:nowrap}" +
        // In right to left text the place of a table counts from its right edge: there "right"
        // wins over "left", and the table goes back the other way.
        '[dir="rtl" i]{--sd-way:1}[dir="ltr" i]{--sd-way:-1}[dir="auto" i]:dir(rtl){--sd-way:1}[dir="auto" i]:dir(ltr){--sd-way:-1}' +
        marked("sd-full") + "{position:relative;z-index:1;left:50%;right:50%;margin-left:0;transform:translateX(calc(var(--sd-way,-1)*50% - 9px));width:max-content;" +
        // All or nothing: the text column, or the whole window as soon as the table is wider.
        "min-width:clamp(100%,calc((var(--sd-natural) - 100%)*999),var(--sd-room));" +
        "max-width:var(--sd-room)!important}#sd-present:checked~.sd-slide{--sd-room:100%}";
      reading.naturals.forEach(function (n) { css += "table:has(>.sd-o" + n + "){--sd-natural:" + n + "px}"; });
      if (cli) css += marked("sd-full") + ".sd-fit" + CENTRED;
      // The floors are for a table in its own box. In one that fits, a column may shrink to its
      // longest word, and the room goes to the columns with long text.
      for (var n = 1; n <= MIN_CHARS; n++) css += "table:not(.sd-loose) .sd-full .sd-m" + n + "{min-width:" + n + "ch!important}";
      if (!cli) {
        reading.windows.forEach(function (w) {
          css += "@media (min-width:" + w + "px){" + inWindow(marked("sd-w" + w) + ".sd-wide", 37, rule) +
            marked("sd-w" + w) + ".sd-wide" + CENTRED + marked("sd-w" + w) + ".sd-wide{border-image:none}" +
            marked("sd-w" + w) + ".sd-wide .sd-full :is(th,td){min-width:0!important}}";
        });
      }
    }
    // A narrow window: every table on the page itself is a box that scrolls sideways (present.js),
    // so the place of its header counts from the table, not from the window.
    var narrow = "#sd-present:not(:checked)~.sd-slide>" + TABLE + " thead th";
    return "@media screen{" + css + "@media (max-width:600px){" + narrow + "{top:0}" + narrow + "::before{content:none}}}";
  }

  // ---- Line on top -----------------------------------------------------------------------

  var MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
  var WORDS_A_MINUTE = 230, SHORT = 50;
  var DOT = " \u00B7 ";

  // The text without what is not read. The end of each piece is looked up, not matched: the
  // script engine of the preview may run without its compiler, and formulas are long.
  function withoutCode(html) {
    var start = /<(table class="sd-frontmatter(?=")|(?:pre|code|math|style|script)\b)|<!--/g, out = "", from = 0, open = {}, m;
    while ((m = start.exec(html))) {
      var close = m[1] ? "</" + m[1].split(" ")[0] + ">" : "-->";
      var end = open[close] ? -1 : html.indexOf(close, m.index);
      // No end from here on, so none later: look for it once, not for every open tag.
      if (end < 0) { open[close] = true; continue; }
      out += html.slice(from, m.index) + " ";
      start.lastIndex = from = end + close.length;
    }
    out += html.slice(from);
    // Behind the last ">" no tag can end: leave that part to nobody who looks for one.
    var last = out.lastIndexOf(">") + 1;
    return [out.slice(0, last), out.slice(last)];
  }

  // Words to read (no code, no frontmatter), and tasks all and open. Chinese and Japanese have no
  // spaces: two characters count as a word.
  function countText(html) {
    var parts = withoutCode(html);
    var text = parts[0].replace(/<\/?(?:a|b|em|i|strong|span|sup|sub|mark|del)\b[^>]*>/g, "").replace(/<[^>]*>/g, " ") + parts[1];
    if (text.indexOf("&") >= 0) text = text.replace(/&[a-z0-9#]+;/gi, "'");
    var words = (text.match(/[\u3040-\u30FF\u3400-\u9FFF]{1,2}|[\p{L}\p{N}][^\s\u3040-\u30FF\u3400-\u9FFF]*/gu) || []).length, tasks = 0, open = 0;
    if (html.indexOf("task-list-item") >= 0) html.replace(/<li class="task-list-item"[^>]*>(?:\s|<(?:div|p)\b[^>]*>)*<input\b[^>]*>/g, function (li) {
      tasks++;
      if (!/<input\b[^>]*\bchecked\b/.test(li)) open++;
    });
    return { words: words, tasks: tasks, open: open };
  }

  function readingTime(words) {
    var minutes = words / WORDS_A_MINUTE;
    if (minutes < 0.5) return "Under a minute";
    minutes = Math.round(minutes);
    if (minutes <= 60) return minutes + " min read";
    return Math.floor(minutes / 60) + " h " + (minutes % 60 ? minutes % 60 + " min " : "") + "read";
  }

  function lastChange(modified, now) {
    var ago = now - modified;
    function some(n, unit) { return "changed " + n + " " + unit + (n === 1 ? "" : "s") + " ago"; }
    if (ago < MINUTE) return "changed just now";
    if (ago < HOUR) return "changed " + Math.floor(ago / MINUTE) + " min ago";
    if (ago < DAY) return some(Math.floor(ago / HOUR), "hour");
    if (ago <= 30 * DAY) return some(Math.floor(ago / DAY), "day");
    var d = new Date(modified);
    return "changed " + d.getDate() + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct",
      "Nov", "Dec"][d.getMonth()] + " " + d.getFullYear();
  }

  function newPassages(changes) {
    if (!changes || !(changes.count > 0)) return "";
    if (changes.mostly) return "<span>mostly new text</span>";
    return '<a href="#' + SD.escape(changes.firstId) + '">' + Number(changes.count) + " new passage" +
      (changes.count === 1 ? "" : "s") + "</a>";
  }

  function topLine(cfg, page) {
    var text = page.reading && page.reading.text, facts = page.facts;
    if (!cfg.topLine || !text) return "";
    var fresh = newPassages(page.changes), hide = text.words < SHORT && !fresh;
    // The browser page learns about new passages after the render, so there a short document
    // keeps its line hidden until then.
    if (hide && cfg.surface !== "cli") return "";
    var parts = ["<span>" + readingTime(text.words) + "</span>"];
    if (facts.modified !== null) parts.push('<span class="sd-line-changed">' + lastChange(facts.modified, facts.now) + "</span>");
    if (text.tasks) parts.push("<span>" + (text.open ? text.open + " open task" + (text.open === 1 ? "" : "s") : "all tasks done") + "</span>");
    if (fresh) parts.push(fresh);
    return '<p class="sd-line"' + (hide ? " hidden" : "") + ">" + parts.join(DOT) + "</p>";
  }

  function lineCss() {
    var dark = "--sd-soft:#9b9ba3;--sd-link:#6cb2ff";
    return ".sd-line{--sd-soft:#63636a;--sd-link:#1f7ae0;margin:0 0 1.9em;font-size:.76em;line-height:1.6;" +
      "color:var(--sd-soft);font-variant-numeric:tabular-nums}.sd-line[hidden]{display:none}" +
      ".sd-line a{color:var(--sd-link)!important;text-decoration:none}.sd-line a:hover{text-decoration:underline}" +
      '@media (prefers-color-scheme:dark){:root:not([data-sd-appearance="light"]) .sd-line{' + dark + "}}" +
      ':root[data-sd-appearance="dark"] .sd-line{' + dark + "}" +
      "#sd-present:checked~.sd-top .sd-line{display:none}@media print{.sd-line{display:none}}";
  }

  // The browser page: count the last change from now, and add what changes.js found in the
  // memory of the browser.
  function finishLine(doc, facts) {
    var line = doc.querySelector(".sd-line");
    if (!line || !facts) return;
    var changed = line.querySelector(".sd-line-changed"), fresh = newPassages(facts.changes);
    if (changed && facts.modified !== null) changed.textContent = lastChange(facts.modified, facts.now);
    if (!fresh || line.querySelector("a")) return;
    line.insertAdjacentHTML("beforeend", DOT + fresh);
    line.hidden = false;
    var link = line.querySelector("a");
    // The page has a base address, so a plain #id link would leave it.
    if (link) link.addEventListener("click", function (ev) {
      var at = doc.getElementById(facts.changes.firstId);
      ev.preventDefault();
      if (at) at.scrollIntoView();
    });
  }

  // ---- Code ------------------------------------------------------------------------------

  var SHORT_LINE = 40; // a block with no longer line has nothing to wrap
  var DRAWN_LINE = /^\s*[+|].*[+|]\s*$/;

  // One span for each line, with its line break inside, so copied text has no extra break. The
  // arrow is only in the CSS. --sd-in is where the line starts, in characters.
  function wrapCode(html) {
    if (html.indexOf("<pre") < 0) return html;
    var foot = "</code></pre>";
    return pieces(html, /<pre(?: class="([^"]*)")?><code[^>]*>/g, foot, function (pre, code) {
      var head = pre[0], cls = pre[1], lines = code.split("\n"), open = [];
      var drawn = /\bsd-boxdraw\b/.test(cls || "") ||
        lines.filter(function (l) { return DRAWN_LINE.test(textOf(l)); }).length > 1;
      if (drawn || !lines.some(function (l) { return textOf(l).length > SHORT_LINE; })) return head + code + foot;
      var ends = lines[lines.length - 1] === "";
      if (ends) lines.pop();
      return head + lines.map(function (line, i) {
        var before = open.join("");
        (line.match(/<span\b[^>]*>|<\/span>/g) || []).forEach(function (tag) {
          if (tag === "</span>") open.pop(); else open.push(tag);
        });
        var text = line.replace(/<[^>]*>/g, ""), lead = /^[ \t]*/.exec(text)[0], tab = text.indexOf("\t") >= 0;
        var at = lead.replace(/\t/g, "    ").length;
        // Tab stops count from the edge of the span, so such a line starts at a multiple of four.
        at = Math.min(24, tab ? at - at % 4 : at);
        var size = textOf(line).length;
        return '<span class="sd-cl' + (size > 400 ? " sd-far" : size > SHORT_LINE ? " sd-long" : "") + (tab ? " sd-tab" : "") + '"' + (at ? ' style="--sd-in:' + at + '"' : "") + ">" +
          before + line + open.map(function () { return "</span>"; }).join("") +
          (i < lines.length - 1 || ends ? "\n" : "") + "</span>";
      }).join("") + foot;
    });
  }

  function codeCss() {
    // An arrow for each line below the first. A line gets only as many as it can need: they cost
    // time in a long file.
    function arrows(n) { return '::before{content:"' + new Array(n + 1).join("\\A\\21B3") + '"}'; }
    return ".sd-cl{--sd-by:3;display:block;position:relative;white-space:pre-wrap;overflow-wrap:anywhere;" +
      "padding-left:calc((var(--sd-in,0) + var(--sd-by))*1ch);" +
      "text-indent:calc((var(--sd-in,0) + var(--sd-by))*-1ch)}.sd-tab{--sd-by:4}" +
      ".sd-long" + arrows(14) + ".sd-far" + arrows(200) +
      ".sd-cl::before{position:absolute;top:0;bottom:0;left:calc(var(--sd-in,0)*1ch);" +
      "overflow:hidden;white-space:pre;text-indent:0;color:var(--ql-ink);opacity:.45;pointer-events:none;" +
      "-webkit-user-select:none;user-select:none}";
  }

  // The copy button of the browser page. It stands in the block but not in its code, so neither
  // a selection nor the click copies the word on it.
  var COPY_CSS = ":is(pre,.sd-diagram):has(>.sd-copy-code){position:relative}" +
    ".sd-copy-code{position:absolute;right:8px;top:8px;z-index:3;height:26px;padding:0 10px;border:1px solid rgba(128,128,128,.4);" +
    "border-radius:6px;background:var(--ql-paper);color:var(--ql-ink);font:12px/24px -apple-system,BlinkMacSystemFont,sans-serif;" +
    "cursor:pointer;opacity:0;transition:opacity .15s;-webkit-user-select:none;user-select:none}" +
    ":is(pre,.sd-diagram):is(:hover,:focus-within)>.sd-copy-code{opacity:1}@media (hover:none){.sd-copy-code{opacity:1}}" +
    "@media print{.sd-copy-code{display:none}}";

  function copyText(doc, text) {
    function byHand() {
      var area = doc.createElement("textarea");
      area.value = text;
      area.style.cssText = "position:fixed;opacity:0";
      doc.body.appendChild(area);
      area.select();
      var done = doc.execCommand("copy");
      area.remove();
      if (!done) throw new Error("not copied");
    }
    var board = doc.defaultView.navigator.clipboard;
    return board ? board.writeText(text).catch(byHand) : Promise.resolve().then(byHand);
  }

  function addCopyButtons(doc) {
    // A diagram (diagrams.js) keeps its code in an attribute of its picture.
    doc.querySelectorAll("pre,.sd-diagram").forEach(function (pre) {
      var code = pre.querySelector("code"), drawn = pre.querySelector("[data-sd-code]"), button = doc.createElement("button"), timer = 0;
      if (!code && !drawn) return;
      button.type = "button";
      button.className = "sd-copy-code sd-aside";
      button.textContent = "Copy";
      button.addEventListener("click", function () {
        copyText(doc, code ? code.textContent.replace(/\n$/, "") : drawn.getAttribute("data-sd-code")).then(function () {
          button.textContent = "Copied";
          button.focus({ preventScroll: true });
          doc.defaultView.clearTimeout(timer);
          timer = doc.defaultView.setTimeout(function () { button.textContent = "Copy"; }, 1500);
        }, function () { /* the text can still be selected */ });
      });
      // A block that scrolls sideways takes the button along; put it back.
      pre.addEventListener("scroll", function () { button.style.right = 8 - pre.scrollLeft + "px"; });
      pre.appendChild(button);
    });
  }

  // ---- The browser page ------------------------------------------------------------------

  // Measure each table: does it fit, and does the page's toolbar stand over its header?
  function fitTables(doc) {
    var win = doc.defaultView, all = Array.prototype.slice.call(doc.querySelectorAll(TABLE));
    all.forEach(function (t) { t.classList.remove("sd-scroll", "sd-low", "sd-loose"); t.classList.add("sd-fit"); });
    var bar = doc.querySelector(".sd-toolbar"), edge = bar ? bar.getBoundingClientRect().left : Infinity;
    all.map(function (t) {
      var around = win.getComputedStyle(t.parentNode), max = win.getComputedStyle(t).maxWidth;
      var room = t.parentNode.clientWidth - parseFloat(around.paddingLeft) - parseFloat(around.paddingRight);
      if (/px$/.test(max)) room = Math.max(room, parseFloat(max));
      var at = t.getBoundingClientRect();
      // In a narrow window the table is a box that scrolls sideways, whatever its class.
      return [t, at.width > room + 1, at.right > edge, t.scrollWidth <= t.clientWidth + 1];
    }).forEach(function (r) {
      if (r[1]) { r[0].classList.remove("sd-fit"); r[0].classList.add("sd-scroll"); return; }
      if (r[3]) r[0].classList.add("sd-loose");
      if (r[2]) r[0].classList.add("sd-low");
    });
  }

  function init(doc, cfg, facts) {
    if (!doc.querySelectorAll) return;
    var win = doc.defaultView, waiting = 0;
    finishLine(doc, facts);
    addCopyButtons(doc);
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
      page.reading = { text: cfg.topLine ? countText(html) : null };
      html = pictures(html, cfg, page);
      if (cfg.wideTables) html = wideTables(html, cfg, page);
      return cfg.wrapCode ? wrapCode(html) : html;
    },
    top: topLine,
    css: function (cfg, page) {
      return pictureCss(cfg) + "\n" + tableCss(cfg, page) + (cfg.topLine ? "\n" + lineCss() : "") +
        (cfg.wrapCode ? "\n" + codeCss() : "") + (cfg.surface === "cli" ? "\n" + COPY_CSS : "");
    },
    init: init
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
