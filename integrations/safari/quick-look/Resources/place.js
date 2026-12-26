// place.js: "Copy with place": the selected words as a quote, with the file and the lines they
// stand on, to paste into a chat. SD.placeText makes the text for both places it comes from: the
// button of the browser page (below) and the Service of the app (PlaceService.swift), which hands
// over the selection of the preview. The lines come from the marks of ql-render.js.
(function (global) {
  "use strict";
  var SD = global.SD;

  // ---- The text ---------------------------------------------------------------------------

  var LONG = 1500, KEPT = 700; // characters
  var PASSAGE = {}, LINE = { li: 1, tr: 1, br: 1, dt: 1, dd: 1, summary: 1, figcaption: 1 };
  "p h1 h2 h3 h4 h5 h6 pre table blockquote div section article figure details dl ul ol hr".split(" ").forEach(function (t) { PASSAGE[t] = 1; });
  var UNSEEN = /^(?:head|style|script|title|button|svg|textarea|select|math)$/;
  // Words of ours, and the number of a footnote, which would stick to the word before it.
  var OURS = /\sclass="(?:[^"]* )?(?:sd-aside|footnote-ref|footnote-back)[" ]/;
  var EMPTY = /^(?:br|hr|img|input|wbr|col|meta|link|base|source)$/;
  var NAMES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };

  function decode(s) {
    return s.replace(/&(?:#(\d+)|#[xX]([\da-fA-F]+)|(\w+));/g, function (all, dec, hex, name) {
      var code = dec ? +dec : parseInt(hex, 16);
      if (name) return Object.prototype.hasOwnProperty.call(NAMES, name) ? NAMES[name] : all;
      return code > 0 && code <= 0x10FFFF ? String.fromCodePoint(code) : "\ufffd";
    });
  }

  // "notes.md:12" or "notes.md:12-14". A 0 is a line that is not known.
  function readMark(value) {
    var m = /^([\s\S]*):(\d+)(?:-(\d+))?$/.exec(decode(value));
    // A page of someone else can write such a mark: no folder, and all of it on one line, as facts().
    return m && { name: m[1].replace(/^[\s\S]*\//, "").replace(/[\x00-\x1f\x7f\u2028\u2029]/g, " ").trim(), first: +m[2], last: +(m[3] || m[2]) };
  }

  // The lines of the quote, the name of the file, and the marks of the first and the last words.
  function read(html) {
    var out = [], text = "", ends = "", row = null, waits = 0, open = [], count = Object.create(null), name = "", first, last;
    var here = { pre: false, mark: null, list: false }, formula = false;
    // Another app may hand over anything: no pattern walks over a "<" outside of quotes, and a comment
    // without an end takes the rest, so that broken markup is read once and not again from each "<".
    var re = /<!--(?:[\s\S]*?-->|[\s\S]*)|<![a-zA-Z][^<>]*>|<(\/?)([a-zA-Z][\w:-]*)((?:[^<>"']|"[^"]*"|'[^']*')*)>|[^<]+|</g, m;

    function flush() {
      if (/\S/.test(text)) out.push(text.trimEnd());
      text = "";
    }
    // 1: a new line. 2: a new passage. It counts when more words come.
    function pause(size) {
      if (row) row[row.length - 1] += " ";
      else waits = Math.max(waits, size);
    }
    function endRow() {
      var cells = row && row.map(function (c) { return c.replace(/\s+/g, " ").trim(); });
      row = null;
      if (cells && cells.join("")) say(cells.join(" | "), true);
      pause(1);
    }
    function say(words, exact) {
      if (waits && /\S/.test(words)) {
        flush();
        if (waits === 2 && out.length) out.push("");
        waits = 0;
      }
      if (!exact && !here.pre) {
        words = words.replace(/\s+/g, " ");
        if (!text || ends === " ") words = words.replace(/^ /, "");
      }
      text += words;
      if (words) ends = words.slice(-1);
    }
    function words(s) {
      if (/\S/.test(s)) {
        if (first === undefined) first = here.mark;
        last = here.mark;
      }
      if (row) { row[row.length - 1] += s; return; }
      if (!here.pre) { say(s); return; }
      s.split("\n").forEach(function (line, i) {
        if (i) { if (!waits) { out.push(text.trimEnd()); text = ""; } }
        say(line);
      });
    }
    // Behind the element that starts at the match m.
    function skip(tag) {
      var depth = 1, ends = new RegExp("<(/?)" + tag + "\\b(?:[^<>\"']|\"[^\"]*\"|'[^']*')*>", "gi"), e;
      ends.lastIndex = re.lastIndex;
      while (depth && (e = ends.exec(html))) depth += e[1] ? -1 : 1;
      var end = depth ? html.length : ends.lastIndex, inside = html.slice(re.lastIndex, end);
      re.lastIndex = end;
      return inside;
    }

    while ((m = re.exec(html))) {
      var tag = m[2] && m[2].toLowerCase(), attrs = m[3];
      if (!tag) {
        if (m[0].charAt(0) !== "<") words(decode(m[0]));
        continue;
      }
      if (m[1]) {
        // The last open element of this name ends, and all that stand open in it.
        if (count[tag]) {
          do { var ended = open.pop(); count[ended.tag]--; } while (ended.tag !== tag);
          here = ended.before;
        }
        if (tag === "tr" || tag === "table") { if (row) endRow(); }
        if (PASSAGE[tag]) pause(here.list ? 1 : 2);
        else if (LINE[tag]) pause(1);
        continue;
      }
      // A formula is there twice, for the eye and for programs; the second has its source.
      if (tag === "span" && formula && /\sclass="katex-html"/.test(attrs)) { formula = false; skip(tag); continue; }
      if (UNSEEN.test(tag) || OURS.test(attrs)) {
        if (EMPTY.test(tag) || /\/$/.test(attrs)) continue;
        var inside = skip(tag), tex = tag === "math" && /<annotation\b[^<>]*>([\s\S]*?)<\/annotation>/.exec(inside.slice(0, inside.lastIndexOf("</annotation>") + 13));
        if (tex) { formula = true; words(decode(tex[1]).split("\n").map(function (line) { return line.trim(); }).filter(Boolean).join(" ")); }
        continue;
      }
      if (PASSAGE[tag]) pause(here.list ? 1 : 2);
      else if (LINE[tag]) pause(1);
      if (tag === "tr") { if (row) endRow(); row = [""]; row.fresh = true; }
      if (tag === "td" || tag === "th") {
        if (!row) row = [""]; else if (!row.fresh) row.push("");
        row.fresh = false;
      }
      // A diagram: its kind and its words.
      if (tag === "img" && /\sdata-sd-code=/.test(attrs)) words(decode((/\salt="([^"]*)"/.exec(attrs) || [])[1] || ""));
      if (EMPTY.test(tag)) continue;
      var place = tag === "a" && /\sdata-l="([^"]*)"/.exec(attrs), space = /white-space(?:-collapse)?:\s*([a-z-]+)/.exec(attrs);
      var next = { pre: here.pre, mark: here.mark, list: here.list || tag === "li" };
      if (tag === "pre") next.pre = true;
      else if (space) next.pre = /^(?:pre|break-spaces)/.test(space[1]);
      if (place) { next.mark = readMark(place[1]); if (next.mark) name = name || next.mark.name; }
      open.push({ tag: tag, before: here });
      count[tag] = (count[tag] || 0) + 1;
      here = next;
    }
    if (row) endRow();
    if (/\S/.test(text)) out.push(text.trimEnd());
    return { lines: out, name: name, first: first, last: last };
  }

  // No first and no last empty line.
  function trimmed(lines) {
    var from = 0, to = lines.length;
    while (from < to && !/\S/.test(lines[from])) from++;
    while (to > from && !/\S/.test(lines[to - 1])) to--;
    return lines.slice(from, to);
  }

  function quote(lines) {
    var text = lines.join("\n");
    if (text.length > LONG) {
      var head = KEPT, tail = text.length - KEPT;
      if (/[\ud800-\udbff]/.test(text.charAt(head - 1))) head--;
      if (/[\udc00-\udfff]/.test(text.charAt(tail))) tail++;
      text = text.slice(0, head).replace(/\s+$/, "") + "\n[...]\n" + text.slice(tail).replace(/^\n+/, "");
    }
    return text.split("\n").map(function (line) { return /\S/.test(line) ? "> " + line : ">"; }).join("\n") + "\n\n";
  }

  // html: the markup of the selection. plain: its plain text, for words from another app. name: the
  // file, when the caller knows it. "" when there is nothing to quote.
  SD.placeText = function (html, plain, name) {
    var got = read(String(html || "")), lines = trimmed(got.lines);
    name = got.name || name || "";
    if (!name) {
      lines = trimmed(String(plain || "").split(/\r\n|[\n\r\u2028\u2029]/));
      return lines.length ? quote(lines) : "";
    }
    if (!lines.length) return "";
    var from = got.first && got.first.first, to = got.last && got.last.last, place = "";
    // Only when both ends are known: never a guessed number.
    if (from && to && from <= to) place = from === to ? ", line " + from : ", lines " + from + " to " + to;
    return name + place + "\n" + quote(lines);
  };

  // ---- The button of the browser page -------------------------------------------------------

  var WAIT = 200, DONE = 1000, GAP = 7, EDGE = 8; // milliseconds, points
  // Not the document: the toolbar, the outline, the line on top. The source of a formula is not seen.
  var AWAY = "nav,button,input,textarea,select,script,style,noscript,math,.sd-aside,.sd-toolbar,.sd-ql-toolbar,.sd-rsvp-overlay";

  function css(cfg, page) {
    if (cfg.surface !== "cli" || !page.facts.name || page.facts.bodyOnly) return "";
    return ".sd-place{position:fixed;z-index:999;display:grid;gap:4px;font:13px/26px -apple-system,BlinkMacSystemFont,sans-serif;" +
      "-webkit-user-select:none;user-select:none}" +
      ".sd-place button{justify-self:center;height:28px;padding:0 11px;border:1px solid rgba(128,128,128,.4);border-radius:7px;" +
      "background:var(--ql-paper,Canvas);color:var(--ql-ink,CanvasText);font:inherit;letter-spacing:0;white-space:nowrap;" +
      "box-shadow:0 3px 12px rgba(0,0,0,.16);cursor:pointer}" +
      ".sd-place button:focus-visible{outline:2px solid var(--sd-chrome-accent,#1d5fd1);outline-offset:1px}" +
      ".sd-place.sd-did button{color:var(--sd-copy-done,#1c7c3c)}" +
      ".sd-place textarea{box-sizing:border-box;width:260px;height:64px;padding:6px 8px;border:1px solid rgba(128,128,128,.4);border-radius:7px;" +
      "background:var(--ql-paper,Canvas);color:var(--ql-ink,CanvasText);font:12px/16px ui-monospace,Menlo,monospace;resize:none;" +
      "-webkit-user-select:text;user-select:text}" +
      "@media print{.sd-place{display:none}}";
  }

  // The pieces of text of the document in the selection: [{ node, from, to }], or null for fewer
  // than two characters.
  function selected(doc) {
    var sel = doc.getSelection();
    if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
    var range = sel.getRangeAt(0), root = range.commonAncestorContainer, list = [], size = 0;
    if (root.nodeType !== 1) root = root.parentNode;
    var walker = doc.createTreeWalker(root, 4), node = range.startContainer;
    walker.currentNode = node;
    if (node.nodeType !== 3) node = walker.nextNode();
    for (; node; node = walker.nextNode()) {
      if (!range.intersectsNode(node)) { if (list.length) break; continue; }
      var from = node === range.startContainer ? range.startOffset : 0;
      var to = node === range.endContainer ? range.endOffset : node.nodeValue.length;
      var words = node.nodeValue.slice(from, to).trim();
      if (!words || node.parentNode.closest(AWAY)) continue;
      size += words.length;
      list.push({ node: node, from: from, to: to });
    }
    return size > 1 ? list : null;
  }

  // The markup of the selection. In a table whole rows count, and a formula counts whole.
  function markup(doc, list) {
    var a = list[0], z = list[list.length - 1], range = doc.createRange(), box = doc.createElement("div");
    function whole(node) { return node.parentNode.closest("tr") || node.parentNode.closest(".katex"); }
    if (whole(a.node)) range.setStartBefore(whole(a.node)); else range.setStart(a.node, a.from);
    if (whole(z.node)) range.setEndAfter(whole(z.node)); else range.setEnd(z.node, z.to);
    box.appendChild(range.cloneContents());
    // What stands around all of it: the mark of a line, a block of code.
    for (var up = range.commonAncestorContainer; up && up !== doc.body; up = up.parentNode) {
      if (!/^(?:A|PRE)$/.test(up.nodeName)) continue;
      var around = up.cloneNode(false);
      while (box.firstChild) around.appendChild(box.firstChild);
      box.appendChild(around);
    }
    return box.innerHTML;
  }

  // The last selected line that is in the window: its edges, and the text it is in.
  function lastLine(doc, list) {
    var win = doc.defaultView, range = doc.createRange(), line = null;
    for (var i = list.length; i--;) {
      range.setStart(list[i].node, list[i].from);
      range.setEnd(list[i].node, list[i].to);
      for (var rects = range.getClientRects(), k = rects.length; k--;) {
        var r = rects[k], middle = (r.top + r.bottom) / 2;
        if (!r.width || !r.height) continue;
        if (!line) {
          if (r.bottom > 0 && r.top < win.innerHeight) line = { node: list[i].node, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
        } else if (middle > line.top && middle < line.bottom) {
          line.left = Math.min(line.left, r.left);
          line.right = Math.max(line.right, r.right);
        } else return line;
      }
    }
    return line;
  }

  function init(doc, cfg, facts) {
    if (!doc.createTreeWalker || !facts || !facts.name) return;
    var win = doc.defaultView, box = doc.createElement("div"), button = doc.createElement("button");
    // state: "" (away), "ready", "done", or "hand": the browser did not copy, the person has to.
    var state = "", list = null, line = null, seen = null, text = "", field = null, timer = 0, held = false, waiting = 0;
    box.className = "sd-place sd-aside";
    button.type = "button";
    box.appendChild(button);

    function rangeNow() {
      var sel = doc.getSelection();
      return sel && sel.rangeCount && !sel.isCollapsed ? sel.getRangeAt(0).cloneRange() : null;
    }
    function same(a, b) {
      return !!a && !!b && a.startContainer === b.startContainer && a.startOffset === b.startOffset &&
        a.endContainer === b.endContainer && a.endOffset === b.endOffset;
    }
    function reselect() {
      var sel = doc.getSelection();
      sel.removeAllRanges();
      sel.addRange(seen);
    }
    function away() {
      win.clearTimeout(timer);
      if (!state) return;
      var lost = state === "hand" || doc.activeElement === button;
      state = "";
      box.remove();
      if (field) { field.remove(); field = null; }
      if (lost) reselect();
    }
    // Under the line, or above it where the window ends; beside a Copy button of a block of code.
    function put() {
      var w = box.offsetWidth, h = box.offsetHeight, wide = doc.documentElement.clientWidth, high = win.innerHeight;
      var x = Math.max(EDGE, Math.min((line.left + line.right - w) / 2, wide - w - EDGE));
      var y = line.bottom + GAP + h > high ? line.top - GAP - h : line.bottom + GAP;
      y = Math.max(EDGE, Math.min(y, high - h - EDGE));
      doc.querySelectorAll(".sd-copy-code").forEach(function (copy) {
        var c = copy.getBoundingClientRect();
        if (x >= c.right + EDGE || x + w + EDGE <= c.left || y >= c.bottom || y + h <= c.top) return;
        if (c.left - EDGE - w >= EDGE) x = c.left - EDGE - w; else y = c.bottom + GAP;
      });
      box.style.left = x + "px";
      box.style.top = y + "px";
    }
    function show() {
      var range = rangeNow();
      if (!range || same(range, seen)) return;
      list = selected(doc);
      line = list && lastLine(doc, list);
      if (!line) return;
      var at = line.node.parentNode.getBoundingClientRect();
      line.dx = line.left - at.left;
      line.dy = line.top - at.top;
      seen = range;
      state = "ready";
      box.classList.remove("sd-did");
      button.textContent = "Copy with place";
      doc.body.appendChild(box);
      put();
    }
    function later() {
      win.clearTimeout(timer);
      timer = win.setTimeout(show, WAIT);
    }
    // The page scrolled: go along with the line, and go when it is out of the window.
    function follow() {
      if (!state) return;
      var at = line.node.parentNode && line.node.parentNode.getBoundingClientRect();
      if (!at) { away(); return; }
      var x = at.left + line.dx - line.left, y = at.top + line.dy - line.top;
      line.left += x; line.right += x; line.top += y; line.bottom += y;
      if (line.bottom <= 0 || line.top >= win.innerHeight) away(); else put();
    }
    function done() {
      if (state === "hand") { state = "ready"; field.remove(); field = null; reselect(); }
      state = "done";
      button.textContent = "Copied";
      box.classList.add("sd-did");
      put();
      win.clearTimeout(timer);
      timer = win.setTimeout(away, DONE);
    }
    function byHand() {
      state = "hand";
      button.textContent = "Press Command C";
      field = doc.createElement("textarea");
      field.readOnly = true;
      field.value = text;
      field.setAttribute("aria-label", "The text with its place");
      field.addEventListener("copy", function () { win.setTimeout(function () { if (state === "hand") done(); }, 0); });
      box.appendChild(field);
      put();
      field.focus({ preventScroll: true });
      field.select();
    }
    function copy() {
      if (state !== "ready") return;
      text = SD.placeText(markup(doc, list), "", facts.name);
      var board = win.navigator.clipboard, asked = seen;
      function still(fn) { return function () { if (state === "ready" && seen === asked) fn(); }; }
      if (board && board.writeText) board.writeText(text).then(still(done), still(byHand)); else byHand();
    }

    button.addEventListener("click", copy);
    win.addEventListener("mousedown", function (ev) {
      // The click must not take the selection away.
      if (box.contains(ev.target)) { if (ev.target !== field) ev.preventDefault(); return; }
      held = ev.button === 0;
      away();
    }, true);
    ["mouseup", "dragend"].forEach(function (name) {
      win.addEventListener(name, function (ev) {
        if (!held) return;
        held = false;
        if (!box.contains(ev.target)) later();
      }, true);
    });
    doc.addEventListener("selectionchange", function () {
      if (state === "hand") return;
      var range = rangeNow();
      // Safari drops the selection when the button gets the focus; away() puts it back.
      if (range ? same(range, seen) : state && doc.activeElement === button) return;
      if (!range) seen = null;
      away();
      if (range && !held) later();
    });
    win.addEventListener("keydown", function (ev) {
      if (!state) return;
      if (ev.key === "Escape") away();
      else if (ev.key === "Tab" && state === "ready" && !ev.shiftKey && !ev.metaKey && !ev.ctrlKey && !ev.altKey && doc.activeElement !== button) button.focus({ preventScroll: true });
      else return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
    }, true);
    ["scroll", "resize"].forEach(function (name) {
      win.addEventListener(name, function () {
        if (!state) return;
        win.cancelAnimationFrame(waiting);
        waiting = win.requestAnimationFrame(follow);
      }, true);
    });
  }

  SD.register({ id: "place", order: 300, css: css, init: init });
})(typeof globalThis !== "undefined" ? globalThis : this);
