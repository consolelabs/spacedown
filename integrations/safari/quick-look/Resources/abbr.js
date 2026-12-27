// abbr.js: pointing at an abbreviation shows the meaning that this document gives (explainWords).
//
// A meaning comes from four forms only: "Network attached storage (NAS)", "NAS (network attached
// storage)", <abbr title>, and a line "*[NAS]: network attached storage". For the first two the
// letters must fit the words: every word gives its first letter. No fit, no meaning, no mark.
// Two different meanings in one document: no mark for that abbreviation at all.
//
// Render time only: the mark is <abbr class="sd-ab" data-sd-m="meaning">, and the box is drawn by
// CSS from the attribute, so it adds no text that a copy or a search could find.
(function (global) {
  "use strict";
  if (!global.SD) return;
  var SD = global.SD;

  var MAX_MEANING = 100; // characters
  var MAX_KEYS = 500;    // meanings in one document
  var MAX_MARKS = 4000;  // marks in one document
  var MAX_BRACKETS = 20000; // brackets read in one document

  // Text in these gives no meaning and gets no mark.
  var SKIP = { pre: 1, code: 1, kbd: 1, samp: 1, script: 1, style: 1, svg: 1, math: 1, textarea: 1 };
  // Text in these can give a meaning, but gets no mark.
  var QUIET = { h1: 1, h2: 1, h3: 1, h4: 1, h5: 1, h6: 1, th: 1, abbr: 1, dfn: 1, summary: 1 };
  var BLOCK = { p: 1, div: 1, li: 1, ul: 1, ol: 1, dl: 1, dt: 1, dd: 1, blockquote: 1, h1: 1, h2: 1,
    h3: 1, h4: 1, h5: 1, h6: 1, table: 1, thead: 1, tbody: 1, tfoot: 1, tr: 1, td: 1, th: 1, caption: 1,
    hr: 1, details: 1, summary: 1, section: 1, article: 1, figure: 1, figcaption: 1, header: 1,
    footer: 1, aside: 1, nav: 1, main: 1 };
  var TOKEN = /<[^>]*>|[^<]+|</g;
  var NAME = /<(\/?)([A-Za-z][A-Za-z0-9]*)/y;
  // Boxes and tables of ours: the front matter, a component of an MDX file, a missing picture.
  var OURS = / class="(?:katex|sd-(?:frontmatter|mdx|gone|aside|undrawn))/;

  // ---- Do the letters fit the words? -----------------------------------------------------

  // Small words that may give a letter ("Internet of Things", IoT) or none ("Bill of Materials", BM).
  var SMALL = {};
  ("a an and as at by de der des di die do du for from in into la le of on or per the to und van via von with y & " +
    "va cua cho ve trong").split(" ").forEach(function (w) { SMALL[w] = 1; });

  function bare(s) { // without marks above and below the letters
    return s.normalize("NFD").replace(/[\u0300-\u036F]/g, "").replace(/\u0111/g, "d").replace(/\u0110/g, "D");
  }
  function plain(s) { return bare(s).toLowerCase(); }

  // The letters an abbreviation stands for: VMs is VM, W3C is WWWC, P2P is P-to-P.
  function readings(short) {
    var s = plain(short.replace(/([A-Z0-9])['\u2019]?s$/, "$1")).replace(/[^\p{L}\p{N}]/gu, "");
    var out = [s];
    if (/^[a-z]2[a-z]$/.test(s)) out.push(s.replace("2", "t"));
    if (/^[a-z]+[2-4]([a-z]|$)/.test(s)) out.push(s.replace(/([a-z])([2-4])/, function (w, c, n) { return new Array(+n + 1).join(c); }));
    return out;
  }

  function first(word) { // first letters a word can give: Extensible is X too, and Cross is X
    var c = word.charAt(0);
    return /^(ex|cross|trans)/.test(word) ? c + "x" : c;
  }

  // Do the words give the letters s in order, each word that is not small its first letter? For each
  // word the answer when the meaning starts there: how many letters stand at the start of a word or
  // are a capital inside it (JavaScript), or -1. One pass from the last word to the first, and it
  // ends as soon as nothing fits. words: [{ w: small letters, c: as written }]
  function fits(words, s) {
    var best = [], out = [], n = words.length, i, k;
    for (i = 0; i < s.length; i++) best[i] = -1;
    best[s.length] = 0; // best[i]: the letters from i on are given by the words so far
    while (n--) {
      var w = words[n].w, c = words[n].c, small = SMALL[w] === 1, starts = first(w), next = [], alive = false;
      for (i = 0; i <= s.length; i++) {
        next[i] = small ? best[i] : -1;
        if (i < s.length && starts.indexOf(s.charAt(i)) >= 0) {
          // The first letter, and more from inside this word: HyperText, MultiMedia.
          for (var at = 1, end = i + 1, points = 1; ; end++) {
            if (best[end] >= 0) next[i] = Math.max(next[i], best[end] + points);
            if (end >= s.length) break;
            var capital = c.indexOf(s.charAt(end).toUpperCase(), at) + 1;
            at = capital || w.indexOf(s.charAt(end), at) + 1;
            if (!at) break;
            if (capital) points++;
          }
        }
        if (next[i] >= 0) alive = true;
      }
      out[n] = small ? -1 : next[0];
      if (!alive) break;
      best = next;
    }
    return out;
  }

  var SHORT = /^[\p{L}\p{N}][\p{L}\p{N}\p{M}&.\/-]{0,10}[\p{L}\p{N}]$/u;
  var WORD = /[\p{L}\p{N}][\p{L}\p{N}\p{M}'\u2019]*/gu;

  // Two capitals or more, and no number, date or version. Not a word in small letters.
  function isShort(s) {
    if (s.length < 2 || s.length > 12 || !SHORT.test(s)) return false;
    var capitals = s.match(/\p{Lu}/gu);
    return !!capitals && capitals.length >= 2 && !/\d{3}/.test(s) &&
      capitals.length * 2 >= s.replace(/s$/, "").length;
  }

  function wordsIn(text) { // [{ w, s, e }]
    var out = [], m;
    WORD.lastIndex = 0;
    while ((m = WORD.exec(text))) out.push({ w: plain(m[0]), c: bare(m[0]), s: m.index, e: m.index + m[0].length });
    return out;
  }

  // The words right before the bracket that give the letters. The most letters at the start of a
  // word win, then the shortest: "purpose, people (PP)" never means "people".
  function before(text, short) {
    var all = wordsIn(text), words = [], n = all.length;
    if (!n || /[^\s"'\u201D\u2019*]/.test(text.slice(all[n - 1].e))) return "";
    while (n-- && words.length < short.length + 5) {
      if (words.length && /[.;:!?()\[\]\uE000|]/.test(text.slice(all[n].e, words[0].s))) break;
      words.unshift(all[n]);
    }
    var score = 0, from = -1;
    readings(short).forEach(function (s) {
      var scores = fits(words, s), enough = need(short, s);
      for (var i = words.length; i--;) if (scores[i] >= enough && scores[i] > score) { score = scores[i]; from = words[i].s; }
    });
    var long = score ? text.slice(from, words[words.length - 1].e) : "";
    // Half a word: "Activation-aware Weight Quantization (AWQ)" is not "aware Weight Quantization".
    return long && good(long, short) && !/[-\u2010\u2011\/.@_]/.test(text.charAt(from - 1)) ? long : "";
  }

  // So many letters have to stand at the start of a word. A letter from the middle of a word is easy
  // to find ("Smart mode" has S, A and M), so at most a quarter of them may, and the small letters of
  // the abbreviation itself (OTel for OpenTelemetry).
  function need(short, s) { return Math.ceil(s.length * 0.75) - (base(short).match(/\p{Ll}/gu) || []).length; }

  function inside(text, short) { // the whole bracket, or up to its first comma
    text = text.split(/[,;:]/)[0].trim().replace(/^["\u201C']|["\u201D']$/g, "");
    var words = wordsIn(text);
    if (words.length < 2 || words.length > short.length + 5) return "";
    return readings(short).some(function (s) { return fits(words, s)[0] >= Math.max(1, need(short, s)); }) && good(text, short) ? text : "";
  }

  function good(long, short) {
    return long.length <= MAX_MEANING && long.length > short.length + 2 && plain(long) !== plain(short) &&
      /\p{Ll}/u.test(long) && !/[\uE000()\[\]{}<>|=%"\u201C\u201D]/.test(long);
  }

  // ---- The document ----------------------------------------------------------------------

  function decode(s) {
    return s.indexOf("&") < 0 ? s : s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, function (w, n) {
      return { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " }[n];
    });
  }

  // Parts of html: tags as they are, text as { raw, quiet, block }. Each block has its text in one
  // piece, code and formulas as one sign. n counts blocks.
  function read(html) {
    var parts = [], blocks = [], block = null, skip = "", depth = 0, quiet = 0, link = 0, m;
    function open() { block = { text: "", quiet: 0 }; blocks.push(block); }
    open();
    TOKEN.lastIndex = 0;
    while ((m = TOKEN.exec(html))) {
      var tok = m[0];
      NAME.lastIndex = 0;
      var tag = tok.charCodeAt(0) === 60 ? NAME.exec(tok) : null;
      if (!tag) {
        if (skip || tok.charCodeAt(0) === 60) { parts.push(tok); continue; }
        parts.push({ raw: tok, block: block, at: block.text.length, quiet: quiet > 0 || link > 0 });
        block.text += tok.indexOf("&") < 0 ? tok : decode(tok);
        continue;
      }
      parts.push(tok);
      var name = tag[2].toLowerCase(), end = tag[1] === "/";
      if (skip) {
        if (name === skip) depth += end ? -1 : 1;
        if (!depth) skip = "";
        continue;
      }
      if (!end && (SKIP[name] === 1 || OURS.test(tok))) { skip = name; depth = 1; block.text += "\uE000"; continue; }
      if (name === "a") { // a line mark of the core is a link without an address
        if (end) link = Math.max(0, link - 1); else if (link || tok.indexOf(" href=") >= 0) link++;
        continue;
      }
      if (name === "br") { block.text += "\n"; continue; }
      if (BLOCK[name] === 1) open();
      if (QUIET[name] === 1) {
        quiet = Math.max(0, quiet + (end ? -1 : 1));
        if (name === "abbr" && !end) {
          var title = / title="([^"]*)"/.exec(tok);
          if (title) (block.titles = block.titles || []).push([block.text.length, decode(title[1])]);
        }
      }
    }
    return { parts: parts, blocks: blocks };
  }

  function same(a, b) { // the same meaning in other clothes: plural, hyphen, capitals, quotes
    function key(s) { return plain(s).replace(/[^\p{L}\p{N}]+/gu, "").replace(/s\b/g, "").replace(/s$/, ""); }
    return key(a) === key(b);
  }

  function base(short) { return short.replace(/([A-Z0-9])['\u2019]?s$/, "$1"); }

  // meanings: abbreviation -> meaning, or null when the document gives two.
  function meanings(blocks) {
    var found = new Map(), brackets = 0;
    function add(short, long, block) {
      var key = base(short), old = found.get(key);
      if (old === undefined && found.size >= MAX_KEYS) return;
      long = long.replace(/\s+/g, " ").trim();
      if (old === undefined) found.set(key, { long: long, two: false, blocks: new Set([block]) });
      else {
        old.blocks.add(block);
        if (!same(old.long, long)) old.two = true;
      }
    }
    blocks.forEach(function (block) {
      var text = block.text, at = -1, end = -1, m;
      (block.titles || []).forEach(function (t) {
        var word = /^[\p{L}\p{N}][\p{L}\p{N}\p{M}&.-]{0,10}[\p{L}\p{N}]/u.exec(text.slice(t[0], t[0] + 13));
        if (word && t[1].trim() && t[1].length <= MAX_MEANING) add(word[0], t[1], block);
      });
      if (text.indexOf("*[") >= 0) text.split("\n").forEach(function (line) {
        m = /^\s{0,3}\*\[([^\]]{2,12})\]:[ \t]+(\S.{0,200})$/.exec(line);
        if (m && m[2].trim().length <= MAX_MEANING) add(m[1], m[2], block);
      });
      while ((at = text.indexOf("(", at + 1)) >= 0) {
        if (end < at) end = text.indexOf(")", at); // the same end serves every bracket before it
        if (end < 0) break;
        if (end - at > MAX_MEANING + 40) continue;
        if (++brackets > MAX_BRACKETS) return;
        var body = text.slice(at + 1, end), short = body.split(/[,;]|\s(?:or|and|for)\s/)[0].trim().replace(/^["\u201C']|["\u201D']$/g, "");
        if (isShort(short)) {
          var long = before(text.slice(Math.max(0, at - MAX_MEANING - 20), at), short);
          if (long) { add(short, long, block); continue; }
        }
        m = /(?:^|[\s("\u201C\/])([^\s("\u201C\/]{2,12})["\u201D]?\s?$/.exec(text.slice(Math.max(0, at - 16), at));
        if (m && isShort(m[1])) {
          long = inside(body, m[1]);
          if (long) add(m[1], long, block);
        }
      }
    });
    return found;
  }

  // Words that can be an abbreviation. A capital first or second; the table of meanings decides.
  var USE = /[a-z]?[A-Z\u00C0-\u024F\u1E00-\u1EFF][A-Za-z0-9&\u00C0-\u024F\u1E00-\u1EFF]{1,11}/g;
  var LETTER = /[\p{L}\p{N}\p{M}_]/u;

  // Is the word at s..e of text a word by itself, not a piece of a name, a path or an address?
  function alone(text, s, e) {
    var a = text.charAt(s - 1), b = text.charAt(e), c = text.charAt(e + 1);
    if (a && (LETTER.test(a) || /[.@#$\\~=<+\uE000]/.test(a))) return false;
    if (a === "-" || a === "\u2011") return false;
    if (a === "/" && !/[A-Z)]/.test(text.charAt(s - 2))) return false;
    if (b && (LETTER.test(b) || /[@#$\\~=(\[\uE000]/.test(b))) return false;
    if ((b === "-" || b === "." || b === ":") && c && /[\p{Lu}\p{N}]/u.test(c) || b === "." && c && LETTER.test(c)) return false;
    if (b === "/" && c && !/[A-Z]/.test(c)) return false;
    if (b === " " && /^ ?[\d(]/.test(text.slice(e, e + 2))) return false; // NAS 4, NAS (…)
    return true;
  }

  // A word in capitals between others in capitals is no abbreviation: "DO IT NOW".
  function shouted(text, s, e) {
    return /(?:^|[^\p{L}])\p{Lu}{2,} $/u.test(text.slice(Math.max(0, s - 14), s)) &&
      /^ \p{Lu}{2,}(?!\p{L})/u.test(text.slice(e, e + 14));
  }

  function transform(html, cfg, page) {
    if (!cfg.explainWords || page && page.facts && page.facts.bodyOnly) return html;
    if (html.indexOf("(") < 0 && html.indexOf("<abbr") < 0 && html.indexOf("*[") < 0) return html;
    var doc = read(html), known = meanings(doc.blocks), use = 0;
    known.forEach(function (k) { if (!k.two) use++; });
    if (page) page.abbr = { known: known, marks: 0 };
    if (!use) return html;
    var tab = cfg.surface === "cli", marks = 0, out = "", done = new Set(), last = null, stops = new Set();
    doc.parts.forEach(function (p) {
      if (typeof p === "string") {
        if (/^<h[1-6]/.test(p)) stops.clear();
        out += p;
        return;
      }
      if (p.block !== last) { last = p.block; done.clear(); }
      if (p.quiet || marks >= MAX_MARKS) { out += p.raw; return; }
      // With an entity in the piece the places differ from the text of the block: look at the piece
      // alone, with a sign for each letter of an entity, so that no entity is cut. No
      // entity has a name of one letter: W&B; is a word.
      var raw = p.raw, from = 0, m, own = raw.indexOf("&") < 0 ? null : raw.replace(/&(?:#\w+|[A-Za-z]\w+);/g, function (e) { return new Array(e.length + 1).join("&"); });
      USE.lastIndex = 0;
      while ((m = USE.exec(own || raw))) {
        var word = m[0], s = m.index, key = base(word), k = known.get(key);
        if (!k || k.two || done.has(key) || k.blocks.has(p.block)) continue;
        var text = own || p.block.text, at = own ? s : p.at + s;
        if (!alone(text, at, at + word.length) || shouted(text, at, at + word.length)) continue;
        done.add(key);
        marks++;
        // On the page Tab stops at the first one of each section.
        out += raw.slice(from, s) + '<abbr class="sd-ab" data-sd-m="' + SD.escape(k.long.charAt(0).toUpperCase() + k.long.slice(1)) + '"' +
          (tab && !stops.has(key) ? ' tabindex="0" role="note" aria-label="' + word + ", " + SD.escape(k.long) + '"' : "") + ">" + word + "</abbr>";
        stops.add(key);
        from = s + word.length;
        if (marks >= MAX_MARKS) break;
      }
      out += raw.slice(from);
    });
    if (page) page.abbr.marks = marks;
    return out;
  }

  // ---- Style -----------------------------------------------------------------------------

  function css(cfg, page) {
    if (!page || !page.abbr || !page.abbr.marks) return "";
    var WIDE = "table:has(>.sd-full) td:has(.sd-ab)";
    var box = ".sd-ab::after", on = ":is(.sd-ab:hover,.sd-ab:focus-visible)::after";
    return [
      ":root{--sd-ab-line:#8a8a90;--sd-ab-paper:#fff;--sd-ab-ink:#1a1a1a;--sd-ab-edge:rgba(0,0,0,.14)}",
      '@media (prefers-color-scheme:dark){:root:not([data-sd-appearance="light"]){--sd-ab-line:#85858c;--sd-ab-paper:#2c2c2e;--sd-ab-ink:#ececec;--sd-ab-edge:rgba(255,255,255,.18)}}',
      ':root[data-sd-appearance="dark"]{--sd-ab-line:#85858c;--sd-ab-paper:#2c2c2e;--sd-ab-ink:#ececec;--sd-ab-edge:rgba(255,255,255,.18)}',
      ".sd-ab{text-decoration:underline dotted var(--sd-ab-line);text-decoration-thickness:1.5px;text-underline-offset:.24em;" +
        "white-space:nowrap;cursor:help}",
      ".sd-ab:focus-visible{outline:2px solid var(--sd-ab-line);outline-offset:2px;border-radius:2px}",
      // The box stands above the line and in the middle of the text: "left" and "right" keep it inside
      // the window at every edge, and nothing cuts it off in a table. Never CSS anchors (position-area,
      // position-try): with them the page of the preview hangs for good on macOS 27.3.1.
      box + "{position:absolute;z-index:900;left:0;right:0;width:fit-content;margin:-.45em auto 0;transform:translateY(-100%);box-sizing:border-box;max-width:min(26em,90%);" +
        "padding:.5em .8em;border:1px solid var(--sd-ab-edge);border-radius:8px;background:var(--sd-ab-paper);color:var(--sd-ab-ink);" +
        "box-shadow:0 6px 20px rgba(0,0,0,.14);font:400 .86em/1.4 -apple-system,system-ui,sans-serif;letter-spacing:0;text-align:left;text-transform:none;" +
        "white-space:normal;overflow-wrap:anywhere;pointer-events:none}",
      // The box exists only while it shows, so a long document has no unseen boxes to lay out.
      on + "{content:attr(data-sd-m);animation:sd-ab .12s .25s both}@keyframes sd-ab{from{opacity:0}}",
      // A table as wide as the window: at the word's cell, from the side that has room.
      WIDE + "{position:relative}" + WIDE + " " + box + "{width:max-content;max-width:16em}" +
        WIDE + ":nth-child(-n+2) " + box + "{right:auto}" + WIDE + ":nth-last-child(-n+2) " + box + "{left:auto;right:0}",
      // Near the upper edge of the window the box goes below the line. The place of the word moves
      // it, as an animation, so nothing is laid out again. Before macOS 26 it stays above.
      "@supports (animation-timeline:view()){.sd-ab:is(:hover,:focus-visible){view-timeline:--sd-ab block;view-timeline-inset:52px 0}" +
        on + "{animation:sd-ab .12s .25s both,sd-ab-low linear both;animation-timeline:auto,--sd-ab;animation-range:normal,exit 0% exit 1%}" +
        "@keyframes sd-ab-low{from{transform:translateY(-100%)}to{transform:translateY(2.4em)}}}",
      "@media print{.sd-ab{text-decoration:none}" + on + "{content:none}}"
    ].join("\n");
  }

  SD.register({ id: "abbr", order: 50, transform: transform, css: css });
})(typeof globalThis !== "undefined" ? globalThis : this);
