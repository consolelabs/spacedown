// bars.js: a quiet bar behind the numbers of a column, long for large (tableBars).
//
// A column gets bars only when every cell in it is a number of one unit, or empty, there are three
// or more, they are zero or larger, and they differ enough to see. The bar starts at zero, and the
// largest number fills the cell. The first column names the rows and never gets one. Rows such as
// Total get none and do not count for the largest.
//
// Render time only: a cell gets two classes, sd-bar and its length in percent (sd-b38), no words and
// no style, because the browser page moves the styles of cells about. The bar is drawn by CSS, so
// the text that is copied and the Word export stay the same.
(function (global) {
  "use strict";
  if (!global.SD) return;

  var MIN_ROWS = 3, MAX_ROWS = 2000, MAX_CELL = 400; // characters of a cell with its tags
  var CLOSE = 0.85; // the smallest is over this part of the largest: the bars would all look alike

  function words(list) { var t = Object.create(null); list.split("|").forEach(function (w) { t[w] = 1; }); return t; }

  // A column of one of these is a name, a place in an order or a point in time, no amount.
  var NO_AMOUNT = words("#|id|ids|no|nr|num|number|index|idx|rank|ranking|place|position|pos|order|step|level|tier|grade|priority|" +
    "year|years|date|day|month|quarter|week|time|hour|version|versions|ver|release|since|from|to|until|code|codes|status|exit|error|errno|" +
    "port|ports|phone|tel|zip|postcode|line|lines|page|pages|chapter|section|row|column|col|bit|bits|off|offset|address|key|value|values|val|" +
    "default|defaults|example|examples|input|output|opcode|byte|bytes range|range|min|max|type|class|case|test|issue|pr|build|commit|seed|epoch|" +
    "eip|erc|rfc|bip|stt|số|nam|năm|ngày|tháng|hạng|thứ hạng|thứ tự|phiên bản|mã|giá trị|mặc định|trang|dòng|bước|cổng|ví dụ|lớp|jahr|nummer|seite|wert");
  // Each row of such a table is another kind of thing: a setting, a measure.
  var OTHER_ROWS = words("metric|metrics|measure|parameter|parameters|param|params|property|properties|setting|settings|option|options|" +
    "field|fields|attribute|variable|constant|key|config|argument|arg|flag|statistic|stat|spec|specification|limit|" +
    "tham số|thông số|chỉ số|cấu hình|thuộc tính|tùy chọn|tuỳ chọn");
  // A row that adds up or stands for the others.
  var SUM_ROW = /^(?:(?:grand |sub-?)?totals?|sum|overall|all|average|avg\.?|mean|median|geomean|geometric mean|combined|tổng(?: cộng| số)?|cộng|trung bình|gesamt|summe|insgesamt|durchschnitt|total général|moyenne|promedio|合计|总计|平均)(?![\p{L}\p{N}])/iu;

  function decode(s) {
    return s.indexOf("&") < 0 ? s : s.replace(/&(amp|lt|gt|quot|#39|nbsp|minus|ndash);/g, function (w, n) {
      return { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " ", minus: "-", ndash: "-" }[n];
    });
  }
  // A footnote mark and a second line stand apart from the words: "Total 1" is a total.
  function textOf(html) {
    return decode(html.indexOf("<") < 0 ? html : html.replace(/<(?:sup|sub|br)\b[^>]*>/g, " ").replace(/<[^>]*>/g, "")).replace(/[\s\u00A0\u202F\u2009]+/g, " ").trim();
  }

  // A cell with one of these is no plain number: 10 with a raised 2, two lines, a struck number, a
  // formula, which holds its number three times.
  var APART = /<(?:sup|sub|br|del|s)\b| class="katex/;
  function amountOf(html) { return html.length > MAX_CELL || APART.test(html) ? "\uE000" : textOf(html); }

  var EMPTY = /^(?:|[-\u2010-\u2015\u2212]{1,3}|n\/?a|none|\?|\.{3}|\u2026|x|tbd|không có|k\/c)$/i;
  // Sign, money, digits, a short unit. No room for two readings, so it takes one pass.
  var NUMBER = /^([~\u2248]?)([-+\u2212]?)((?:US|AU|CA|HK|SG)?[$\u20AC\u00A3\u00A5\u20AB\u20B9])? ?(\d[\d., ]*\d|\d)(?: ?([%\u2030]|\p{L}[\p{L}\/\u00B2\u00B3.]{0,11}|[$\u20AC\u00A3\u00A5\u20AB\u20B9]|\u00B0[CF]?|\u00D7))?$/u;

  // Units that differ only in size: turned into the smallest one. "families" keeps them apart.
  var SIZE = { bytes: { b: 1, byte: 1, bytes: 1, kb: 1e3, kib: 1024, mb: 1e6, mib: 1048576, gb: 1e9, gib: 1073741824, tb: 1e12, tib: 1099511627776 },
    time: { ns: 1, us: 1e3, "\u00B5s": 1e3, "\u03BCs": 1e3, ms: 1e6, s: 1e9, sec: 1e9, secs: 1e9, second: 1e9, seconds: 1e9 },
    count: { "": 1, k: 1e3, m: 1e6, bn: 1e9 } };

  // [family, factor] of a unit. Capitals count for k, M and B alone: 5 m is a length, 5 M is not.
  function unitOf(unit, money) {
    var small = unit.toLowerCase(), family = "";
    if (/^(?:[kKM]|[bB]n|B|T)$/.test(unit) && (unit !== "B" || money)) return ["count" + money, { k: 1e3, K: 1e3, M: 1e6, B: 1e9, T: 1e12 }[unit] || 1e9];
    if (!unit) return ["count" + money, 1];
    ["bytes", "time"].forEach(function (f) { if (SIZE[f][small]) family = f; });
    if (family && !(family === "bytes" && unit === "b")) return [family, SIZE[family][small]];
    return [small.replace(/\.$/, "") + money, 1];
  }

  // The number in both ways of writing it: [1,200.5 way, 1.200,5 way]. NaN: not a number that way.
  function readings(digits) {
    var s = digits.replace(/ /g, ","), spaced = s !== digits;
    if (spaced && !/^\d{1,3}(?: \d{3})+(?:[.,]\d+)?$/.test(digits)) return [NaN, NaN];
    if (spaced) { var v = +digits.replace(/ /g, "").replace(",", "."); return [v, v]; }
    function way(group, point) {
      var cut = s.split(point);
      if (cut.length > 2 || cut.length === 2 && (cut[1] === "" || cut[1].indexOf(group) >= 0)) return NaN;
      var groups = cut[0].split(group);
      for (var i = 0; i < groups.length; i++) if (groups.length > 1 && (i ? groups[i].length !== 3 : groups[0].length > 3 || +groups[0] === 0)) return NaN;
      return +(groups.join("") + (cut.length > 1 ? "." + cut[1] : ""));
    }
    return [way(",", "."), way(".", ",")];
  }

  // The numbers of one column, or null when bars do not help. cells: text of each row, "" for none.
  function lengths(cells, sum) {
    var family = null, ways = [[], []], count = 0, empty = 0, percent = false, plainDigits = true, sameLength = 0, raw = [];
    for (var r = 0; r < cells.length; r++) {
      if (sum[r]) { ways[0].push(null); ways[1].push(null); continue; }
      if (EMPTY.test(cells[r])) { empty++; ways[0].push(null); ways[1].push(null); continue; }
      var m = NUMBER.exec(cells[r]);
      if (!m || m[2]) return null; // a word, or a sign: a bar cannot show which way
      var digits = m[4], money = m[3] || "", unit = m[5] || "";
      if (unit.charAt(0) === "\u00B0") return null; // a temperature has no zero to start from
      if (/^[$\u20AC\u00A3\u00A5\u20AB\u20B9]$/.test(unit)) { money = unit; unit = ""; }
      if (/^0\d/.test(digits)) return null; // 0912, 007
      var u = unitOf(unit, money), two = readings(digits), zero = +digits === 0;
      if (family === null || family === "count" && ways.zeroOnly) { family = zero && !unit && !money ? family : u[0]; }
      else if (u[0] !== family && !(zero && !unit && !money)) return null; // 12 ms and 3 users
      if (unit || /\D/.test(digits)) plainDigits = false;
      raw.push(digits);
      ways[0].push(two[0] * u[1]);
      ways[1].push(two[1] * u[1]);
      if (unit === "%") percent = true;
      count++;
    }
    if (count < MIN_ROWS || empty > count) return null;
    if (plainDigits) {
      var n = raw.map(Number);
      // Years, numbers one after the other, and long ones of the same length: names, not amounts.
      if (n.every(function (v) { return v >= 1900 && v <= 2100; })) return null;
      if (n.every(function (v, i) { return !i || v - n[i - 1] === 1; }) || n.every(function (v, i) { return !i || n[i - 1] - v === 1; })) return null;
      // Whole numbers under ten: often a code, a level or a note, and quick to compare without a bar.
      if (n.every(function (v) { return v < 10; })) return null;
      sameLength = raw[0].length;
      if (sameLength >= 6 && raw.every(function (v) { return v.length === sameLength; })) return null;
    }
    // Dong and yen have no small change: 1.200 ₫ is twelve hundred.
    // 1.16, 8 and 3.6 below each other, no unit: versions are written like that, measures are not.
    if (/^count$/.test(family) && !percent) {
      var kinds = {};
      raw.forEach(function (d) { kinds[(d.split(/[.,]/)[1] || "").length] = 1; });
      if (kinds[0] && Object.keys(kinds).length > 2) return null;
    }
    if (/^count$/.test(family) && raw.every(function (d) { return /^\d,\d$/.test(d); })) return null; // 1,2 is a list
    var whole = /[\u20AB\u00A5]|\bvnd$|\bđ$/.test(family);
    var a = whole ? null : scale(ways[0], percent), b = scale(ways[1], percent);
    if (a && b && !alike(a, b)) {
      // Both ways of writing are possible. A comma before three digits is 1,200 unless the column
      // says otherwise; a point before three digits can be either, so no bars.
      if (raw.some(function (d) { return /^\d{1,3}(?:\.\d{3})+$/.test(d); })) return null;
      b = null;
    }
    return a || b || whole && scale(ways[0], percent) || null;
  }

  function alike(a, b) { return a.every(function (v, i) { return v === null ? b[i] === null : Math.abs(v - b[i]) < 2; }); }

  // Lengths from 0 to 100, at least 1 for what is not zero. A share of a hundred is drawn as that share.
  function scale(values, percent) {
    var most = 0, least = Infinity;
    for (var i = 0; i < values.length; i++) {
      if (values[i] === null) continue;
      if (!isFinite(values[i])) return null;
      most = Math.max(most, values[i]);
      least = Math.min(least, values[i]);
    }
    if (!most || least > most * CLOSE) return null;
    if (percent) most = Math.max(most, 100);
    return values.map(function (v) { return v === null ? null : v && Math.max(1, Math.round(v / most * 100)); });
  }

  // ---- The table -------------------------------------------------------------------------

  var CELL = /<(t[hd])\b([^>]*)>/g;
  function cellsOf(row, fn) { // fn(tag, attributes, inside) for each cell, no cell in a cell
    var m;
    CELL.lastIndex = 0;
    while ((m = CELL.exec(row))) {
      var end = row.indexOf("</" + m[1] + ">", CELL.lastIndex);
      if (end < 0) return;
      fn(m[2], row.slice(CELL.lastIndex, end), m.index + 1 + m[1].length);
      CELL.lastIndex = end;
    }
  }

  // The name of a column: no signs at its end. A very long one is no name. Loops and not patterns,
  // because a pattern that ends with $ starts again at every sign.
  function nameOf(html) {
    if (html.length > MAX_CELL) return "#";
    var name = textOf(html), end = name.length;
    while (end && "*:.".indexOf(name.charAt(end - 1)) >= 0) end--;
    return name.slice(0, end);
  }

  // "Size (MB)" is "Size".
  function withoutBracket(name) {
    var at = name.charAt(name.length - 1) === ")" ? name.indexOf("(", name.lastIndexOf(")", name.length - 2) + 1) : -1;
    return at < 0 ? name : name.slice(0, at).trim();
  }

  function table(html, page) { // from <table to </table>
    if (/ (?:col|row)span=|<table/.test(html.slice(6))) return html;
    var head = [], rows = html.split("<tr"), body = [], i;
    if (rows.length - 2 < MIN_ROWS || rows.length > MAX_ROWS) return html;
    cellsOf(rows[1], function (attrs, inner) { head.push(nameOf(inner)); });
    if (head.length < 2 || OTHER_ROWS[head[0].toLowerCase()] === 1) return html;
    for (i = 2; i < rows.length; i++) {
      var cells = [];
      cellsOf(rows[i], function (attrs, inner, at) { cells.push({ text: cells.length ? amountOf(inner) : inner.length > MAX_CELL ? "" : textOf(inner), at: at, attrs: attrs }); });
      body.push(cells);
    }
    var sum = body.map(function (cells) { return !!cells.length && SUM_ROW.test(cells[0].text); });
    // Rows with a cell in each column. A column with fewer cells than gaps gets no bars, and a table
    // with thousands of headings over short rows takes no time.
    var filled = [], counted = 0;
    body.forEach(function (cells, r) {
      if (sum[r]) return;
      counted++;
      for (var i = 0; i < cells.length; i++) filled[i] = (filled[i] || 0) + 1;
    });
    var add = body.map(function () { return []; }), any = 0;
    for (var c = 1; c < head.length; c++) {
      if (!filled[c] || filled[c] * 2 < counted || noAmount(head[c])) continue;
      var bars = lengths(body.map(function (cells) { return cells[c] ? cells[c].text : ""; }), sum);
      if (!bars) continue;
      any++;
      bars.forEach(function (v, r) { if (v !== null) { add[r].push([body[r][c], v]); if (page) (page.bars = page.bars || {})[v] = 1; } });
    }
    if (!any) return html;
    return rows.slice(0, 2).concat(rows.slice(2).map(function (row, r) {
      var out = "", from = 0;
      add[r].forEach(function (x) {
        var cell = x[0], attrs = cell.attrs, end = cell.at + attrs.length;
        var own = "sd-bar sd-b" + x[1];
        attrs = / class="/.test(attrs) ? attrs.replace(' class="', ' class="' + own + " ") : attrs + ' class="' + own + '"';
        out += row.slice(from, cell.at) + attrs;
        from = end;
      });
      return out + row.slice(from);
    })).join("<tr");
  }

  function noAmount(written) {
    var name = written.toLowerCase();
    if (NO_AMOUNT[name] === 1 || name.length < 2 || /^\S*(?:_|-|[a-z](?=[A-Z]))(?:id|node|key|code|version|year|date|port|index|no|nr)$/i.test(written)) return true;
    var last = withoutBracket(name).split(" ").pop(), start = name.split(/[ _]/)[0];
    return NO_AMOUNT[last] === 1 && last !== "time" && last !== "lines" && last !== "pages" || /^(?:#|id|port|version|year|năm|since|temp|temperature|nhiệt|lat|lon|latitude|longitude|offset)$/.test(start);
  }

  function transform(html, cfg, page) {
    if (!cfg.tableBars || page && page.facts && page.facts.bodyOnly) return html;
    var out = "", from = 0, at;
    while ((at = html.indexOf("<table", from)) >= 0) {
      var end = html.indexOf("</table>", at);
      if (end < 0) break;
      var one = html.slice(at, end);
      out += html.slice(from, at) + (/^<table(?: class="sd-wide")?>/.test(one) ? table(one, page) : one);
      from = end;
    }
    return out + html.slice(from);
  }

  // The space inside a cell, [left, right, top], in each look: ql-reading.css for the preview, the
  // theme of the browser page there. The bar starts a little before the number and ends as far
  // from the next column, so it stays between the grid lines of a theme that has them.
  function space(cfg) {
    if (cfg.surface !== "cli" || cfg.theme === "ia") return ["0px", "1em", ".6em"];
    return { paper: ["0px", "1em", ".5em"], tm: [".75rem", ".75rem", ".75rem"] }[cfg.theme] || ["14px", "14px", "6px"];
  }

  function css(cfg, page) {
    if (!page || !page.bars) return "";
    var cli = cfg.surface === "cli", at = space(cfg), dark = "--sd-bar-fill:rgba(255,255,255,.12)";
    // The browser page has the alignment in a style, and sets columns of numbers itself: to the
    // right (sd-num) in the themes that have no rule against it.
    var side = function (name) { return cli ? '[style*="text-align: ' + name + '"]' : '[align="' + name + '"]'; };
    var right = cli && cfg.theme !== "ia" && cfg.theme !== "paper" ? ":is(.sd-num," + side("right") + ")" : side("right");
    return ":root{--sd-bar-fill:rgba(26,26,26,.09)}" +
      '@media (prefers-color-scheme:dark){:root:not([data-sd-appearance="light"]){' + dark + "}}" +
      ':root[data-sd-appearance="dark"]{' + dark + "}" +
      // The bar is no part of the text: a layer of its own, under the words of its cell. One line
      // high, also in a row of several lines.
      "td.sd-bar{position:relative;isolation:isolate}" +
      'td.sd-bar::before{content:"";position:absolute;z-index:-1;pointer-events:none;border-radius:3px;' +
      "left:calc(" + at[0] + " - .35em);right:calc(" + at[1] + " - .35em);top:calc(" + at[2] + " - .2em);height:2em;height:calc(1lh + .4em);" +
      "background:linear-gradient(var(--sd-bar-fill) 0 0) left/var(--sd-bar) 100% no-repeat}" +
      "td.sd-bar" + right + "::before{background-position:right}td.sd-bar" + side("center") + "::before{background-position:center}" +
      Object.keys(page.bars).map(function (n) { return ".sd-b" + n + "{--sd-bar:" + n + "%}"; }).join("") +
      "@media print{td.sd-bar::before{content:none}}";
  }

  global.SD.register({ id: "bars", order: 60, transform: transform, css: css });
})(typeof globalThis !== "undefined" ? globalThis : this);
