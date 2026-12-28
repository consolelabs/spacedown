// changes.js: marks the passages that are new since the document was last opened, and says
// what to remember for the next time. Setting: markChanges. Sets page.changes for the line on
// top (reading.js).
//
// The memory of one document holds fingerprints and dates, never text:
//   { v: 1, seen: [fp], shown: { "<ms>": [fp] }, gone: { "<ms>": [fp] } }
// seen: read before. shown: new, first shown at that time, marked for ten minutes from then.
// gone: also in one of the other two, but not in the text since that time; after ten minutes
// it is forgotten.
//
//   what happens                     what the reader sees      what is kept
//   first open, or memory lost       no marks                  every passage as seen
//   same text                        no marks                  the same
//   changed text                     bars, their number        the new ones as shown now
//   opened again inside ten minutes  the same marks            the same dates
//   opened again after ten minutes   no marks                  shown becomes seen
//   mostly new (over 60 percent)     no bars, "mostly new"     like changed text
//   moved                            as if nothing happened    the host brings the memory along
//   copied                           no marks                  a first open
//   setting off                      no marks                  nothing: the memory is deleted
//
// Two surfaces, two memories. The preview finds its memory in facts.memory and is marked at
// render time, with CSS alone. The browser page keeps its own in localStorage under the
// document id, so it is marked at page time (init), and its bars stand in a layer of their
// own: a theme there may indent, frame or scroll a passage in any way.
// Keep nothing about a document in a file variable: pass it on through `page`. Hooks:
// docs/contract-r1.md.
(function (global) {
  "use strict";
  if (!global.SD) return;
  var SD = global.SD;

  var TEN_MINUTES = 10 * 60 * 1000;
  var MOSTLY = 0.6;
  var MAX_KEPT = 50000; // fingerprints; the preview keeps no memory over 1 MB
  var MAX_DOCUMENTS = 500;
  var STORE = "sd-changes:";

  // ---- the passages of a page ----

  var PASSAGE = { p: 1, h1: 1, h2: 1, h3: 1, h4: 1, h5: 1, h6: 1, li: 1, tr: 1, pre: 1 };
  var BOX = { ul: 1, ol: 1, blockquote: 1, table: 1 };
  // What stands in these is not text of the document. The number of a footnote (a) changes
  // with every note above it.
  var SKIP = { script: /<\/script/gi, style: /<\/style/gi, textarea: /<\/textarea/gi, title: /<\/title/gi,
    template: /<\/template/gi, button: /<\/button/gi, a: /<\/a/gi,
    // A browser reads what stands in these as plain text.
    iframe: /<\/iframe/gi, xmp: /<\/xmp/gi, noembed: /<\/noembed/gi, noframes: /<\/noframes/gi };
  // The tags that say where a passage starts, ends or changes. All others stay in the text and
  // go in one step at the end (plain): code and formulas are mostly tags, and the script
  // engine of the preview may run without its compiler, where each step here counts.
  // TAG looks at the first letter only, a longer pattern takes three times as long.
  var TAG = /<(?:!--|span class="katex">|(\/?)([abhiloptu][a-z0-9]*|script|style|xmp|noembed|noframes)(?=[\s\/>]))/gi;
  var KNOWN = {};
  [PASSAGE, BOX, SKIP, { input: 1, img: 1 }].forEach(function (names) {
    Object.keys(names).forEach(function (name) { KNOWN[name] = 1; });
  });
  var ATTRS = /(?:"[^"]*"|'[^']*'|[^'">])*>/y;

  // What a reader sees of a passage. Spaces and line breaks do not count.
  function plain(html) { return html.replace(/<\/?[a-zA-Z][^>]*>|\s+/g, ""); }

  // A short hash of a text and its length, two characters at a time: half the time of
  // SD.fingerprint, and one text in some millions taken for another only costs its bar.
  function fingerprint(text) {
    var h = 0x5eadbeef, pairs = text.length & ~1;
    for (var i = 0; i < pairs; i += 2) {
      h = Math.imul(h ^ (text.charCodeAt(i) | text.charCodeAt(i + 1) << 16), 2654435761);
      h ^= h >>> 15;
    }
    if (pairs < text.length) h = Math.imul(h ^ text.charCodeAt(pairs), 2654435761);
    return ((h ^ (h >>> 13)) >>> 0).toString(36) + "." + text.length.toString(36);
  }

  // The end of the span that starts at `at`.
  function spanEnd(html, at) {
    var depth = 1, i = at + 5, opens = html.indexOf("<span", i);
    while (depth) {
      var ends = html.indexOf("</span>", i);
      if (ends < 0) return html.length;
      if (opens >= 0 && opens < ends) { depth++; i = opens + 5; opens = html.indexOf("<span", i); }
      else { depth--; i = ends + 7; }
    }
    return i;
  }

  function attr(attrs, name) {
    var m = new RegExp("\\s" + name + "\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'>]+))", "i").exec(attrs);
    return m ? m[1] || m[2] || m[3] || "" : "";
  }

  // The passages of html, in order: { print, n, tag, attrs, at, inside, own, end, lists, quotes }.
  //   n        which start tag of a passage element it is, to find it again in a live page
  //   at, end  the element; inside: after its start tag; own: where its own text ends
  //   lists, quotes  how many of them it stands in; a list with numbers counts 1.1, as it is wider
  //   out            how much further out its bar goes, in tenths of a list: a number of three digits
  //                  or more reaches the place of the bar. Counted in "lists" too.
  // A list item is one passage, with its first paragraph. A block further down in the item
  // (a paragraph, code, an inner list) is not part of it. All text in a table row is the row.
  // The label of a callout ("Note") belongs to the first passage of the callout.
  function passages(html) {
    var all = [], open = [], count = {}, lists = 0, quotes = 0, label = null, n = -1, from = 0, broken = false, m, tag;

    // The passage that text or a block at this place belongs to.
    function holder() { return open.length ? open[open.length - 1].holder : null; }
    function start(tag, n, passage) {
      count[tag] = (count[tag] || 0) + 1;
      open.push({ tag: tag, n: n, passage: passage, holder: passage || holder() });
    }
    function add(s) {
      var p = holder();
      if (p) p.text += s;
    }
    function closeLast(at, end) {
      var o = open.pop(), p = o.passage;
      count[o.tag]--;
      if (p && p.n === o.n) {
        p.end = end;
        if (!p.own) p.own = at;
      }
      if (o.tag === "ul" || o.tag === "ol") lists -= o.tag === "ol" ? 11 : 10;
      if (o.tag === "blockquote") { quotes--; label = null; }
    }
    // Close the last open tag of this name, and what is still open in it.
    function close(tag, limit, at, end) {
      if (!count[tag]) return;
      for (var i = open.length - 1; i >= 0 && !(limit && limit[open[i].tag]); i--) {
        if (open[i].tag !== tag) continue;
        while (open.length > i + 1) closeLast(at, at);
        closeLast(at, end);
        return;
      }
    }

    TAG.lastIndex = 0;
    while ((m = TAG.exec(html))) {
      if (m[2] !== undefined && !KNOWN[tag = m[2].toLowerCase()]) continue;
      if (m.index > from) add(html.slice(from, m.index));
      var at = m.index, attrs = "";
      if (m[2] === undefined) {
        if (m[0] === "<!--") from = html.indexOf("-->", at) < 0 ? html.length : html.indexOf("-->", at) + 3;
        else {
          // A formula is what its author wrote; its many boxes only draw that.
          from = spanEnd(html, at);
          var tex = html.indexOf("<annotation", at);
          if (tex >= 0 && tex < from) add(html.slice(tex, html.indexOf("</annotation", tex)));
        }
        TAG.lastIndex = from;
        continue;
      }
      from = TAG.lastIndex + 1;
      if (html.charAt(from - 1) !== ">") {
        // A quote without an end: from there on a tag ends at the next ">", and without one
        // there is no more text. So the end of the document is looked for once.
        ATTRS.lastIndex = from - 1;
        var rest = broken ? null : ATTRS.exec(html);
        if (!rest) {
          broken = true;
          ATTRS.lastIndex = html.indexOf(">", from - 1) + 1;
          if (!ATTRS.lastIndex) break;
        }
        attrs = html.slice(from - 1, ATTRS.lastIndex - 1);
        from = ATTRS.lastIndex;
      }
      TAG.lastIndex = from;
      if (m[1]) {
        if (PASSAGE[tag] || BOX[tag]) close(tag, null, at, from);
        continue;
      }
      if (SKIP[tag] && (tag !== "a" || /\sclass="footnote-ref"/.test(attrs) && /^<sup>\d+<\/sup><\/a>/.test(html.slice(from, from + 40)))) {
        SKIP[tag].lastIndex = from;
        var stop = SKIP[tag].exec(html);
        TAG.lastIndex = from = stop ? stop.index : html.length;
        continue;
      }
      if (tag === "input") { if (/checkbox/i.test(attrs)) add(/\schecked\b/i.test(attrs) ? "[x]" : "[ ]"); continue; }
      // A diagram (diagrams.js) is its code: its picture also changes with the theme and the day.
      if (tag === "img" && attrs.indexOf(' data-sd-code="') >= 0) { add("[" + attr(attrs, "data-sd-code") + "]"); continue; }
      if (tag === "img") { add("[" + attr(attrs, "alt") + "|" + attr(attrs, "src") + "]"); continue; }
      if (!PASSAGE[tag] && !BOX[tag]) continue;

      // End tags that HTML lets a document leave out.
      if (open.length && open[open.length - 1].tag === "p") closeLast(at, at);
      if (tag === "li") close("li", { ul: 1, ol: 1 }, at, at);
      if (tag === "tr") close("tr", { table: 1 }, at, at);

      var up = holder(), item = up && up.tag === "li";
      var firstParagraph = item && !up.own && tag === "p" && !/\S/.test(up.text);
      if (item && !up.own && !firstParagraph) up.own = at;
      if (BOX[tag]) {
        if (tag === "ul" || tag === "ol") lists += tag === "ol" ? 11 : 10;
        if (tag === "blockquote") quotes++;
        start(tag, -1, null);
        if (tag === "ol") open[open.length - 1].next = parseInt(attr(attrs, "start"), 10) || 1;
        continue;
      }
      n++;
      var list = tag === "li" && open[open.length - 1], out = 0;
      if (list && list.next) out = Math.max(0, String(list.next++).length * 4 - 10);
      var passage = up;
      if (firstParagraph) {
        // The paragraph takes the place of its item. Text after it in the item is nobody's.
        for (var i = open.length - 1; open[i].passage !== up; i--);
        open[i].passage = open[i].holder = { tag: "li", n: -1, own: at, text: "" };
        up.tag = tag; up.attrs = attrs; up.n = n; up.at = at; up.inside = from;
      } else if (!up || item) {
        passage = { n: n, tag: tag, attrs: attrs, at: at, inside: from, own: 0, end: 0,
          lists: (lists + out) / 10, out: out, quotes: quotes, text: "", label: "" };
        if (label) { passage.label = label.text; label.text = ""; label = null; }
        else if (tag === "p" && /\sclass="sd-callout-head"/.test(attrs)) label = passage;
        all.push(passage);
      }
      start(tag, n, passage);
    }
    while (open.length) closeLast(html.length, html.length);

    return all.filter(function (p) {
      // Cells are told apart, so that a word moved to the next cell is a change.
      var text = plain(p.tag === "tr" ? p.text.replace(/<t[dh]\b/gi, "|$&") : p.text);
      p.print = fingerprint(plain(p.label) + text);
      return /[^|]/.test(text);
    });
  }

  // ---- the memory of a document ----

  function eachDated(group, now, fn) {
    if (!group || typeof group !== "object") return;
    Object.keys(group).forEach(function (key) {
      var at = Math.min(+key, now); // a clock that was ahead: the ten minutes start again
      if (isFinite(at) && Array.isArray(group[key])) group[key].forEach(function (print) { fn(print, at); });
    });
  }

  // { fresh: the set of fingerprints to mark, memory: what to keep }
  function compare(prints, memory, now) {
    var known = new Map(), fresh = new Set(), next = { v: 1, seen: [], shown: {}, gone: {} }, kept = 0;
    var first = !memory || memory.v !== 1 || !Array.isArray(memory.seen);
    if (!first) {
      memory.seen.forEach(function (print) { known.set(print, { shown: null, gone: null }); });
      eachDated(memory.shown, now, function (print, at) {
        known.set(print, { shown: now - at < TEN_MINUTES ? at : null, gone: null });
      });
      eachDated(memory.gone, now, function (print, at) {
        if (now - at >= TEN_MINUTES) known.delete(print);
        else if (known.has(print)) known.get(print).gone = at;
      });
    }
    function keep(print, k) {
      kept++;
      if (k.shown === null) next.seen.push(print);
      else (next.shown[k.shown] = next.shown[k.shown] || []).push(print);
      if (k.gone !== null) (next.gone[k.gone] = next.gone[k.gone] || []).push(print);
    }
    new Set(prints).forEach(function (print) {
      var k = known.get(print) || { shown: first ? null : now, gone: null };
      k.gone = null;
      if (k.shown !== null) fresh.add(print);
      keep(print, k);
      known.delete(print);
    });
    known.forEach(function (k, print) {
      if (k.gone === null) k.gone = now;
      keep(print, k);
    });
    // Too much to keep: the next open is a first open.
    return { fresh: fresh, memory: kept > MAX_KEPT ? {} : next };
  }

  // The new passages, the numbers for the line on top, and the memory to keep.
  function review(html, memory, now) {
    var list = passages(html);
    var result = compare(list.map(function (p) { return p.print; }), memory, now);
    var fresh = list.filter(function (p) { return result.fresh.has(p.print); });
    return {
      fresh: fresh,
      memory: result.memory,
      changes: { count: fresh.length, mostly: fresh.length > MOSTLY * list.length, firstId: "" }
    };
  }

  // An id the document does not use.
  function freeId(html) {
    var id = "sd-new";
    while (html.indexOf(id) >= 0) id += "-";
    return id;
  }

  // ---- the preview: marks in the HTML ----

  // Each new passage gets data-sd-new="<lists>-<quotes>": how deep it stands says how far out
  // its bar goes. The box around a code block is there because the block cuts off what stands
  // outside it; the box around an item's own text because the item may hold older blocks.
  function mark(html, found) {
    var changes = found.changes, inserts = [], out = "", from = 0;
    found.fresh.forEach(function (p, i) {
      var id = "", flag = changes.mostly ? "" : ' data-sd-new="' + p.lists + "-" + p.quotes + '"';
      if (i === 0) {
        var own = attr(p.attrs, "id");
        changes.firstId = own.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">").replace(/&amp;/g, "&") || freeId(html);
        if (!own) id = ' id="' + changes.firstId + '"';
      }
      // The first cell of a header keeps its ::before for the header that stays in view.
      var head = flag && p.tag === "tr" && /^\s*<th\b[^>]*>/i.exec(html.slice(p.inside, p.end));
      if (head) inserts.push([p.inside + head[0].length, "<i" + flag + "></i>"]);
      var boxed = head || flag && (p.tag === "pre" || p.tag === "li");
      var inTag = boxed ? id : id + flag;
      if (inTag) inserts.push([p.at + 1 + p.tag.length, inTag]);
      if (boxed && !head) {
        inserts.push([p.tag === "pre" ? p.at : p.inside, "<div" + flag + ">"]);
        inserts.push([p.tag === "pre" ? p.end : p.own, "</div>"]);
      }
    });
    inserts.sort(function (a, b) { return a[0] - b[0]; }).forEach(function (x) {
      out += html.slice(from, x[0]) + x[1];
      from = x[0];
    });
    return out + html.slice(from);
  }

  // The word for VoiceOver is generated text, so it is in no copy, no word count and no
  // outline. In the preview it stands inside the bar, too narrow to be seen.
  var AT = "[data-sd-new]:not(tr)::before,tr[data-sd-new]>:first-child::before";
  var WORD = AT + '{content:"New";position:absolute;overflow:hidden;font-size:1px;line-height:1;' +
    "text-indent:0;color:transparent;pointer-events:none}";
  var BAR = "width:3px;border-radius:2px;background:var(--sd-new)";
  var LIGHT = "--sd-new:color-mix(in srgb,#1f7ae0 62%,var(--ql-ink))", DARK = LIGHT.replace("#1f7ae0", "#6cb2ff");
  function scheme(light, dark) {
    return ":root{" + light + '}@media (prefers-color-scheme:dark){:root:not([data-sd-appearance="light"]){' + dark + "}}" +
      ':root[data-sd-appearance="dark"]{' + dark + "}";
  }
  // Safari before 16.2 mixes no colors.
  var COLOURS = scheme(LIGHT, DARK) + "@supports not (color:color-mix(in srgb,red,red)){" + scheme("--sd-new:#1f7ae0", "--sd-new:#6cb2ff") + "}" +
    ":root{--sd-dots:var(--sd-new)}p.sd-line a{color:var(--sd-new)}";
  // The jump from the line on top must not end under the toolbar.
  var JUMP = '[data-sd-new],[id^="sd-new"]{scroll-margin-top:4rem}';

  // The bar of a header moves with it, so it stands in its first cell, on both surfaces.
  var HEAD = "th>i[data-sd-new]{position:absolute;inset:0;pointer-events:none}";

  function previewCss(fresh) {
    var depths = {};
    fresh.forEach(function (p) { depths[p.lists + "-" + p.quotes] = p; });
    // The indents of ql-reading.css: a list --ql-list, one with numbers 1.1 of it, a quote 1.15em and its line. In rem, because the
    // bar has a letter size of 1px.
    var indents = Object.keys(depths).map(function (key) {
      var p = depths[key];
      return '[data-sd-new="' + key + '"]{--sd-new-in:calc(' + p.lists + " * var(--ql-list) * 1rem + " + p.quotes + " * (1.15rem + 2px))}";
    }).join("");
    return [COLOURS, JUMP, indents, WORD,
      "[data-sd-new]:not(tr),tr[data-sd-new]>:first-child{position:relative}",
      AT + "{" + BAR + ";top:.22rem;bottom:.22rem;left:calc(-18px - var(--sd-new-in,0px))}",
      HEAD,
      // A table in its own box has room for 18 points on its left (reading.js), at any depth.
      "table.sd-wide [data-sd-new]{--sd-new-in:0px}",
      // On a slide the text has another size and place.
      "#sd-present:checked~.sd-slide [data-sd-new]::before,#sd-present:checked~.sd-slide tr[data-sd-new]>:first-child::before{display:none}",
      "@media print{" + AT + "{display:none}}"
    ].join("\n");
  }

  // ---- the browser page: marks in the live document ----

  var PAGE_CSS = [COLOURS, JUMP, WORD, AT + "{width:1px;height:1px}", HEAD,
    "th>i[data-sd-new]::before{" + BAR + ";height:auto;top:.22rem;bottom:.22rem;left:calc(-18px - var(--sd-new-in,0px))}",
    ".sd-new-bars{position:absolute;top:0;left:0;width:0;height:0}",
    ".sd-new-bars i{position:absolute;" + BAR + "}",
    "#sd-present:checked~.sd-new-bars{display:none}",
    "@media print{.sd-new-bars," + AT + "{display:none}}"
  ].join("\n");

  // The memories of the page, "<ms opened> <json>" for each document. Every way the store can
  // fail (switched off, full, broken) ends in a first open.
  function storeOf(doc) {
    try { return doc.defaultView && doc.defaultView.localStorage || null; } catch (e) { return null; }
  }
  function storedKeys(store) { // the document opened last comes first
    var keys = [];
    for (var i = 0; i < store.length; i++) if (store.key(i).indexOf(STORE) === 0) keys.push(store.key(i));
    var opened = {};
    keys.forEach(function (key) { opened[key] = parseInt(store.getItem(key), 10) || 0; });
    return keys.sort(function (a, b) { return opened[b] - opened[a]; });
  }
  function recall(store, key) {
    try { return JSON.parse(store.getItem(key).replace(/^\d+ /, "")); } catch (e) { return null; }
  }
  function remember(store, key, memory, now) {
    var others = storedKeys(store).filter(function (k) { return k !== key; });
    others.splice(MAX_DOCUMENTS - 1).forEach(function (k) { store.removeItem(k); });
    for (;;) {
      try { store.setItem(key, now + " " + JSON.stringify(memory)); return; } catch (e) {
        if (!others.length) { store.removeItem(key); return; }
        store.removeItem(others.pop()); // full: the oldest makes room
      }
    }
  }

  // Magazine keeps a margin for its headings, so the text can start further in than its section.
  function textLeft(root, win) {
    return root.getBoundingClientRect().left + parseFloat(win.getComputedStyle(root).paddingLeft);
  }

  function drawBars(doc, marked) {
    var win = doc.defaultView, layer = doc.createElement("div");
    layer.className = "sd-new-bars";
    layer.setAttribute("aria-hidden", "true");
    marked.forEach(function () { layer.appendChild(doc.createElement("i")); });
    doc.body.appendChild(layer);

    function place() {
      var origin = layer.getBoundingClientRect();
      var boxes = marked.map(function (x) {
        var r = x.el.getBoundingClientRect(), top = r.top, bottom = r.bottom, left = textLeft(x.root, win);
        if (x.inner) bottom = x.inner.getBoundingClientRect().top - parseFloat(win.getComputedStyle(x.inner).marginTop);
        for (var up = x.el.parentElement; up && up !== x.root; up = up.parentElement) {
          var box = up.getBoundingClientRect();
          left = Math.min(left, box.left);
          // Rows scrolled out of a table's own box take their bars along.
          if (x.row && /auto|scroll|hidden/.test(win.getComputedStyle(up).overflowY)) {
            top = Math.max(top, box.top + (up.tHead ? up.tHead.offsetHeight : 0));
            bottom = Math.min(bottom, box.bottom);
          }
        }
        var trim = r.height > 0 ? 0.22 * parseFloat(win.getComputedStyle(x.root).fontSize) : 0;
        return { top: top + trim - origin.top, height: bottom - top - 2 * trim, left: Math.max(1, left - 18 - x.out) - origin.left };
      });
      boxes.forEach(function (b, i) {
        var style = layer.children[i].style;
        style.display = b.height > 0 ? "" : "none";
        style.top = b.top + "px";
        style.height = b.height + "px";
        style.left = b.left + "px";
      });
    }
    place();
    if (win.ResizeObserver) {
      var watch = new win.ResizeObserver(place);
      watch.observe(doc.body);
      marked.forEach(function (x) { watch.observe(x.el); });
    }
    doc.addEventListener("scroll", function (ev) { if (ev.target !== doc) place(); }, true);
  }

  function init(doc, cfg, facts) {
    var store = storeOf(doc);
    if (!store) return;
    if (!cfg.markChanges) {
      storedKeys(store).forEach(function (key) { store.removeItem(key); });
      return;
    }
    if (!facts.documentId) return;
    var key = STORE + facts.documentId, names = Object.keys(PASSAGE).join(","), html = "", elements = [];
    var skipped = Object.keys(SKIP).filter(function (tag) { return tag !== "a"; }).join(",") + ",.sd-aside";
    // The text of the document: the slides of present.js, and the notes under it.
    doc.querySelectorAll("body > .sd-slide, body > #footnotes").forEach(function (root) {
      // Words Spacedown adds, such as the box for a missing picture, are not the document's. A
      // noscript is text here; only the preview, which runs no script, shows what is in it.
      var copy = root.cloneNode(true);
      copy.querySelectorAll(".sd-aside,noscript").forEach(function (el) { el.remove(); });
      html += copy.outerHTML;
      root.querySelectorAll(names).forEach(function (el) {
        if (!el.closest(skipped)) elements.push({ el: el, root: root });
      });
    });
    var found = review(html, recall(store, key), facts.now), changes = found.changes;
    remember(store, key, found.memory, facts.now);
    var marked = found.fresh.map(function (p) { return { el: elements[p.n].el, root: elements[p.n].root, tag: p.tag,
      out: p.out * 0.15 * parseFloat(doc.defaultView.getComputedStyle(elements[p.n].root).fontSize) }; });
    if (marked.length) {
      var first = marked[0].el;
      if (!first.id) first.id = freeId(html);
      changes.firstId = first.id;
    }
    // For reading.js, whose init runs after this one.
    facts.changes = changes;
    if (!marked.length || changes.mostly) return;
    marked.forEach(function (x) {
      x.row = x.tag === "tr";
      x.inner = x.tag === "li" ? x.el.querySelector(names + "," + Object.keys(BOX).join(",")) : null;
      var word = x.el;
      var head = x.row && x.el.querySelector("th");
      if (x.tag === "li" || x.tag === "pre" || head) {
        // An item has its dash in ::before, a header that stays in view its cover, and code may
        // be measured: an empty element says it.
        word = doc.createElement("i");
        (head || x.el).insertBefore(word, (head || x.el).firstChild);
      }
      word.setAttribute("data-sd-new", "");
      if (!head) return;
      x.head = true;
      var table = x.el.closest("table"), left = word.getBoundingClientRect().left - textLeft(x.root, doc.defaultView);
      if (table.scrollWidth <= table.clientWidth + 1) word.style.setProperty("--sd-new-in", Math.max(0, left) + "px");
    });
    drawBars(doc, marked.filter(function (x) { return !x.head; }));
  }

  SD.register({
    id: "changes",
    order: 20,
    transform: function (html, cfg, page) {
      if (!cfg.markChanges || cfg.surface === "cli" || page.facts.bodyOnly) return html;
      var found = review(html, page.facts.memory, page.facts.now);
      page.changes = found.changes;
      page.changesFound = found;
      return found.fresh.length ? mark(html, found) : html;
    },
    css: function (cfg, page) {
      if (!cfg.markChanges || page.facts.bodyOnly) return "";
      if (cfg.surface === "cli") return PAGE_CSS;
      var found = page.changesFound;
      if (!found || !found.fresh.length) return "";
      return found.changes.mostly ? JUMP : previewCss(found.fresh);
    },
    memory: function (cfg, page) { return page.changesFound ? page.changesFound.memory : null; },
    init: init
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
