// ql-render.js: turn markdown source into self-contained HTML, in-process, using
// marked (MD -> HTML) + KaTeX (math -> HTML). No DOM, no network: katex.renderToString
// is DOM-free, so this runs the same in a JSContext (the Quick Look appex) and in node
// (the test harness). Loaded AFTER vendor/marked.min.js + vendor/katex.min.js, which set
// `marked` and `katex` on the shared global.
//
// Math handling: extract $$...$$ (display) and $...$ (inline) BEFORE marked so it does
// not mangle the TeX, render each with katex.renderToString, swap back after parse via a
// plain alphanumeric placeholder marked leaves untouched. Code spans, fences and an
// escaped \$ are shielded first (shieldCode), so a $ there stays literal.
(function (global) {
  "use strict";

  // Frontmatter: JS port of assets/frontmatter-to-table.py (the pandoc/browser path).
  // Same tolerant contract: split each line on the FIRST ": ", never a real YAML parser;
  // anything odd (deep nesting, mixed shapes, stray text) falls back to a ```yaml fence.
  // The .sd-frontmatter CSS ships in md-style.html already. Omitted vs the python:
  // the (1)(2)(3) enum soft-break and the long-value clamp (its Show-more toggle lives
  // in the browser foot JS the appex does not load).
  var FM_SCALAR_RE = /^(true|false|null|-?\d+(\.\d+)?)$/i;

  function fmEsc(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function fmValue(v) {
    v = v.trim();
    if (v === "") return "&nbsp;";
    if (v.charAt(0) === "[" && v.charAt(v.length - 1) === "]") {
      var inner = v.slice(1, -1).trim();
      v = inner
        ? inner.split(",").map(function (x) {
            return x.trim().replace(/^["']|["']$/g, "");
          }).join(", ")
        : "";
      if (v === "") return "&nbsp;";
    }
    if (FM_SCALAR_RE.test(v)) return '<span class="sd-fm-scalar">' + fmEsc(v) + "</span>";
    return fmEsc(v).replace(/`([^`]+)`/g, function (whole, code) {
      return "<code>" + code + "</code>";
    });
  }

  function fmSplitKV(line) {
    var m = /^([^:]+):(.*)$/.exec(line);
    if (!m) return null;
    var after = m[2];
    return [m[1].trim(), after.charAt(0) === " " ? after.slice(1) : after];
  }

  // rows for one level of indented children or a block list under `parent`;
  // returns { rows, next, ok } with ok=false signalling the fence fallback.
  function fmChildren(block, start, parent) {
    var listItems = [], childRows = [], sawIndent = false, i = start;
    while (i < block.length) {
      var line = block[i];
      if (line.trim() === "") { i++; continue; }
      if (!/^\s/.test(line)) break;
      sawIndent = true;
      var stripped = line.trim();
      if (stripped.indexOf("- ") === 0) {
        listItems.push(stripped.slice(2).trim().replace(/^["']|["']$/g, ""));
        i++;
        continue;
      }
      var kv = fmSplitKV(stripped);
      if (!kv || kv[1].trim() === "") return { rows: [], next: start, ok: false };
      childRows.push([parent + "." + kv[0], fmValue(kv[1])]);
      i++;
    }
    if (!sawIndent) return { rows: [], next: start, ok: true };
    if (listItems.length && childRows.length) return { rows: [], next: start, ok: false };
    if (listItems.length) {
      var joined = listItems.map(fmEsc).join(", ") || "&nbsp;";
      return { rows: [[parent, joined]], next: i, ok: true };
    }
    return { rows: childRows, next: i, ok: true };
  }

  function fmTable(block) {
    var rows = [], i = 0;
    while (i < block.length) {
      var line = block[i];
      if (line.trim() === "") { i++; continue; }
      if (/^\s/.test(line)) return null;
      var kv = fmSplitKV(line);
      if (!kv) return null;
      if (kv[1].trim() === "") {
        var c = fmChildren(block, i + 1, kv[0]);
        if (!c.ok) return null;
        if (c.rows.length) { rows = rows.concat(c.rows); i = c.next; continue; }
        rows.push([kv[0], "&nbsp;"]);
        i++;
        continue;
      }
      rows.push([kv[0], fmValue(kv[1])]);
      i++;
    }
    if (!rows.length) return null;
    var out = ['<table class="sd-frontmatter">',
      '<colgroup><col class="sd-fm-col-key"><col class="sd-fm-col-val"></colgroup>',
      "<tbody>"];
    rows.forEach(function (r) {
      out.push('<tr><td class="sd-fm-key">' + fmEsc(r[0]) + '</td><td class="sd-fm-val">' + r[1] + "</td></tr>");
    });
    out.push("</tbody></table>");
    return out.join("\n");
  }

  // { html, rest }: table (or fence fallback) for a leading --- block, remaining markdown.
  function splitFrontmatter(src) {
    var lines = src.split("\n");
    if (!lines.length || lines[0].replace(/\r$/, "") !== "---") return { html: "", rest: src };
    var close = -1;
    for (var i = 1; i < lines.length; i++) {
      var s = lines[i].replace(/\r$/, "");
      if (s === "---" || s === "...") { close = i; break; }
    }
    if (close < 0) return { html: "", rest: src };
    var block = lines.slice(1, close).map(function (l) { return l.replace(/\r$/, ""); });
    var rest = lines.slice(close + 1).join("\n");
    var table = null;
    try { table = fmTable(block); } catch (e) { table = null; }
    if (table !== null) return { html: table, rest: rest };
    // A fence line inside the block can close the yaml fence early, so the rest is
    // document HTML like any other.
    return { html: sanitize(global.marked.parse(["```yaml"].concat(block, "```").join("\n"))), rest: rest };
  }

  // Code is literal. Before the callout and math passes, swap every fenced line (also
  // inside a blockquote or a list), every indented code line, every inline code span and
  // every escaped \$ for a placeholder, and put the text back before marked parses, so
  // `$HOME` or a fenced "> [!note]" stays as written. A code span may cross line breaks
  // inside one paragraph, never a blank line or the start of another block. Where the
  // block structure is unclear the text is left unshielded: a missed shield shows a
  // formula, a wrong one would hide real math.
  // The quote marks of a line. Each space can be read in one way only: with two, a line of many
  // marks takes twice as long for each of them.
  var MARKS_RE = /^((?:(?:[ \t]*>)+[ \t]?)?)/;
  var FENCE_RE = /^((?:(?:[ \t]*>)+[ \t]?)?)[ \t]*(`{3,}|~{3,})(.*)$/;
  // A blockquote marker has at most three spaces before it; more is indented code.
  var QUOTE_RE = /^((?: {0,3}>[ \t]?)*)/;
  var LIST_RE = /^([ \t]*)([-*+]|\d{1,9}[.)])([ \t]+|$)/;
  var HEADING_RE = /^ {0,3}#{1,6}([ \t]|$)/;
  var HR_RE = /^ {0,3}([-*_])([ \t]*\1){2,}[ \t]*$/;

  // Columns of leading space; a tab moves to the next multiple of four.
  function indentWidth(s) {
    var w = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (c === " ") w++;
      else if (c === "\t") w += 4 - (w % 4);
      else break;
    }
    return w;
  }

  function shieldCode(src) {
    var saved = [];
    function stash(text) {
      saved.push(text);
      return "SDCODEPLACEHOLDER" + (saved.length - 1) + "ENDSD";
    }
    // One line in pieces: code spans that close on the line, escaped dollars, plain text,
    // and backtick runs left open ("tick").
    function linePieces(line) {
      if (line.indexOf("`") < 0 && line.indexOf("\\") < 0) return line ? [{ type: "text", s: line }] : [];
      var pieces = [], plain = "", i = 0;
      function push(type, s) {
        if (plain) pieces.push({ type: "text", s: plain });
        plain = "";
        pieces.push({ type: type, s: s });
      }
      while (i < line.length) {
        var c = line.charAt(i);
        if (c === "\\" && (line.charAt(i + 1) === "$" || line.charAt(i + 1) === "`")) {
          if (line.charAt(i + 1) === "$") push("code", "\\$");
          else plain += "\\`";
          i += 2;
          continue;
        }
        if (c !== "`") { plain += c; i++; continue; }
        var open = i;
        while (line.charAt(i) === "`") i++;
        var n = i - open, k = i, close = -1;
        while (k < line.length) {
          if (line.charAt(k) !== "`") { k++; continue; }
          var run = k;
          while (line.charAt(k) === "`") k++;
          if (k - run === n) { close = run; break; }
        }
        if (close < 0) { push("tick", line.slice(open, i)); continue; }
        push("code", line.slice(open, close + n));
        i = close + n;
      }
      if (plain) pieces.push({ type: "text", s: plain });
      return pieces;
    }

    // text: one line, or the lines of one paragraph joined by "\n". A span closes on its own
    // line first; a run left open there pairs with the next open run of the same length on a
    // later line, and everything between is code. One placeholder per line keeps the line
    // breaks, so the math pass ($...$ within one line) cannot pair a $ before the span with
    // one after it.
    function spans(text) {
      if (text.indexOf("`") < 0 && text.indexOf("\\") < 0) return text;
      var pieces = [];
      text.split("\n").forEach(function (line, n) {
        if (n) pieces.push({ type: "nl", s: "\n" });
        Array.prototype.push.apply(pieces, linePieces(line));
      });
      var out = "";
      for (var p = 0; p < pieces.length; p++) {
        var piece = pieces[p];
        if (piece.type === "tick") {
          var q = p + 1;
          while (q < pieces.length && !(pieces[q].type === "tick" && pieces[q].s.length === piece.s.length)) q++;
          if (q < pieces.length) {
            var raw = pieces.slice(p, q + 1).map(function (x) { return x.s; }).join("");
            out += raw.split("\n").map(stash).join("\n");
            p = q;
            continue;
          }
        }
        out += piece.type === "code" ? stash(piece.s) : piece.s;
      }
      return out;
    }
    var out = [], para = [];
    function flush() {
      if (para.length) out.push(spans(para.join("\n")));
      para = [];
    }
    var fence = null;
    // prev: what the last line was, for the indented code rule (start, blank, code, heading, text).
    // items: content columns of the open list items, innermost last, for one quote depth.
    var prev = "start", depth = 0, items = [];
    src.split("\n").forEach(function (line) {
      var m = FENCE_RE.exec(line);
      if (fence !== null) {
        var fprefix = m ? m[1] : MARKS_RE.exec(line)[1];
        if (m && m[2].charAt(0) === fence.charAt(0) && m[2].length >= fence.length && !m[3].trim()) fence = null;
        out.push(fprefix + stash(line.slice(fprefix.length)));
        prev = "code";
        return;
      }
      var prefix = QUOTE_RE.exec(line)[1];
      var rest = line.slice(prefix.length);
      var d = (prefix.match(/>/g) || []).length;
      if (d !== depth) {
        // A deeper quote starts a new block; a shallower line can be a lazy continuation.
        if (d > depth) flush();
        depth = d;
        items = [];
        if (prev !== "start") prev = "text";
      }
      if (!rest.trim()) {
        flush();
        out.push(line);
        if (prev !== "start") prev = "blank";
        return;
      }
      var w = indentWidth(rest);
      if (prev === "blank" || prev === "start" || prev === "heading") {
        while (items.length && items[items.length - 1] > w) items.pop();
      }
      var base = items.length ? items[items.length - 1] : 0;
      var codeOk = prev === "blank" || prev === "start" || prev === "heading" || prev === "indented";
      if (codeOk && w >= base + 4) {
        flush();
        out.push(prefix + stash(rest));
        prev = "indented";
        return;
      }
      if (m && !(m[2].charAt(0) === "`" && m[3].indexOf("`") >= 0)) {
        flush();
        fence = m[2];
        out.push(m[1] + stash(line.slice(m[1].length)));
        prev = "code";
        return;
      }
      var hr = HR_RE.test(rest);
      var li = hr ? null : LIST_RE.exec(rest);
      var heading = HEADING_RE.test(rest);
      if (li || heading || hr || /^[ \t]*\|/.test(rest)) {
        flush();
        if (li) {
          var marker = indentWidth(li[1]);
          var gap = li[3] ? indentWidth(li[3]) : 1;
          while (items.length && items[items.length - 1] > marker) items.pop();
          items.push(marker + li[2].length + (gap > 4 ? 1 : gap));
          para.push(line);
          prev = "text";
          return;
        }
        out.push(spans(line));
        prev = heading ? "heading" : "text";
        return;
      }
      para.push(line);
      prev = "text";
    });
    flush();
    return { src: out.join("\n"), saved: saved };
  }

  function unshieldCode(src, saved) {
    return src.replace(/SDCODEPLACEHOLDER(\d+)ENDSD/g, function (whole, i) {
      var t = saved[+i];
      return t == null ? whole : t;
    });
  }

  function renderMath(src) {
    var blocks = [], breaks = {};
    function stash(html) {
      blocks.push(html);
      return "SDMATHPLACEHOLDER" + (blocks.length - 1) + "ENDSD";
    }
    // display first so the inline pass cannot eat half of a $$ pair
    src = src.replace(/\$\$([\s\S]+?)\$\$/g, function (whole, tex) {
      try {
        var sign = stash(global.katex.renderToString(tex.trim(), { displayMode: true, throwOnError: false }));
        breaks[sign] = breaksIn(tex);
        return sign;
      } catch (e) { return whole; }
    });
    // Inline $...$ with pandoc's currency-safe rule: non-space right after the opening $,
    // non-space right before the closing $, and the closing $ not followed by a digit, so
    // "$5K ... $930K" stays prose. A "|" in the candidate is excluded too: real inline TeX
    // with a pipe is rare, while unmatched dollars inside one table row are common.
    src = src.replace(/\$(?=\S)([^$\n|]*[^$\n|\s])\$(?!\d)/g, function (whole, tex) {
      try {
        return stash(global.katex.renderToString(tex.trim(), { displayMode: false, throwOnError: false }));
      } catch (e) { return whole; }
    });
    return { src: src, blocks: blocks, breaksIn: function (raw) {
      return raw.indexOf("SDMATH") < 0 ? 0 : (raw.match(/SDMATHPLACEHOLDER\d+ENDSD/g) || []).reduce(function (n, sign) { return n + (breaks[sign] || 0); }, 0);
    } };
  }

  // Obsidian/GitHub callouts: "> [!type] optional title" + following "> ..." lines.
  // Marked knows nothing about them, so stash the marker before parse and rewrite the
  // enclosing <blockquote> after parse. Unknown types get the note styling.
  var FM_CALLOUT_TYPES = { note: 1, tip: 1, important: 1, warning: 1, caution: 1 };

  function renderCallouts(src) {
    var outs = [];
    src = src.replace(/^([ \t]*>[ \t]*)\[!([A-Za-z]+)\][ \t]*(.*)$/gm, function (whole, prefix, type, title) {
      outs.push({ type: type.toLowerCase(), title: title.trim() });
      return prefix + "SDCALLOUT" + (outs.length - 1) + "ENDSD";
    });
    return { src: src, outs: outs };
  }

  function calloutHTML(html, outs) {
    return html.replace(/<blockquote>(\s*)<p>SDCALLOUT(\d+)ENDSD\s*(?:<br>\s*)?/g, function (whole, ws, i) {
      var c = outs[+i];
      if (!c) return whole;
      var type = FM_CALLOUT_TYPES[c.type] ? c.type : "note";
      var label = c.type.charAt(0).toUpperCase() + c.type.slice(1).toLowerCase();
      var words = fmEsc(label) + (c.title ? '<span class="sd-callout-title"> · ' + fmEsc(c.title) + "</span>" : "");
      var head = '<p class="sd-callout-head">' + (c.line ? ON + c.line + END + words + OFF : words) + "</p>";
      return '<blockquote class="sd-callout sd-callout-' + type + '">' + ws + head + "<p>";
    }).replace(/<p>\s*<\/p>/g, "");
  }

  // Appex-only CSS: hide the double marker on task-list items (marked emits
  // <li><input...>). Callout accents live in the shared vscode-preview-head.html,
  // which build-safari.sh copies in as md-style.html.
  var QL_EXTRA_CSS = '<style>li.task-list-item{list-style:none}' +
    '.wikilink{text-decoration:underline dotted;text-underline-offset:.18em}</style>';

  // Obsidian wikilinks, [[target]] and [[target|title]], as a marked inline extension so
  // code spans and fences keep their brackets. The panel has nowhere to navigate, so a
  // wikilink renders as marked-up text rather than a dead link.
  var hasOwn = Object.prototype.hasOwnProperty;
  function escapeText(s) {
    return s.replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  // In the browser page `marked` can be an element: a heading "Marked" has that id.
  if (global.marked && typeof global.marked.use === "function" && !global.__sdWikilinks) {
    global.__sdWikilinks = true;
    global.marked.use({
      extensions: [{
        name: "wikilink",
        level: "inline",
        start: function (src) { var i = src.indexOf("[["); return i < 0 ? undefined : i; },
        tokenizer: function (src) {
          // Sticky, not ^: before macOS 27.3 the engine tries ^ at each place of the text (quickRules).
          var m = /\[\[([^\[\]|\n]+)(?:\|([^\[\]\n]+))?\]\]/y.exec(src);
          if (m) return { type: "wikilink", raw: m[0], text: (m[2] || m[1]).trim() };
        },
        renderer: function (token) { return '<span class="wikilink">' + escapeText(token.text) + "</span>"; }
      }]
    });
  }

  // The rules of marked, with the same answers in less time. The preview runs without the
  // compiler of its script engine, and there two things made a document of 0.5 MB slow:
  //   - every rule starts with ^, and the engine before macOS 27.3 still tries it at each place
  //     of the text that is left (25 seconds). A sticky copy tries the first place only;
  //   - a few rules read a text letter by letter to find out that they have no match. A quick
  //     look for the characters they need answers that first.
  // Set from outside, so marked.min.js stays as published. A rule of a shape this does not know
  // keeps its own exec. test-speed.js compares both ways on the documents of the repo.
  function quickRules(rules) {
    var exec = RegExp.prototype.exec;
    // Before a rule runs: null when it cannot match, a match when it is known, else undefined.
    function first(rule, look) {
      if (!(rule instanceof RegExp)) return;
      var own = rule.exec;
      rule.exec = function (s) {
        var known = look(s);
        if (known === null) this.lastIndex = 0;
        return known === undefined ? own.call(this, s) : known;
      };
    }
    function anchored(rule) {
      var sticky = new RegExp(rule.source, rule.flags + "y");
      rule.exec = function (s) { sticky.lastIndex = 0; return exec.call(sticky, s); };
    }
    ["block", "inline"].forEach(function (level) {
      Object.keys(rules[level]).forEach(function (kind) {
        var set = rules[level][kind];
        Object.keys(set).forEach(function (name) {
          var rule = set[name];
          if (rule instanceof RegExp && !hasOwn.call(rule, "exec") && /^[iu]*$/.test(rule.flags) && startsAtStart(rule.source)) anchored(rule);
        });
      });
    });
    first(rules.block.gfm.lheading, function (s) { return underlined(s) ? undefined : null; });
    first(rules.inline.breaks.text, plainText);
    first(rules.inline.normal.blockSkip, function (s) {
      return s.indexOf("[") < 0 && s.indexOf("`") < 0 && s.indexOf("<") < 0 ? null : undefined;
    });
    first(rules.inline.normal.anyPunctuation, function (s) { return s.indexOf("\\") < 0 ? null : undefined; });
  }

  // Does every alternative of a pattern start with ^?
  function startsAtStart(source) {
    for (var i = 0, depth = 0, set = false, begins = true; i < source.length; i++) {
      var c = source.charAt(i);
      if (begins && c !== "^") return false;
      begins = false;
      if (c === "\\") i++;
      else if (set) set = c !== "]";
      else if (c === "[") set = true;
      else if (c === "(") depth++;
      else if (c === ")") depth--;
      else if (c === "|" && !depth) begins = true;
    }
    return !begins;
  }

  // Can the first paragraph of s have a line of === or --- below it? No line of that kind before
  // the first empty line: no.
  var LINE_START = /[^\S\n]*(\S?)/y;
  function underlined(s) {
    for (var at = s.indexOf("\n"); at >= 0; at = s.indexOf("\n", at + 1)) {
      LINE_START.lastIndex = at + 1;
      var c = LINE_START.exec(s)[1];
      if (c === "" || c === "=" || c === "-") return c !== "";
    }
    return false;
  }

  // The plain text at the start of s, up to the first character that can start something or to
  // the spaces before a line break. An address (www, ://, @) needs the rule itself.
  var STOPS = /[\\<!\[`*~_\n@]|:\/\/|www\./g, MAIL = /[a-zA-Z0-9.!#$%&'*+\/=?_`{|}~-]+@/y;
  function plainText(s) {
    // The first character is text whatever it is. The rule itself would try each space after it:
    // "<A", 0.1 MB of spaces and "!" took 19 seconds.
    STOPS.lastIndex = /[\\<!\[*_]/.test(s.charAt(0)) ? 1 : 0;
    var m = STOPS.exec(s);
    if (!m) return s ? [s] : undefined;
    if (!m.index || !/[\\<!\[`*~_\n]/.test(m[0])) return undefined;
    if (m[0] === "\n") {
      for (var end = m.index; end > 1 && s.charAt(end - 1) === " "; end--);
      return [s.slice(0, end)];
    }
    MAIL.lastIndex = m.index;
    return s.indexOf("@") >= 0 && MAIL.test(s) ? undefined : [s.slice(0, m.index)];
  }

  if (global.marked && global.marked.Lexer && !global.__sdQuickRules) {
    global.__sdQuickRules = true;
    try { quickRules(global.marked.Lexer.rules); } catch (e) { /* another marked: its own rules */ }
  }

  // Syntax highlighting. The pandoc path highlights via `--syntax-highlighting tango`,
  // so an unhighlighted panel read as a downgrade from the browser preview. Done as a
  // string pass over marked's output rather than a marked plugin, which keeps this
  // independent of marked's changing highlight API and stays DOM-free for JavaScriptCore.
  var UNESC = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };

  function unescapeHTML(s) {
    return s.replace(/&(amp|lt|gt|quot|#39);/g, function (m) { return UNESC[m]; });
  }

  function highlightBlocks(html) {
    if (!global.hljs) return html;
    return html.replace(
      /<pre><code class="language-([\w+#.-]+)">([\s\S]*?)<\/code><\/pre>/g,
      function (whole, lang, body) {
        if (!global.hljs.getLanguage(lang)) return whole;
        try {
          var sign = /^(?:\x04\d+\x02)?/.exec(body)[0]; // where the code starts (signLines), no code
          var out = global.hljs.highlight(unescapeHTML(body.slice(sign.length)), { language: lang }).value;
          return '<pre><code class="hljs language-' + lang + '">' + sign + out + "</code></pre>";
        } catch (e) {
          return whole;
        }
      }
    );
  }

  // Auto table layout sizes a column by its longest WORD when a prose column is
  // competing for the width, so a short "Date" column collapses and "1960s to 1970s"
  // wraps over three lines. Mark short columns so the CSS can keep them on one line.
  // Done here, at render time, because no feature may rely on page scripts in the panel.
  var TIGHT_MAX = 16;   // longest cell, in characters, that still counts as short
  var TIGHT_BUDGET = 40; // total tight characters per table, so a wide table still wraps
  var NARROW_MAX = 34;  // a label column: too long to hold on one line, too short to earn a prose share
  // Width budget for a table that no longer fits the reading column. Wider than the
  // column itself, which is what puts the table on a horizontal scroll.
  var WIDE_TOTAL = 100; // characters shared out across the non-tight columns
  var COL_MIN = 22;     // below this a prose cell reads as a word ladder
  var COL_MAX = 52;     // above this the line is too long to track back

  function cellText(html) {
    return unescapeHTML(html.replace(/<[^>]*>/g, "")).trim();
  }

  function tightColumns(html) {
    return html.replace(/<table>[\s\S]*?<\/table>/g, function (table) {
      var widths = [];
      var rows = table.match(/<tr>[\s\S]*?<\/tr>/g) || [];
      var cols = 0;
      rows.forEach(function (row) {
        var i = 0;
        row.replace(/<(t[hd])\b[^>]*>([\s\S]*?)<\/\1>/g, function (whole, tag, body) {
          widths[i] = Math.max(widths[i] || 0, cellText(body).length);
          i++;
          return whole;
        });
        cols = Math.max(cols, i);
      });
      // A prose column is what squeezes the others. With none, no column needs help.
      var hasProse = widths.some(function (w) { return w > NARROW_MAX; });
      var spent = 0;
      var classes = widths.map(function (w) {
        if (!hasProse) return "";
        if (w <= TIGHT_MAX && spent + w <= TIGHT_BUDGET) { spent += w; return "sd-tight"; }
        if (w <= NARROW_MAX) return "sd-narrow";
        return "";
      });
      // Two prose columns split the width by how much text each holds, so the shorter
      // one ends up a few words wide. Four columns run out of room whatever they hold.
      // Either way the table stops fitting the reading column, so give each column a
      // floor sized to its own content and let the table scroll sideways.
      var wide = cols >= 4 || widths.filter(function (w) { return w > NARROW_MAX; }).length >= 2;
      var floors = [];
      if (wide) {
        table = table.replace("<table>", '<table class="sd-wide">');
        // A cell of length L wrapped at width W is L/W lines tall, so widths in
        // proportion to content are what make the columns of a row end level.
        var share = widths.reduce(function (sum, w, i) {
          return sum + (classes[i] === "sd-tight" ? 0 : w);
        }, 0);
        floors = widths.map(function (w, i) {
          if (classes[i] === "sd-tight" || !share) return 0;
          var ch = Math.round((w / share) * WIDE_TOTAL);
          return Math.min(COL_MAX, Math.max(COL_MIN, ch));
        });
      }
      if (!classes.some(Boolean) && !wide) return table;
      return table.replace(/<tr>[\s\S]*?<\/tr>/g, function (row) {
        var i = 0;
        return row.replace(/<(t[hd])(\b[^>]*)>/g, function (whole, tag, attrs) {
          var cls = classes[i];
          var floor = floors[i];
          i++;
          if (cls) attrs += ' class="' + cls + '"';
          if (floor) attrs += ' style="min-width:' + floor + 'ch"';
          return cls || floor ? "<" + tag + attrs + ">" : whole;
        });
      });
    });
  }

  // ---- Render-time sanitizer ----
  // marked passes raw HTML through, and the Quick Look panel runs page scripts whatever
  // the page CSP says (checked live on macOS 27.2). So document HTML is cleaned here, in
  // the core, before any page sees it: the panel, the CLI page and the MCP render alike.
  // DOM-free (JavaScriptCore and osascript have no DOM), so it is a small tokenizer plus
  // an allowlist, and it re-serializes rather than patches: every kept tag is rebuilt
  // from its name and allowed attributes, each value quoted and escaped, and text keeps
  // no raw < or >. Comments, <!...>, <?...>, unknown tags and every raw-text element
  // (script, style, iframe, noscript, textarea, title, xmp, noembed, noframes) never
  // reach the output, so the browser's parse of the output is the parse checked here.
  // Trusted markup (KaTeX, highlight.js, frontmatter, callouts, plug-ins) is added after
  // this pass and does not go through it.
  // The tables are looked up by names from the document, so they have no prototype: on a
  // plain object "constructor" is always found.
  function sanTable(o) {
    var t = Object.create(null);
    for (var k in o) t[k] = o[k] && typeof o[k] === "object" ? sanTable(o[k]) : o[k];
    return t;
  }
  var SAN_GLOBAL = sanTable({ "class": 1, id: 1, title: 1, lang: 1, dir: 1, role: 1 });
  var SAN_TAGS = sanTable({
    a: { href: 1, name: 1, rel: 1 }, abbr: {}, article: {}, aside: {}, b: {}, bdi: {}, bdo: {},
    blockquote: {}, br: {}, caption: {}, center: {}, cite: {}, code: {}, col: { span: 1, width: 1 },
    colgroup: { span: 1, width: 1 }, dd: {}, del: {}, details: { open: 1 }, dfn: {},
    div: { align: 1 }, dl: {}, dt: {}, em: {}, figcaption: {}, figure: {}, footer: {},
    h1: { align: 1 }, h2: { align: 1 }, h3: { align: 1 }, h4: { align: 1 }, h5: { align: 1 },
    h6: { align: 1 }, header: {}, hr: {}, i: {},
    img: { src: 1, alt: 1, width: 1, height: 1, align: 1 },
    input: { type: 1, checked: 1, disabled: 1 }, ins: {}, kbd: {}, li: { value: 1 }, main: {},
    mark: {}, nav: {}, ol: { start: 1, reversed: 1, type: 1 }, p: { align: 1 }, pre: {}, q: {},
    rp: {}, rt: {}, ruby: {}, s: {}, samp: {}, section: {}, small: {}, span: {}, strike: {},
    strong: {}, sub: {}, summary: {}, sup: {}, table: { align: 1 }, tbody: {},
    td: { colspan: 1, rowspan: 1, align: 1 }, tfoot: {},
    th: { colspan: 1, rowspan: 1, align: 1, scope: 1 }, thead: {}, tr: {}, tt: {}, u: {},
    ul: {}, "var": {}, wbr: {}
  });
  var SAN_VOID = sanTable({ br: 1, col: 1, hr: 1, img: 1, input: 1, wbr: 1 });
  // Dropped with everything up to their end tag: the browser does not parse markup inside.
  var SAN_RAWTEXT = sanTable({ script: 1, style: 1, iframe: 1, noscript: 1, textarea: 1, title: 1,
    xmp: 1, noembed: 1, noframes: 1 });
  var SAN_ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
    colon: ":", Tab: "\t", NewLine: "\n", sol: "/", lpar: "(", rpar: ")", period: ".",
    comma: ",", num: "#", semi: ";", excl: "!" };

  // Our controls and marks are found by id and class (sd-*, the outline TOC, formulas), so a
  // document may write none of these names. Only the CLI page has an outline with the id TOC. Three classes pass, each on one element: the CLI
  // writes them into the Markdown itself.
  var SAN_OURS = /^sd-/, SAN_FROM_CLI = sanTable({ "sd-scroll": "div", "sd-eq": "div", "sd-data": "table" });

  function sanClasses(v, tag) {
    return v.split(/\s+/).filter(function (c) {
      return c && !/^katex/.test(c) && (!SAN_OURS.test(c) || SAN_FROM_CLI[c] === tag);
    }).join(" ");
  }

  // Of an attribute value. Without its semicolon a named entity counts only when it is one of
  // the old ones and no letter, digit or "=" follows: "&num=10" in an address is a parameter.
  function sanDecode(s) {
    return s.replace(/&(?:(#[xX][0-9a-fA-F]+|#\d+);?|([A-Za-z]+);|(amp|lt|gt|quot|nbsp)(?![A-Za-z0-9=]))/g, function (whole, number, name, old) {
      var ent = number || name || old;
      if (ent.charAt(0) === "#") {
        var n = /^#[xX]/.test(ent) ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
        return n > 0 && n < 0x110000 && !(n >= 0xd800 && n < 0xe000) ? String.fromCodePoint(n) : "�";
      }
      return Object.prototype.hasOwnProperty.call(SAN_ENTITIES, ent) ? SAN_ENTITIES[ent] : whole;
    });
  }

  // keepNamed: leave a named entity sanDecode did not know (&eacute;) for the browser to
  // decode, so text attributes read right. The attributes of SAN_JUDGED escape every & instead,
  // so the browser reads exactly the value that was checked: &Tab; in a class stays five letters
  // and does not become the space before a second name.
  var SAN_JUDGED = sanTable({ href: 1, src: 1, "class": 1, id: 1 });
  function sanAttrEsc(s, keepNamed) {
    return s.replace(keepNamed ? /&(?![A-Za-z][A-Za-z0-9]*;)/g : /&/g, "&amp;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  // A URL is kept when it has no scheme (relative, #fragment) or an allowed one. The value
  // is checked as the browser reads it: entities decoded (above), then ASCII whitespace and
  // control characters dropped, which the URL parser ignores inside a scheme.
  function sanUrl(v, img) {
    var bare = v.replace(/[\x00-\x20\x7f]/g, "").toLowerCase();
    var m = /^([a-z][a-z0-9+.\-]*):/.exec(bare);
    if (!m) return /^[^:]*:/.test(bare) && !/^[^:]*[\/?#]/.test(bare) ? false : true;
    if (m[1] === "http" || m[1] === "https") return true;
    if (!img) return m[1] === "mailto" || m[1] === "tel";
    return /^data:image\/(png|jpe?g|gif|webp|avif|bmp|svg\+xml)[;,]/.test(bare);
  }

  // Parse the attributes of one start tag from s[i] on, as the HTML tokenizer does.
  // Returns { attrs: [[name, rawValue]], end } with end just past the ">", or null at EOF.
  function sanAttrs(s, i) {
    var attrs = [], n = s.length;
    while (i < n) {
      var c = s.charAt(i);
      if (c === ">") return { attrs: attrs, end: i + 1 };
      if (/[\s\/]/.test(c)) { i++; continue; }
      var k = i + 1;
      while (k < n && !/[\s\/>=]/.test(s.charAt(k))) k++;
      var name = s.slice(i, k).toLowerCase(), value = null;
      i = k;
      while (i < n && /\s/.test(s.charAt(i))) i++;
      if (s.charAt(i) === "=") {
        i++;
        while (i < n && /\s/.test(s.charAt(i))) i++;
        var q = s.charAt(i);
        if (q === '"' || q === "'") {
          var close = s.indexOf(q, i + 1);
          if (close < 0) return null;
          value = s.slice(i + 1, close);
          i = close + 1;
        } else {
          k = i;
          while (k < n && !/[\s>]/.test(s.charAt(k))) k++;
          value = s.slice(i, k);
          i = k;
        }
      }
      attrs.push([name, value]);
    }
    return null;
  }

  function sanTag(tag, attrs, keepToc) {
    var allowed = SAN_TAGS[tag], out = "<" + tag, seen = Object.create(null);
    if (tag === "input") {
      var type = attrs.filter(function (a) { return a[0] === "type"; })[0];
      if (!type || sanDecode(type[1] || "").trim().toLowerCase() !== "checkbox") return "";
    }
    for (var j = 0; j < attrs.length; j++) {
      var name = attrs[j][0];
      if (seen[name]) continue; // the browser keeps the first of two same-name attributes
      seen[name] = 1;
      if (!SAN_GLOBAL[name] && !allowed[name] && !/^aria-[a-z]+$/.test(name)) continue;
      var v = sanDecode(attrs[j][1] || "");
      // The core's placeholders (SD...ENDSD) are swapped for KaTeX markup after this pass;
      // inside an attribute that markup would break out of the quotes, and so would a line mark.
      // Drop the attribute. An address stays, as the browser reads it (below).
      var signs = SIGNS.test(v);
      if (v.indexOf("ENDSD") >= 0 || signs && name !== "href" && name !== "src") continue;
      if (name === "id" && (SAN_OURS.test(v) || v === "code-csp-warning" || v === "TOC" && !keepToc)) continue;
      if (name === "class" && !(v = sanClasses(v, tag))) continue;
      if (name === "href" && !sanUrl(v, false)) continue;
      if (name === "src" && !sanUrl(v, true)) continue;
      if (signs) v = v.replace(/^[\x00-\x20]+/, "").replace(/[\x01-\x05]/g, function (c) { return "%0" + c.charCodeAt(0); });
      out += attrs[j][1] === null ? " " + name + '=""' : " " + name + '="' + sanAttrEsc(v, !SAN_JUDGED[name]) + '"';
    }
    return out + ">";
  }

  function sanitize(html, keepToc) {
    var s = String(html == null ? "" : html), out = "", i = 0, n = s.length, m;
    while (i < n) {
      var lt = s.indexOf("<", i);
      if (lt < 0) lt = n;
      if (lt > i) out += s.slice(i, lt).replace(/>/g, "&gt;");
      i = lt;
      if (i >= n) break;
      var rest = s.slice(i, i + 4);
      if (rest === "<\x21--") { // \x21 is "!": the CLI inlines this file into a <script>, where a literal comment opener is risky
        // "<!-" + "->" and "<!-" + "-->" close at once; otherwise the comment runs to the first "--" + ">" or "--!" + ">".
        if (/^<\x21---?>/.test(s.slice(i, i + 6))) { i = s.indexOf(">", i) + 1; continue; }
        m = /--!?>/g;
        m.lastIndex = i + 4;
        var c = m.exec(s);
        i = c ? c.index + c[0].length : n;
        continue;
      }
      if (/^<[!?]/.test(rest) || /^<\/[^A-Za-z]/.test(rest)) {
        var gt = s.indexOf(">", i);
        i = gt < 0 ? n : gt + 1;
        continue;
      }
      m = /^<(\/?)([A-Za-z][^\s\/>]*)/.exec(s.slice(i, i + 64));
      if (!m) { out += "&lt;"; i++; continue; }
      var tag = m[2].toLowerCase();
      var parsed = sanAttrs(s, i + m[0].length);
      if (!parsed) break; // EOF inside a tag: the browser drops it, and so does this
      i = parsed.end;
      if (m[1]) {
        if (SAN_TAGS[tag] && !SAN_VOID[tag]) out += "</" + tag + ">";
        continue;
      }
      if (tag === "plaintext") break;
      if (SAN_RAWTEXT[tag]) {
        var endRe = new RegExp("</" + tag + "[\\s/>]", "ig");
        endRe.lastIndex = i;
        var e = endRe.exec(s);
        if (!e) break;
        var after = sanAttrs(s, e.index + tag.length + 2);
        i = after ? after.end : n;
        continue;
      }
      if (SAN_TAGS[tag]) out += sanTag(tag, parsed.attrs, keepToc);
    }
    return out;
  }

  // ---- Line marks, for "Copy with place" ----
  // Each line of text stands in a link without an address, <a data-l="notes.md:12">, and a piece
  // that goes over several lines, such as a formula, in one with "12-14": the one thing a copy from the preview keeps around half a word, and the only place for the name.
  // The host gives the name (facts.name); without one there are no marks. The line comes from
  // the tokens of marked, whose `raw` texts join to the source. Until every pass that reads text
  // is done, a mark is a sign: a character no document has (one that has it gets no marks).
  var ON = "\x01", END = "\x02", OFF = "\x03", CODE = "\x04", LINK = "\x05", SIGNS = /[\x01-\x05]/;
  // Characters. On macOS 27.2 the marks cost 41 ms at 200,000, 134 at 300,000 and 520 at 500,000.
  var MAX_MARKED = 200000;
  var MARK_CSS = "a[data-l]:not([href]){all:unset!important}"; // it looks like the text around it
  var WORDS = { text: 1, escape: 1, codespan: 1, wikilink: 1 }, AROUND = { strong: 1, em: 1, del: 1 };

  function breaksIn(s) {
    for (var n = 0, at = s.indexOf("\n"); at >= 0; at = s.indexOf("\n", at + 1)) n++;
    return n;
  }

  // Put the signs into the tokens. lineOf(n): the line in the file of line n (from 0) of the text
  // marked got. inFormulas(raw): the line breaks that formulas in raw took out.
  // callout(raw, line): a callout starts there.
  function signLines(tokens, text, lineOf, inFormulas, callout) {
    // Where either is not 0 there is no mark. links: open <a> written as HTML, and a link cannot
    // stand in a link. unsure: the line is not known.
    var links = 0, unsure = 0;
    function lines(raw) { return breaksIn(raw) + inFormulas(raw); }
    function countLinks(raw) {
      if (!/<\/?a[\s\/>]/i.test(raw)) return;
      raw = raw.replace(/<!--[\s\S]*?-->/g, "");
      links = Math.max(0, links + (raw.match(/<a[\s\/>]/gi) || []).length - (raw.match(/<\/a[\s\/>]/gi) || []).length);
    }
    // Can one mark go around all of this token?
    function whole(t) {
      return WORDS[t.type] === 1 || AROUND[t.type] === 1 && !lines(t.raw) && t.tokens.every(whole);
    }
    function sign(text) { return { type: "html", raw: "", text: text }; }
    function inline(list, line) {
      var from = -1, start = 0, solid = false, more = [];
      function place(first, last) { return lineOf(first) + (last > first ? "-" + lineOf(last) : "") + END; }
      function close(to, last) { // last: the line of the last word, when it is not this one
        // Beside a picture no mark: the style of a picture asks what stands next to it.
        if (from >= 0 && solid && !links && !unsure && !(from > 0 && list[from - 1].type === "image") &&
            !(to < list.length && list[to].type === "image")) {
          var key = ON + place(start, last), a = list[from], b = list[to - 1];
          if (a.type === "text") a.text = key + a.text; else more.push([from, sign(key)]);
          if (b.type === "text") b.text += OFF; else more.push([to, sign(OFF)]);
        }
        from = -1;
        solid = false;
      }
      for (var i = 0; i < list.length; i++) {
        var t = list[i];
        // The usual two first, in few steps: a long document has thousands of them.
        if (t.type === "br") { if (from >= 0) close(i); line++; continue; }
        if (t.type === "text" && t.raw.indexOf("SD") < 0 && t.raw.indexOf("\n") < 0) {
          if (from < 0) { from = i; start = line; }
          solid = solid || t.raw.trim() !== "";
          continue;
        }
        var n = lines(t.raw);
        if (t.type === "text" && t.raw.indexOf("SDCALLOUT") === 0) { close(i); callout(t.raw, unsure ? 0 : lineOf(line)); }
        // Words behind a formula of several lines, on its last line.
        else if (t.type === "text" && inFormulas(t.raw) && !/^\s*SDMATHPLACEHOLDER\d+ENDSD\s*$/.test(t.raw)) close(i);
        else if (whole(t)) {
          if (from < 0) { from = i; start = line; }
          solid = solid || t.type !== "text" || /\S/.test(t.raw);
          if (n) close(i + 1, line + n);
        } else {
          close(i);
          if (AROUND[t.type]) inline(t.tokens, line);
          else if (t.type === "html") countLinks(t.raw);
          else if (t.type === "link" && !links && !unsure && t.tokens.some(function (x) { return x.type !== "image"; })) more.push([i, sign(LINK + place(line, line + lines(t.text)))]);
        }
        line += n;
      }
      close(list.length);
      for (i = more.length; i--;) list.splice(more[i][0], 0, more[i][1]);
    }
    // marked keeps no token for a definition ([a]: address), so where there are any, walk through
    // the text too and count them.
    var definition = Object.keys(tokens.links).length ? global.marked.Lexer.rules.block.gfm.def : null;
    function block(list, line, text) {
      var rest = definition ? text.replace(/\r\n?/g, "\n").replace(/^( *)(\t+)/gm, function (all, spaces, tabs) { return spaces + tabs.replace(/\t/g, "    "); }) : "";
      var sure = unsure;
      list.forEach(function (t) {
        for (var gone; rest && (gone = definition.exec(rest)); rest = rest.slice(gone[0].length)) line += breaksIn(gone[0]);
        // Where marked joins two pieces of text, `raw` has the break between them twice.
        var n = breaksIn(t.raw), at = line;
        var twice = t.type === "text" || t.type === "paragraph" ? n - breaksIn(t.text) - (/\n$/.test(t.raw) && !/\n$/.test(t.text) ? 1 : 0) : 0;
        rest = rest.slice(t.raw.length - twice);
        // An empty line in such a text: marked put a definition in, with a break too many.
        if (t.type === "text" && t.text.indexOf("\n\n") >= 0) unsure++;
        if (t.type === "list") t.items.forEach(function (item) { block(item.tokens, at, item.text); at += lines(item.raw); });
        else if (t.type === "table") {
          t.header.forEach(function (cell) { inline(cell.tokens, line); });
          at += 2;
          t.rows.forEach(function (row) {
            row.forEach(function (cell) { inline(cell.tokens, at); });
            row.forEach(function (cell) { at += inFormulas(cell.text); });
            at++;
          });
        } else if (t.type === "html") countLinks(t.raw);
        else if (t.type === "code") {
          if (!links && !unsure && !inFormulas(t.raw) && !/^mermaid\b/.test(t.lang || "")) t.text = CODE + (line + (t.codeBlockStyle === "indented" ? 0 : 1)) + END + t.text;
        } else if (t.type === "blockquote") block(t.tokens, line, t.text);
        else if (t.tokens) inline(t.tokens, line);
        line += n - twice + inFormulas(t.raw);
      });
      unsure = sure;
    }
    block(tokens, 0, text);
  }

  // Each line of a coloured block in signs. Where a coloured span goes over the end of a line,
  // each run of its text gets its own.
  function signCode(html, lineOf) {
    return html.replace(/\x04(\d+)\x02([\s\S]*?)<\/code>/g, function (all, first, code) {
      return code.split("\n").map(function (text, i) {
        if (!/\S/.test(text)) return text;
        var key = ON + lineOf(+first + i) + END, depth = 0;
        if (text.indexOf("<") < 0) return key + text + OFF;
        var closed = text.match(/<\/?/g).every(function (tag) { return (depth += tag === "<" ? 1 : -1) >= 0; }) && !depth;
        return closed ? key + text + OFF : text.replace(/<[^>]*>|[^<]+/g, function (part) {
          return part.charAt(0) === "<" || !/\S/.test(part) ? part : key + part + OFF;
        });
      }).join("\n") + "</code>";
    });
  }

  // The signs become links.
  function markLines(html, name) {
    var tag = '<a data-l="' + escapeText(name) + ":";
    if (html.indexOf(LINK) >= 0) html = html.replace(/\x05([\d-]+)\x02(<a )?/g, function (all, line, a) { return a ? tag + line + '" ' : ""; });
    return html.split(ON).join(tag).split(END).join('">').split(OFF).join("</a>");
  }

  // cfg: optional settings object (see SD.config below); plugins get it validated.
  function mdToHtml(src, cfg, page) {
    src = String(src == null ? "" : src);
    var fm = splitFrontmatter(src);
    var given = page ? rewriteSource(fm.rest, config(cfg), page) : { text: fm.rest, lines: null };
    var code = shieldCode(given.text);
    var co = renderCallouts(code.src);
    var m = renderMath(co.src);
    var text = unshieldCode(m.src, code.saved);
    var name = page && !page.facts.bodyOnly && src.length <= MAX_MARKED &&
      [ON, END, OFF, CODE, LINK].every(function (c) { return src.indexOf(c) < 0; }) ? page.facts.name : "";
    var before = 1 + (fm.html ? breaksIn(src) - breaksIn(fm.rest) : 0);
    var told = name ? page.facts.lines : null;
    // The line in the text, then in what the host handed over, then in the file.
    function lineOf(n) {
      n = (given.lines ? given.lines[Math.min(n, given.lines.length - 1)] : n) + before;
      return told ? told[n - 1] || 0 : n;
    }
    function parseLines() {
      var options = Object.assign({}, global.marked.defaults, { breaks: true });
      var tokens = global.marked.lexer(text, options);
      signLines(tokens, text, lineOf, m.breaksIn, function (raw, line) { co.outs[parseInt(raw.slice(9), 10)].line = line; });
      return global.marked.parser(tokens, options);
    }
    // breaks:true = Obsidian's default (single newline -> <br>), so multi-line
    // blockquotes/callouts keep their authored line structure instead of joining
    // into one paragraph. Matches the pandoc path's +hard_line_breaks.
    // Sanitize marked's output, the only stage that carries document HTML, before the
    // trusted passes below add KaTeX, highlight.js and callout markup.
    var html = sanitize(name ? parseLines() : global.marked.parse(text, { breaks: true }), config(cfg).surface !== "cli");
    // Highlight BEFORE math is substituted back. The other order let hljs unescape and
    // re-escape whole KaTeX spans that sat inside a fence, filling the code block with
    // tag soup: `$x$` in a js fence became about 1.5KB of escaped markup.
    html = highlightBlocks(html);
    html = html.replace(/SDMATHPLACEHOLDER(\d+)ENDSD/g, function (whole, i) {
      var b = m.blocks[+i];
      return b == null ? whole : b;
    });
    html = calloutHTML(html, co.outs);
    if (name) html = markLines(signCode(html, lineOf), name);
    html = tightColumns(html);
    html = html.replace(/<li>(\s*)<input /g, '<li class="task-list-item">$1<input ');
    cfg = config(cfg);
    html = runTransforms(fm.html ? fm.html + "\n" + html : html, cfg, page || newPage(cfg));
    return QL_EXTRA_CSS + "\n" + html;
  }

  // ---- Plug-in registry and settings (frozen contract: docs/contract-r1.md) ----
  // A feature that is not core rendering (X-ray, Present) lives in its own file, loaded
  // after this one, and calls SD.register. Two kinds of hook:
  //   render time, DOM-free: source (the Markdown, before the core reads it), transform, css,
  //     controls, toolbar, top (strings), height (a number), memory (an object). Each gets the
  //     page of this render last. These run
  //     everywhere the core runs (JavaScriptCore in the appex, node, osascript).
  //   page time, need a live DOM: init, key, print, reset. They run only where the page
  //     executes scripts, through SD.boot(document, cfg). The Quick Look panel does not.
  // A hook that throws is skipped and logged to SD.errors; it never breaks the render.

  // Settings: keys, types and defaults. The app writes these to the App Group defaults
  // suite; SpacedownSettings.swift mirrors this table and the quicklook smoke section
  // fails when the two drift.
  var DEFAULTS = {
    theme: "ia",
    appearance: "system",
    textSize: 18,
    outlineDefault: "auto",
    xrayEnabled: false,
    xrayDashes: true,
    xrayLongSentences: true,
    xraySentenceWords: 25,
    xrayFillers: true,
    xrayFillerWords: ["very", "really", "just", "actually", "basically", "simply", "quite",
      "rather", "somewhat", "literally", "obviously", "clearly", "of course", "in order to"],
    xrayTicketIds: true,
    topLine: true,
    outlineInPreview: true,
    markChanges: true,
    explainWords: true,
    wideTables: true,
    tableBars: true,
    wrapCode: true,
    fitWindow: true,
    resumeReading: true
  };
  // The keys of the Reading tab. "Restore defaults" there clears exactly these.
  var READING_KEYS = ["topLine", "outlineInPreview", "markChanges", "explainWords", "wideTables",
    "tableBars", "wrapCode", "fitWindow", "resumeReading"];
  var ENUMS = {
    theme: ["ia", "magazine", "eink-paper", "eink", "tm", "paper", "read", "mono"],
    appearance: ["system", "light", "dark"],
    outlineDefault: ["auto", "open", "closed"]
  };
  var RANGES = { textSize: [12, 32], xraySentenceWords: [8, 80] };
  var SURFACES = ["quicklook", "cli", "app", "test"];

  function copyValue(v) { return Array.isArray(v) ? v.slice() : v; }

  // One validated value for key k, or undefined when v does not fit the key's type.
  function validValue(k, v) {
    var d = DEFAULTS[k];
    if (Array.isArray(d)) {
      if (!Array.isArray(v)) return undefined;
      return v.filter(function (x) { return typeof x === "string" && x.trim() !== ""; })
        .map(function (x) { return x.trim(); });
    }
    if (typeof d === "boolean") {
      if (typeof v === "boolean") return v;
      if (v === 0 || v === 1) return v === 1; // NSNumber bools can bridge as 0/1
      return undefined;
    }
    if (typeof d === "number") {
      if (typeof v !== "number" || !isFinite(v)) return undefined;
      var r = RANGES[k];
      return Math.min(r[1], Math.max(r[0], Math.round(v)));
    }
    if (typeof v !== "string") return undefined;
    return ENUMS[k] && ENUMS[k].indexOf(v) < 0 ? undefined : v;
  }

  // Full settings object: DEFAULTS overlaid with every valid key of `partial`. Unknown
  // keys and wrong types are dropped. `surface` says which host renders.
  function config(partial) {
    var out = {}, k;
    for (k in DEFAULTS) out[k] = copyValue(DEFAULTS[k]);
    out.surface = "quicklook";
    if (!partial || typeof partial !== "object") return out;
    for (k in DEFAULTS) {
      if (!Object.prototype.hasOwnProperty.call(partial, k)) continue;
      var v = validValue(k, partial[k]);
      if (v !== undefined) out[k] = v;
    }
    if (SURFACES.indexOf(partial.surface) >= 0) out.surface = partial.surface;
    return out;
  }

  var plugins = [];
  var errors = [];

  function register(plugin) {
    if (!plugin || typeof plugin.id !== "string" || plugin.id === "") {
      throw new Error("SD.register: a plugin needs a string id");
    }
    plugins = plugins.filter(function (p) { return p.id !== plugin.id; });
    plugins.push(plugin);
    // Lower order runs first; equal order keeps registration order (stable sort).
    plugins.sort(function (a, b) { return (a.order || 100) - (b.order || 100); });
    return plugin;
  }

  // Call hook on every plugin that has it; fn(plugin) does the call. Errors are logged.
  function each(hook, fn) {
    plugins.slice().forEach(function (p) {
      if (typeof p[hook] !== "function") return;
      try { fn(p); } catch (e) { errors.push(p.id + "." + hook + ": " + (e && e.message || e)); }
    });
  }

  // The source hook gives { text, lines }: lines[n] is the line of its input that line n of text
  // came from, so that the line marks still name the line in the file.
  function rewriteSource(text, cfg, page) {
    var lines = null;
    each("source", function (p) {
      var out = p.source(text, cfg, page);
      if (!out || typeof out.text !== "string" || !Array.isArray(out.lines)) return;
      var known = lines;
      lines = known ? out.lines.map(function (n) { return known[n]; }) : out.lines;
      text = out.text;
    });
    return { text: text, lines: lines };
  }

  function runTransforms(html, cfg, page) {
    each("transform", function (p) {
      var out = p.transform(html, cfg, page);
      if (typeof out === "string") html = out;
    });
    return html;
  }

  function collect(hook, cfg, page) {
    var parts = [];
    each(hook, function (p) {
      var s = p[hook](cfg, page);
      if (typeof s === "string" && s !== "") parts.push(s);
    });
    return parts.join("\n");
  }

  // The shared toolbar: fixed top right, hidden in print. Plugins only add items to it: a label
  // for a switch, which is a checkbox of the class sd-switch from their `controls`. The checkbox
  // is hidden for the eye only, so the keyboard and VoiceOver reach it. VoiceOver presses with a
  // click on the box, so the one in focus lies on top.
  // In the preview the row rests as three dots, blue when there are new passages. It is there
  // while the pointer is on it, a switch is on, or the keyboard is on a switch. The reading line
  // stays readable for VoiceOver, and its link opens the row when it gets the focus.
  // On the page in the browser it stands beside the toolbar of that page, always in sight.
  function toolbarCss(cfg, items) {
    var bar = ".sd-ql-toolbar", rest = "body:not(:has(>.sd-switch:is(:checked,:focus-visible)))>" + bar + ":not(:hover,:focus-within)";
    function item(state) {
      return (items.match(/for="sd-\w+"/g) || []).map(function (f) { return "#" + f.slice(5, -1) + state + "~" + bar + " [" + f + "]"; }).join() || "x-none";
    }
    return bar + "{position:fixed;top:12px;right:12px;z-index:10;display:flex;align-items:center;gap:2px;box-sizing:border-box;" +
      "height:32px;max-width:calc(100vw - 24px);padding:0 3px;border-radius:10px;font:13px/1 -apple-system,system-ui,sans-serif;" +
      "letter-spacing:0;word-spacing:0;white-space:nowrap;color:var(--ql-ink);background:color-mix(in srgb,var(--ql-ink) 5%,var(--ql-paper))}" +
      bar + " label{padding:7px 10px;border-radius:6px;cursor:pointer;user-select:none;-webkit-user-select:none}" +
      bar + " label:hover{background:color-mix(in srgb,var(--ql-ink) 8%,transparent)}" +
      item(":checked") + "{background:color-mix(in srgb,var(--ql-ink) 12%,transparent)}" +
      item(":focus-visible") + "{outline:2px solid var(--ql-ink-soft);outline-offset:-2px}" +
      ".sd-switch{position:fixed;top:12px;right:12px;width:4px;height:4px;margin:0;opacity:0;pointer-events:none}.sd-switch:focus{z-index:11;pointer-events:auto}" +
      "@supports not (color:color-mix(in srgb,red,red)){" + bar + "{background:var(--ql-paper)}" + item(":checked") + "{background:rgba(128,128,128,.25)}}" +
      (cfg.surface === "cli" ? "body:has(>.sd-toolbar)>" + bar + "{right:246px;background:none}@media (max-width:600px){body:has(>.sd-toolbar)>" + bar + "{top:52px;right:12px}}"
        : rest + "{background:none}" + rest + ">:not(.sd-line){display:none}" + rest + ">.sd-line{position:absolute;right:0;opacity:0;pointer-events:none}" + rest + '::after{content:"\\2022\\2022\\2022";padding:0 9px;' +
          "font-size:10px;letter-spacing:2px;color:var(--sd-dots,var(--ql-dots))}") +
      "@media print{" + bar + ",.sd-switch{display:none}}";
  }

  // The page's top-of-body chrome: every plugin's controls (body-level, before the
  // content, so a CSS sibling selector can reach the document), then the toolbar.
  function chrome(cfg, items, page) {
    var bar = items ? '<div class="sd-ql-toolbar" role="toolbar" aria-label="Preview tools">' +
      items + "</div>" : "";
    var controls = collect("controls", cfg, page);
    return controls && bar ? controls + "\n" + bar : controls + bar;
  }

  // Attributes for the <html> element: settings the page CSS keys off.
  function htmlAttrs(cfg) {
    return 'data-sd-theme="' + escapeText(cfg.theme) + '" data-sd-appearance="' +
      escapeText(cfg.appearance) + '" data-sd-outline="' + escapeText(cfg.outlineDefault) +
      '" style="--ql-size:' + cfg.textSize + 'px"';
  }

  // ---- Facts from the host, and what a plug-in gives back ----

  function finite(v) { return typeof v === "number" && isFinite(v); }

  // What the host knows about the document, cleaned. A gap or a wrong type reads as "not
  // known". `surface` and `textSize` repeat the settings, so a plug-in finds all of it here.
  function facts(given, cfg) {
    var g = given && typeof given === "object" ? given : {}, memory = null;
    // A broken memory is a first open.
    try { memory = typeof g.memory === "string" ? JSON.parse(g.memory) : g.memory; } catch (e) { memory = null; }
    var now = finite(g.now) ? g.now : Date.now();
    var name = typeof g.name === "string" ? g.name.replace(/^[\s\S]*\//, "").replace(/[\x00-\x1f\x7f]/g, " ").trim() : "";
    return {
      surface: cfg.surface,
      textSize: cfg.textSize,
      now: now,
      // A file can be dated ahead of the clock; nobody changed it in the future.
      modified: finite(g.modified) ? Math.min(g.modified, now) : null,
      documentId: typeof g.documentId === "string" ? g.documentId : "",
      // Of a path only the last part: nothing on the page may tell the folder.
      name: name,
      // An .mdx file; a host that gives no name says it itself.
      mdx: g.mdx === true || g.mdx === 1 || /\.mdx$/i.test(name),
      // For a host that changes the text first: the line in the file of each line it hands over.
      lines: Array.isArray(g.lines) && g.lines.every(finite) ? g.lines : null,
      bodyOnly: g.bodyOnly === true || g.bodyOnly === 1,
      // The preview reaches no network, whoever asks.
      offline: g.offline === true || g.offline === 1 || cfg.surface === "quicklook",
      // The host may read the document and nothing beside it (the App Store version).
      documentOnly: g.documentOnly === true || g.documentOnly === 1,
      memory: memory && typeof memory === "object" && !Array.isArray(memory) ? memory : null
    };
  }

  var PICTURE_STATES = ["ok", "missing", "web", "denied", "too-large", "unsupported"];

  // One render's scratch object, the last argument of every render hook. A plug-in passes
  // values on under its own id (page.changes); nothing in it outlives the render.
  function newPage(cfg, given) {
    var ask = given && typeof given.pictures === "function" ? given.pictures : null;
    return {
      facts: facts(given, cfg),
      // Why each picture in html can or cannot be shown: { "<src as written>": { state, bytes } }.
      // The host is asked once with all of them, because it has one budget for the document.
      // The host gets the addresses with their entities decoded, as a browser reads them; the
      // keys stay as written. Empty when the host cannot tell.
      pictures: function (html) {
        // The one shape SD.sanitize writes, so src= in the text of another attribute is not one.
        var srcs = [], out = {}, m, re = /<img(?: [a-z-]+="[^"]*")*? src="([^"]*)"/g;
        while ((m = re.exec(html))) srcs.push(m[1]);
        var told = ask && srcs.length ? ask(srcs.map(unescapeHTML)) || {} : {};
        srcs.forEach(function (src) {
          var address = unescapeHTML(src);
          var t = Object.prototype.hasOwnProperty.call(told, address) ? told[address] : null;
          if (t && PICTURE_STATES.indexOf(t.state) >= 0) out[src] = { state: t.state, bytes: finite(t.bytes) ? t.bytes : 0 };
        });
        return out;
      }
    };
  }

  // Short hash of a text (cyrb53, 53 bits) for telling texts apart. It hides nothing.
  function fingerprint(text) {
    var s = String(text), a = 0xdeadbeef, b = 0x41c6ce57;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761);
      b = Math.imul(b ^ c, 1597334677);
    }
    a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
    b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
    return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
  }

  // The words of a piece of HTML, in one pass whatever it holds (a pattern that looks for a
  // missing end tag again and again takes minutes on a hostile document). KaTeX writes a
  // formula twice; the MathML copy is for screen readers and is left out.
  function wordsOf(html) {
    var out = "", at = 0, lt, gt, end = 0;
    while ((lt = html.indexOf("<", at)) >= 0 && (gt = html.indexOf(">", lt)) >= 0) {
      out += html.slice(at, lt);
      at = gt + 1;
      if (end >= 0 && /^<math[\s>]/.test(html.slice(lt, lt + 6))) {
        end = html.indexOf("</math>", lt);
        if (end >= 0) at = end + 7;
      }
    }
    return unescapeHTML(out + html.slice(at)).replace(/\s+/g, " ").trim();
  }

  // The index of the ">" that ends the tag at i, past any quoted value, or -1. As in a browser,
  // a quote opens a value only straight after "=".
  function tagEnd(html, i) {
    for (var before = ""; i < html.length; i++) {
      var c = html.charAt(i);
      if (c === ">") return i;
      if (before === "=" && (c === '"' || c === "'") && (i = html.indexOf(c, i + 1)) < 0) return -1;
      if (!/\s/.test(c)) before = c;
    }
    return -1;
  }

  // The headings of html, and html with an id on each. The core never calls this: only a
  // plug-in that is on does, so with the setting off no heading has an id. An id is "sd-h-"
  // plus the words of the heading, so it cannot meet the id of a control, and it steps aside
  // (-2, -3) for one the document already uses. A heading that has an id keeps it.
  function headings(html) {
    var used = {}, next = {}, list = [], out = "", from = 0, open = null, m;
    var idRe = /\sid\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;
    while ((m = idRe.exec(html))) used["#" + unescapeHTML(m[1] || m[2] || m[3] || "")] = 1;
    var re = /<!--|<(\/?)h([1-6])(?=[\s\/>])/gi;
    while ((m = re.exec(html))) {
      // An unclosed comment or tag runs to the end, as in a browser.
      var comment = m[2] === undefined;
      var end = comment ? html.indexOf("-->", m.index + 4) : tagEnd(html, re.lastIndex);
      if (end < 0) break;
      var attrs = html.slice(re.lastIndex, end);
      re.lastIndex = end + (comment ? 3 : 1);
      if (comment) continue;
      if (!m[1]) { open = { level: +m[2], attrs: attrs, at: m.index, end: end + 1 }; continue; }
      if (!open || open.level !== +m[2]) continue;
      var text = wordsOf(html.slice(open.end, m.index));
      var own = /\sid\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s"'>]+))/i.exec(open.attrs), id;
      if (own) id = unescapeHTML(own[1] || own[2] || own[3]);
      else {
        var base = "sd-h-" + (text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").slice(0, 60)
          .replace(/^-|-$/g, "") || "section");
        id = base;
        while (used["#" + id]) id = base + "-" + (next["#" + base] = (next["#" + base] || 1) + 1);
        used["#" + id] = 1;
        out += html.slice(from, open.at) + "<h" + open.level + ' id="' + escapeText(id) + '"' + open.attrs + ">";
        from = open.end;
      }
      list.push({ level: open.level, id: id, text: text });
      open = null;
    }
    return { html: out + html.slice(from), headings: list };
  }

  var HEIGHT = [320, 1040]; // points; the host also keeps it on the screen

  // The height the first plug-in wishes for, clamped; 0 when none does.
  function wishedHeight(html, cfg, page) {
    var h = 0;
    each("height", function (p) {
      var v = h ? 0 : p.height(html, cfg, page);
      if (finite(v) && v > 0) h = Math.min(HEIGHT[1], Math.max(HEIGHT[0], Math.round(v)));
    });
    return h;
  }

  // What to remember for this document, as JSON; "" keeps nothing.
  function newMemory(cfg, page) {
    var out = "";
    each("memory", function (p) {
      var v = out ? null : p.memory(cfg, page);
      if (v && typeof v === "object") out = JSON.stringify(v);
    });
    return out;
  }

  // The place above the title, at body level. sd-aside marks words that are ours and not the
  // document's: the reading modes of the browser page skip them.
  function topPlace(cfg, page) {
    var parts = collect("top", cfg, page);
    return parts && '<div class="sd-top sd-aside">' + parts + "</div>";
  }

  // Everything a host needs to build the page, DOM-free. The body comes first: the other
  // hooks may use what a transform found out about the document.
  function render(src, partial, given) {
    var cfg = config(partial);
    var page = newPage(cfg, given);
    var body = mdToHtml(src, cfg, page);
    var items = collect("toolbar", cfg, page);
    var css = collect("css", cfg, page);
    if (body.indexOf('<a data-l="') >= 0) css += (css && "\n") + MARK_CSS;
    return {
      body: body,
      css: items ? toolbarCss(cfg, items) + (css ? "\n" + css : "") : css,
      chrome: chrome(cfg, items, page),
      top: topPlace(cfg, page),
      attrs: htmlAttrs(cfg),
      height: wishedHeight(body, cfg, page),
      memory: newMemory(cfg, page),
      config: cfg
    };
  }

  // Page time: call init, route keys, run print. Only in a page that runs scripts.
  function boot(doc, partial, given) {
    var cfg = config(partial), known = facts(given, cfg);
    each("init", function (p) { p.init(doc, cfg, known); });
    doc.addEventListener("keydown", function (ev) {
      if (ev.defaultPrevented || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      var t = ev.target;
      // After a click on a tool its switch has the focus. Every key but the space bar is still ours.
      var tool = t && /\bsd-switch\b/.test(t.className || "") && ev.key !== " ";
      if (t && !tool && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ""))) return;
      var handled = false;
      each("key", function (p) { if (!handled && p.key(ev, cfg) === true) handled = true; });
      if (handled && ev.preventDefault) ev.preventDefault();
    });
    var win = doc.defaultView;
    if (win && win.addEventListener) {
      win.addEventListener("beforeprint", function () { each("print", function (p) { p.print(doc, cfg); }); });
    }
    return cfg;
  }

  // Back to the plain reading page: every plugin undoes its page state.
  function reset(doc, partial) {
    var cfg = config(partial);
    each("reset", function (p) { p.reset(doc, cfg); });
  }

  global.SD = {
    contract: 1,
    DEFAULTS: DEFAULTS,
    ENUMS: ENUMS,
    RANGES: RANGES,
    READING_KEYS: READING_KEYS,
    headings: headings,
    fingerprint: fingerprint,
    escape: escapeText,
    config: config,
    register: register,
    plugins: function () { return plugins.map(function (p) { return p.id; }); },
    plugin: function (id) { return plugins.filter(function (p) { return p.id === id; })[0] || null; },
    errors: errors,
    render: render,
    sanitize: function (html) { return sanitize(html); },
    boot: boot,
    reset: reset
  };
  global.mdToHtml = mdToHtml;
})(typeof globalThis !== "undefined" ? globalThis : this);
