// opening.js: how a document opens. The height of the preview window (fitWindow), and going
// on where the reader stopped in the browser page (resumeReading).
// Render time runs everywhere, page time only in the browser page. Keep nothing about a
// document in a file variable: pass it on through `page`. Hooks: docs/contract-r1.md.
(function (global) {
  "use strict";
  if (!global.SD) return;

  var SD = global.SD;

  // ---- fitWindow: a guess of the page height ----
  // Quick Look wants the window size before anything is laid out, so this walks the HTML and
  // adds up lines. The numbers repeat ql-reading.css and ql-settings.css, in em of the text
  // size where nothing else is said. docs/verification/opening/heights.js compares the guess
  // with a browser; run it after a change to those stylesheets.

  var WINDOW = 820, SIDES = 4; // the window, and the padding of the body on both sides, in em
  var ENOUGH = 5000; // far past the tallest window the rest no longer matters
  var MAX_CELL = 20000; // characters of a cell; the rest cannot change the height of the window

  // Mean advance of a letter, a space, a capital and a bold letter.
  var IA = [0.56, 0.45, 0.61, 0.575], SERIF = [0.484, 0.24, 0.68, 0.56], MONO = [0.6, 0.6, 0.6, 0.6],
    SANS = [0.485, 0.24, 0.66, 0.55];
  // Headings: size, line height, space above and below, in em of the heading.
  var IA_HEADS = { h1: [1.5, 1.3, 0, 0.75], h2: [1.12, 1.4, 2.5, 0.5], h3: [1, 1.7, 1.9, 0.3] };
  var PLAIN = { h1: [1.7, 1.25, 0, 0.8], h2: [1.35, 1.3, 2.5, 0.7], h3: [1.12, 1.35, 1.9, 0.4] };
  // Magazine: an h2 stands in the margin and only keeps its distance.
  var SIDE_HEADS = { h1: [2.1, 1.12, 0, 0.7], h2: [1, 0, 2.7, 0], h3: [1, 1.6, 1.8, 0.25] };
  var INK_HEADS = { h1: [1.5, 1.7, 0, 0.75], h2: [1.12, 1.7, 2.5, 0.75], h3: [1, 1.7, 1.9, 0.3] }; // with the line below them
  var INK = { face: IA, column: 36.5, line: 1.7, heads: INK_HEADS, gap: 1.4, item: 0.45 };
  var THEMES = {
    ia: { face: IA, column: 36.5, line: 1.7, heads: IA_HEADS, gap: 1.4, item: 0.45 },
    magazine: { face: SANS, column: 33, line: 1.6, heads: SIDE_HEADS, scale: 0.96, gap: 1, side: 10.4 },
    "eink-paper": INK, eink: INK,
    tm: { face: SERIF, column: 40, line: 1.65, heads: PLAIN },
    paper: { face: IA, column: 40, line: 1.6, heads: PLAIN },
    read: { face: SERIF, column: 40, line: 1.6, heads: PLAIN },
    mono: { face: MONO, column: 42, line: 1.6, heads: PLAIN }
  };
  // A table on the whole window keeps 58 points free; one in its own box is 80vh high at most.
  var TALLEST = 1040, SHORTEST = 320, FREE = 58, BOX = 0.8;
  var CODE = 0.84, CODE_LINE = 1.55, CODE_PAD = 2.1, CODE_SIDES = 2.5, TABLE = 0.88, PROPS = 0.82;
  var WIDE = "[\\u1100-\\u11ff\\u2e80-\\u9fff\\uac00-\\ud7af\\uf900-\\ufaff\\uff00-\\uff60]";
  var IS_WIDE = new RegExp(WIDE), ALL_WIDE = new RegExp(WIDE, "g");
  var ENTITY = /&(?:#\d+|#x[\da-f]+|\w+);/gi;

  function plain(html) { return html.replace(/<[^>]*>/g, "").replace(ENTITY, "x"); }

  // Width of a word in em.
  function wordWidth(word, face, bold) {
    var wide = (word.match(ALL_WIDE) || []).length, caps = (word.match(/[A-Z\u00c0-\u00de]/g) || []).length;
    return wide + caps * face[2] + (word.length - wide - caps) * face[bold ? 3 : 0];
  }

  // Lines of text in a box, filled word by word. Deep in lists and quotes no room is left, and a
  // line of no width would never take the text: one point stands for that.
  function Lines(width) {
    width = Math.max(1, width);
    var x = 0, tall = 0, word = 0, wordTall = 0, gap = 0, any = false, total = 0;
    function place() {
      if (!word) return;
      if (x > 0 && x + gap + word > width) { total += tall; x = 0; tall = 0; }
      x += (x > 0 ? gap : 0) + word;
      tall = Math.max(tall, wordTall);
      // A long address breaks anywhere. Past ENOUGH the height is settled.
      for (; x > width + 1 && total < ENOUGH; x -= width) total += tall;
      word = wordTall = gap = 0;
      any = true;
    }
    return {
      add: function (w, h) { word += w; wordTall = Math.max(wordTall, h); },
      cut: place,
      space: function (w) { place(); gap = w; },
      br: function (h) { place(); total += Math.max(tall, h); x = tall = 0; any = true; },
      any: function () { return any || word > 0; },
      end: function () { place(); total += tall; x = tall = 0; return total; }
    };
  }

  function addText(lines, text, face, bold, size, height) {
    text.replace(ENTITY, "x").split(/([ \t\r\n]+)/).forEach(function (word) {
      if (!word) return;
      if (/^\s/.test(word) && !/[^ \t\r\n]/.test(word)) { lines.space(face[1] * size); return; }
      // A line may break after a hyphen, and beside a CJK character.
      (word.match(/[^-]*-+|[^-]+/g) || []).forEach(function (part) {
        (IS_WIDE.test(part) ? part.split("") : [part]).forEach(function (piece) {
          lines.add(wordWidth(piece, face, bold) * size, height);
          if (IS_WIDE.test(piece) || /-$/.test(piece)) lines.cut();
        });
      });
    });
  }

  // Room a picture takes, or null for one that cannot be shown. Nobody has opened the picture
  // yet: a small file is an icon or a badge, any other a figure as wide as its box.
  function pictureSize(tag, room, em, pictures) {
    var state = pictures[attribute(tag, "src")];
    var w = parseFloat(attribute(tag, "width")), h = parseFloat(attribute(tag, "height"));
    if (state && state.state !== "ok") return null;
    if (!w && !h && state && state.bytes > 0 && state.bytes < 4096) w = h = 6 * em;
    if (!w) w = h ? h * 1.6 : room;
    if (!h) h = w * 0.6;
    return w > room ? { w: room, h: h * room / w } : { w: w, h: h };
  }

  // Height of a formula in em, from its MathML: a fraction or a limit stacks its parts, a
  // matrix its rows (those of aligned and cases stand further apart), anything else is as tall
  // as its tallest part.
  function mathHeight(html) {
    var stack = [{ parts: [] }], re = /<annotation[\s\S]*?<\/annotation>|<(\/?)(m\w+)[^>]*?(\/?)>/g, m;
    while ((m = re.exec(html))) {
      if (!m[2] || m[3]) continue;
      if (!m[1]) { stack.push({ name: m[2], parts: [], open: /rowspacing="0\.(25|36)/.test(m[0]) }); continue; }
      if (stack.length < 2) break;
      var node = stack.pop(), parts = node.parts, sum = 0, most = 0, rows = 0;
      parts.forEach(function (h) {
        if (h > 1.25 && node.name === "mfrac") h *= 0.7; // set smaller inside a fraction
        sum += h; most = Math.max(most, h);
        rows += Math.max(node.open ? 1.54 : 1.28, 0.7 * h);
      });
      var tall = !parts.length ? 1.25 : node.name === "mfrac" ? 0.9 * sum : node.name === "mtable" ? rows
        : /^m(under|over|underover)$/.test(node.name) ? parts[0] + 0.8 * (parts.length - 1)
          : /^msu/.test(node.name) ? parts[0] + 0.2 : most;
      stack[stack.length - 1].parts.push(tall);
    }
    return Math.max.apply(null, [1.25].concat(stack[0].parts));
  }

  // The text up to the last of these end tags. No piece ends behind it, so nothing looks for one.
  function ended(html, a, b) {
    return html.slice(0, Math.max(html.lastIndexOf(a) + a.length, b ? html.lastIndexOf(b) + b.length : 0));
  }

  // Code and what reading.js keeps in one piece (sd-nb) has no place to break at.
  function solidCells(html) {
    return html.replace(/<(code|span class="sd-nb")[^>]*>([\s\S]*?)<\/(?:code|span)>/g, function (w, tag, text) {
      return plain(text).replace(/[\s-]/g, "x");
    });
  }

  // Automatic table layout: each column between its longest word and its longest cell.
  function tableHeight(html, width, em, pictures, fits, face) {
    var full = /<thead class="sd-full/.test(html);
    if (/sd-wide/.test(html)) html = solidCells(html);
    var props = /^<table[^>]*sd-frontmatter/.test(html), pad = em, columns = [];
    var rows = (ended(html, "</tr>").match(/<tr\b[\s\S]*?<\/tr>/g) || []).map(function (row) {
      row = ended(row, "</td>", "</th>");
      var cells = [], re = /<t[hd]\b([^>]*)>([\s\S]*?)<\/t[hd]>/g, m;
      while ((m = re.exec(row))) {
        m[2] = m[2].slice(0, MAX_CELL);
        var key = props && !cells.length, size = em, side = pad;
        // In a table that fits the window a column may shrink to its longest word.
        var floor = !fits && (full ? /\bsd-m(\d+)/ : /min-width:(\d+)ch/).exec(m[1]), text = plain(m[2].replace(/<br\s*\/?>/g, "\n"));
        var longest = function (parts) {
          return parts.reduce(function (w, p) { return Math.max(w, wordWidth(p, face) * size); }, 0);
        };
        var most = longest(text.split("\n")), least = longest(text.split(/[\s-]+/));
        if (floor || !full && /sd-narrow/.test(m[1])) least = Math.max(least, (floor ? +floor[1] : 22) * 0.6 * size);
        if (key || /sd-tight|sd-nb/.test(m[1])) least = most;
        var c = columns[cells.length] = columns[cells.length] || { least: 0, most: 0 };
        if (/<img\b/.test(m[2])) most = Math.max(most, width);
        c.least = Math.max(c.least, least + side);
        c.most = Math.max(c.most, c.least, most + side);
        cells.push({ html: m[2], size: size, side: side });
      }
      return cells;
    });
    var least = 0, most = 0;
    columns.forEach(function (c) { least += c.least; most += c.most; });
    var room = Math.max(width, least);
    columns.forEach(function (c) {
      c.width = most <= room ? c.most * room / most : c.least + (c.most - c.least) * (room - least) / (most - least);
    });
    return rows.reduce(function (high, cells) {
      return high + (props ? 0.32 : 1.1) * em + (props ? 0 : 1) + cells.reduce(function (tall, cell, i) {
        var lines = Lines(columns[i].width - cell.side + 0.5), line = cell.size * 1.5;
        cell.html.split(/<br\s*\/?>/).forEach(function (part, n) {
          if (n) lines.br(line);
          (part.match(/<img\b[^>]*>/g) || []).forEach(function (tag) {
            var size = pictureSize(tag, columns[i].width - cell.side, em, pictures);
            lines.add(size ? size.w : em, size ? size.h : line);
            lines.cut();
          });
          addText(lines, part.replace(/<[^>]*>/g, ""), face, false, cell.size, line);
        });
        return Math.max(tall, line, lines.end());
      }, 0);
    }, 2);
  }

  // Lines of a line of code that goes on below (reading.js): `at` is where it starts, and what
  // goes on starts three characters further in.
  function codeLines(text, at, room) {
    var lines = 1, x = 0, next = Math.max(1, room - at - 3), left = Math.max(1, room); // never 0, as in Lines
    (text.match(/[^\s-]*-+|[^\s-]+|\s+/g) || []).forEach(function (piece) {
      if (/^\s/.test(piece)) { x += piece.length; return; }
      if (x > 0 && x + piece.length > left) { lines++; x = 0; left = next; }
      for (x += piece.length; x > left; x -= left) { lines++; left = next; }
    });
    return lines;
  }

  function codeHeight(html, room) {
    var text = html.replace(/\n<\/span>(?=<span class="sd-cl|<\/code>)/g, "\n").replace(/<[^>]*>/g, "").replace(/\n$/, "").split("\n");
    if (!/<span class="sd-cl/.test(html)) return text.length;
    return text.reduce(function (sum, line) {
      line = line.replace(ENTITY, "x");
      return sum + codeLines(line, Math.min(24, /^\s*/.exec(line)[0].length), room);
    }, 0);
  }

  function attribute(tag, name) {
    var m = new RegExp("\\s" + name + "=[\"']?([^\"'\\s>]+)").exec(tag);
    return m ? m[1] : "";
  }

  // Where the element that starts at `from` ends.
  function endOf(html, from, name) {
    var re = new RegExp("<(/?)" + name + "\\b[^>]*>", "gi"), depth = 0, m;
    re.lastIndex = from;
    while ((m = re.exec(html))) {
      depth += m[1] ? -1 : 1;
      if (depth <= 0) return re.lastIndex;
    }
    return html.length;
  }

  function pageHeight(html, cfg, pictures) {
    var theme = THEMES[cfg.theme] || THEMES.ia, em = cfg.textSize * (theme.scale || 1), face = theme.face;
    var below = (theme.gap || 1.15) * em; // under a paragraph, a list, a quote, code
    var item = (theme.item || 0.32) * em; // above and below a list item
    var column = Math.min(theme.column * em, WINDOW - SIDES * em - (/<h2\b/.test(html) ? theme.side || 0 : 0) * em);
    var y = 4.2 * em, gap = 0, lines = null, caption = false, code = 0, boxed = [];
    var box = { name: "body", left: 0, size: em, line: theme.line }, boxes = [box];

    function text() { return lines || (lines = Lines(column - box.left)); }
    function height() { return box.size * box.line; }
    // The spaces of neighbours fall together; anything with a height of its own ends that.
    function space(h) { gap = Math.max(gap, h); }
    function solid(h) { y += gap + h; gap = 0; box.lastP = false; }
    function flush() {
      if (lines && lines.any()) solid(lines.end());
      lines = null;
    }
    function push(name, o) {
      flush();
      space(o.above || 0);
      if (o.edge) solid(o.edge);
      box = { name: name, left: box.left + (o.left || 0), size: o.size || box.size, line: o.line || box.line,
        bold: o.bold || box.bold, below: o.below || 0, edge: o.edge || 0 };
      boxes.push(box);
    }
    function pop(name) {
      var at = boxes.length - 1;
      while (at > 0 && boxes[at].name !== name) at--;
      if (at < 1) return;
      flush();
      while (boxes.length > at) {
        var b = boxes.pop();
        if (b.name === "blockquote" && b.lastP) gap = 0; // its last paragraph has no space below
        if (b.edge) solid(b.edge);
        if (b.name === "p" && b.picture && !b.words) { b.below = 0.7 * em; caption = true; }
        space(b.below);
        box = boxes[boxes.length - 1];
        box.lastP = b.name === "p";
      }
    }
    function picture(tag) {
      var size = pictureSize(tag, column - box.left, em, pictures);
      box.picture = true;
      text().add(size ? size.w : 1.5 * em, size ? size.h : height());
    }
    function formula(part) {
      var tall = mathHeight(part) * box.size;
      box.words = true;
      if (/^<span class="katex-display/.test(part)) { flush(); solid(tall); space(0.15 * em); return; }
      // KaTeX writes the letters twice, for the eye and for a screen reader.
      text().add(plain(part.replace(/<annotation[\s\S]*?<\/annotation>/g, "")).length * 0.3 * box.size, Math.max(tall, height()));
    }

    var re = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-z][a-z0-9]*)((?:"[^"]*"|'[^']*'|[^'"<>])*)>|[^<]+|</gi, m;
    while (y < ENOUGH && (m = re.exec(html))) {
      var tag = m[0], name = (m[2] || "").toLowerCase(), whole = null;
      if (!name) {
        if (tag.slice(0, 4) === "<!--") continue;
        if (!/\S/.test(tag)) { if (lines) lines.space(face[1] * box.size); continue; }
        box.words = true;
        addText(text(), tag, code ? MONO : face, box.bold, code ? box.size * CODE : box.size, height());
        continue;
      }
      if (m[1]) {
        if (name === "code") code = Math.max(0, code - 1); else pop(name);
        continue;
      }
      // Elements measured in one piece.
      if (/^(style|script|svg|table|pre|samp)$/.test(name) || (name === "details" && !/\sopen\b/.test(tag)) ||
        (name === "span" && /class="katex/.test(tag))) {
        re.lastIndex = endOf(html, m.index, name);
        whole = html.slice(m.index, re.lastIndex);
      }
      if (name === "span") { if (whole) formula(whole); }
      else if (name === "table") {
        var props = /sd-frontmatter/.test(tag), size = em * (props ? PROPS : TABLE), room = column - box.left;
        var natural = /\bsd-o(\d+)/.exec(whole), needs = /\bsd-w(\d+)/.exec(whole);
        var fits = !!needs && +needs[1] <= WINDOW && boxes.length === 1;
        if (natural && +natural[1] > room && boxes.length === 1) room = WINDOW - FREE;
        var high = tableHeight(whole, room, size, pictures, fits, face);
        flush();
        // The height of such a box follows the window, so it is settled at the end.
        if (/sd-wide/.test(tag) && !fits) {
          boxed.push(high);
          high = Math.min(high, BOX * TALLEST);
        }
        solid(high);
        space((props ? 2.6 : 1.6) * size);
      } else if (name === "samp" && /sd-gone/.test(tag)) {
        // The box for a picture that is not there: a title and a step, beside a sign.
        var step = 0;
        (whole.match(/<b>[^<]*|<span>[^<]+/g) || []).forEach(function (part) {
          var words = Lines(column - box.left - 74);
          addText(words, part.replace(/^<[^>]*>/, ""), face, false, 0.82 * em, 1.23 * em);
          step += words.end();
        });
        flush();
        if (box.gone) space(8);
        solid(30 + step);
        box.gone = true;
        if (/sd-more/.test(tag)) space(1.6 * em);
      } else if (name === "samp") {
        box.words = true;
        addText(text(), whole.replace(/<[^>]*>/g, ""), face, box.bold, box.size, height());
      } else if (name === "pre") {
        flush();
        solid(em * CODE * (CODE_PAD + codeHeight(whole, Math.floor(((column - box.left) / (em * CODE) - CODE_SIDES) / 0.6)) *
          (/sd-boxdraw/.test(tag) ? 1.2 : CODE_LINE)));
        space(below);
      } else if (name === "details" && whole) { flush(); space(0.55 * em); solid(height()); } // closed: one line shows
      else if (/^h[1-6]$/.test(name)) {
        var head = theme.heads[name] || [1, theme.line, 1.6, 0.3];
        var size = head[0] * em;
        push(name, { size: size, line: head[1], bold: true, above: head[2] * size, below: head[3] * size });
      } else if (name === "p") {
        push(name, caption ? { size: 0.82 * em, line: 1.5, below: 1.558 * em } : { below: /sd-callout-head/.test(tag) ? 4 : box.name === "li" ? 0.5 * em : below });
        caption = false;
      } else if (name === "ul" || name === "ol") {
        push(name, box.name === "li" ? { left: 1.5 * em, above: item, below: item } : { left: 1.5 * em, below: below });
      } else if (name === "li") push(name, { above: item, below: item });
      else if (name === "blockquote") push(name, { left: 1.15 * em + 2, below: below });
      else if (name === "hr") { flush(); space(2.4 * em); solid(1); space(2.4 * em); }
      else if (/^(div|section|article|figure|figcaption|summary|center|details|dl|dt|dd)$/.test(name)) push(name, {});
      else if (name === "br") { if (!box.gone || lines) text().br(height()); }
      else if (name === "img") picture(tag);
      else if (name === "input") { if (!/Larger picture/.test(tag)) text().add(1.3 * em, height()); }
      else if (name === "code") code++;
    }
    flush();
    y += gap + 6 * em;
    // Boxes of 80vh: find the window that holds the page it gives them.
    var rest = boxed.reduce(function (sum, h) { return sum - Math.min(h, BOX * TALLEST); }, y), page = y;
    for (var i = 0; boxed.length && i < 20; i++) {
      var most = BOX * Math.min(TALLEST, Math.max(SHORTEST, page));
      page = boxed.reduce(function (sum, h) { return sum + Math.min(h, most); }, rest);
    }
    return page;
  }

  function fit(html, cfg, page) {
    if (!cfg.fitWindow || cfg.surface === "cli" || page.facts.bodyOnly) return 0;
    // What stands above the title counts too. Asking again is safe: the hook only returns text.
    var top = SD.plugins().map(function (id) {
      var p = SD.plugin(id);
      return typeof p.top === "function" ? p.top(cfg, page) || "" : "";
    }).join("");
    return pageHeight(top + html, cfg, /<img\b/i.test(html) ? page.pictures(html) : {});
  }

  // ---- resumeReading: the place in the browser page ----
  // One entry per document in the store of the browser, under the id the host made from the
  // path of the source. It holds a fingerprint and numbers, never text.

  var KEY = "sd-place-", KEPT = 500;
  var PASSAGES = "p,h1,h2,h3,h4,h5,h6,li,tr,pre";

  // Opening the store throws when the browser blocks it.
  function storeOf(win) {
    try { return win.localStorage || null; } catch (e) { return null; }
  }

  function placeKeys(store) {
    var keys = [];
    for (var i = 0; i < store.length; i++) if (store.key(i).indexOf(KEY) === 0) keys.push(store.key(i));
    return keys;
  }

  function read(store, key) {
    try {
      var p = JSON.parse(store.getItem(key));
      return p && isFinite(p.n) && isFinite(p.part) && typeof p.text === "string" ? p : null;
    } catch (e) { return null; }
  }

  // Keep the places used last.
  function prune(store) {
    var keys = placeKeys(store);
    if (keys.length <= KEPT) return;
    keys.map(function (k) { var p = read(store, k); return { key: k, at: p && p.at || 0 }; })
      .sort(function (a, b) { return b.at - a.at; }).slice(KEPT)
      .forEach(function (e) { store.removeItem(e.key); });
  }

  // The passages of the document, without the outline and the words Spacedown adds.
  function passages(doc) {
    return Array.prototype.filter.call(doc.querySelectorAll(PASSAGES), function (el) {
      return !el.closest("nav,.sd-aside") && el.getClientRects().length > 0;
    });
  }

  // A word Spacedown adds ("New") comes and goes, so it is no part of the passage.
  function textMark(el) {
    if (el.querySelector(".sd-aside")) {
      el = el.cloneNode(true);
      Array.prototype.forEach.call(el.querySelectorAll(".sd-aside"), function (add) { add.remove(); });
    }
    return SD.fingerprint(el.textContent.replace(/\s+/g, " ").trim());
  }

  // The passage at the top of the window, and how much of it is already above.
  function placeNow(doc) {
    var all = passages(doc), n = -1;
    for (var i = 0; i < all.length && all[i].getBoundingClientRect().top <= 1; i++) n = i;
    if (n < 0) return null;
    var r = all[n].getBoundingClientRect();
    return { n: n, text: textMark(all[n]), part: Math.round(-r.top / r.height * 1000) / 1000, at: Date.now() };
  }

  // The same words, nearest to where they were; else the passage that has their number now.
  function find(doc, place) {
    var all = passages(doc), best = -1;
    all.forEach(function (el, i) {
      if ((best < 0 || Math.abs(i - place.n) < Math.abs(best - place.n)) && textMark(el) === place.text) best = i;
    });
    return best < 0 ? { el: all[Math.min(place.n, all.length - 1)], part: 0 } : { el: all[best], part: place.part };
  }

  function resume(doc, cfg, facts) {
    var win = doc.defaultView, store = win && storeOf(win);
    if (!store) return;
    try {
      if (!cfg.resumeReading) { placeKeys(store).forEach(function (k) { store.removeItem(k); }); return; }
      if (!facts.documentId) return;
      prune(store);
    } catch (e) { return; }
    var key = KEY + facts.documentId, place = win.location.hash.length > 1 ? null : read(store, key);
    var went = null, timer = 0, ready = false;

    function go() {
      var to = place && find(doc, place);
      if (!to || !to.el) return;
      var r = to.el.getBoundingClientRect();
      win.scrollTo({ top: win.scrollY + r.top + to.part * r.height, behavior: "instant" });
      went = win.scrollY;
    }
    function save() {
      timer = 0;
      if (!ready) return;
      try {
        var now = win.scrollY > win.innerHeight ? placeNow(doc) : null;
        if (now) store.setItem(key, JSON.stringify(now)); else store.removeItem(key);
      } catch (e) { /* the store is full or closed: the page reads the same without it */ }
    }
    // On a reload the browser would put its own place over this one.
    if (place) win.history.scrollRestoration = "manual";
    doc.addEventListener("DOMContentLoaded", go);
    win.addEventListener("load", function () {
      // Pictures may have moved the text since. A reader who already scrolled stays there.
      if (went !== null && Math.abs(win.scrollY - went) < 2) go();
      if (place) win.history.scrollRestoration = "auto";
      ready = true;
    });
    win.addEventListener("scroll", function () { if (ready && !timer) timer = win.setTimeout(save, 250); }, { passive: true });
    win.addEventListener("pagehide", save);
  }

  SD.register({ id: "opening", order: 40, height: fit, init: resume });
})(typeof globalThis !== "undefined" ? globalThis : this);
