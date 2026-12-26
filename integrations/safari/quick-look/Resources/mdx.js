// mdx.js: a file that ends in .mdx is Markdown with components (<Chart />), import and export
// lines and {expressions}. Nothing of that is run or loaded. Before the core parses, the `source`
// hook takes out the import and export lines and the comments, and puts a sign where a component
// or an expression stands; `transform` turns the signs into boxes and into the text as written.
// Every other file comes through untouched. Render time only. Hooks: docs/contract-r1.md.
(function (global) {
  "use strict";
  if (!global.SD) return;

  var FENCE = /^[ \t>]*(`{3,}|~{3,})(.*)$/;
  var LIST = /^([-*+]|\d{1,9}[.)])([ \t]+|$)/;
  var TAG = /<(\/?)([A-Za-z_$][\w$-]*(?:[.:][\w$-]+)*)?(?=[\s\/>])/y;
  var COMMENT = /\{\s*\/\*/y;
  // Only what can be nothing else than code: "import taxes rise" is a sentence. No two runs of
  // spaces may meet in it: 0.1 MB of spaces would be split in every way, for a minute.
  var ESM = new RegExp("(?:import\\s*(?:\\{|\\*\\s*as\\b|type\\s*[{*]|[\"'][^\"'\\n]*[\"'][ \\t]*(?:;[ \\t]*)?(?:\\n|$)|(?:type\\s+)?[\\w$]+\\s*(?:,\\s*[{*]|from\\s*[\"']))" +
    "|export\\s*(?:\\{|\\*\\s*(?:as|from)\\b" +
    "|\\s(?:const|let|var)\\s+(?:[\\w$]+\\s*[=:,;]|[\\[{])" +
    "|\\s(?:async\\s+)?(?:function|class)\\b[\\s*]*(?:[\\w$]+\\s*)?(?:[({<]|extends\\b)" +
    "|\\s(?:type|interface|enum)\\s+[\\w$]+\\s*(?:[={<]|extends\\b)" +
    "|\\sdefault\\s*(?:[({\\[<\"'`]|(?:async|function|class)\\b|[\\w$.]+[ \\t]*(?:[;(]|=>|\\n|$))))", "y");

  function width(s) {
    for (var w = 0, i = 0; i < s.length; i++) w += s.charAt(i) === "\t" ? 4 - w % 4 : 1;
    return w;
  }
  function spaces(n) { return n > 0 ? " ".repeat(n) : ""; }
  function lead(s) { return /^[ \t]*/.exec(s)[0]; }
  function blank(s) { return !/\S/.test(s); }

  // ---- The pieces of the source ----
  // [{ kind, at, to, name, pair }], kind: text, fence, esm, note (a comment), expr, open, close,
  // self, lit (shown as written).
  function read(src) {
    var n = src.length, starts = [0], fences = [], match = {}, notes = {}, closing = {}, i, m;
    for (i = src.indexOf("\n"); i >= 0; i = src.indexOf("\n", i + 1)) starts.push(i + 1);

    var open = null;
    starts.forEach(function (at, k) {
      var next = k + 1 < starts.length ? starts[k + 1] : n;
      // Most lines have neither sign.
      var line = src.slice(at, next);
      m = line.indexOf("```") >= 0 || line.indexOf("~~~") >= 0 ? FENCE.exec(line.replace(/\r?\n$/, "")) : null;
      if (open) {
        open.to = next;
        if (m && m[1].charAt(0) === open.mark.charAt(0) && m[1].length >= open.mark.length && !m[2].trim()) open = null;
      } else if (m && !(m[1].charAt(0) === "`" && m[2].indexOf("`") >= 0)) fences.push(open = { at: at, to: next, mark: m[1] });
    });

    // For each run of backticks the next one of its length in the paragraph, from the end.
    var runs = [], re = /`+|\n[ \t]*(?=\n)/g, last = {};
    while ((m = re.exec(src))) runs.push(m);
    for (i = runs.length; i--;) {
      if (runs[i][0].charAt(0) !== "`") { last = {}; continue; }
      var size = runs[i][0].length;
      if (last[size]) closing[runs[i].index] = last[size] + size;
      last[size] = runs[i].index;
    }

    // Which brace ends which. A quoted text on one line can hold a brace: {'{'}.
    var stack = [], f = 0, noEnd = false, marks = /[{}"'`]/g;
    while ((m = marks.exec(src))) {
      i = m.index;
      while (f < fences.length && fences[f].to <= i) f++;
      if (f < fences.length && fences[f].at <= i) { marks.lastIndex = fences[f].to; continue; }
      if (m[0] === "`") {
        var after = i; while (src.charAt(after) === "`") after++;
        marks.lastIndex = !stack.length && closing[i] || after;
      } else if (m[0] === "{") {
        var stop = -1;
        COMMENT.lastIndex = i;
        if (!noEnd && COMMENT.test(src)) {
          stop = src.indexOf("*/", COMMENT.lastIndex);
          noEnd = stop < 0;
          var tail = /\s*\}/y;
          tail.lastIndex = stop + 2;
          if (stop >= 0 && tail.test(src)) { match[i] = marks.lastIndex = tail.lastIndex; notes[i] = 1; continue; }
        }
        stack.push(i);
      } else if (m[0] === "}") { if (stack.length) match[stack.pop()] = i + 1; }
      else if (stack.length && !/\w/.test(src.charAt(i - 1))) {
        var end = src.indexOf(m[0], i + 1);
        if (end > 0 && src.slice(i, end).indexOf("\n") < 0) marks.lastIndex = end + 1;
      }
    }

    // The end of a component's tag: { to, self }, or null. html: of any tag. Thousands of tags can
    // lead through the same places (<a { <a { ... }}), so the places are looked up once and the
    // answer from each is kept.
    var stops = null, answers = {}, answersHtml = {};
    function stopAfter(at) {
      if (src.charAt(at) === ">") return { index: at, 0: ">" }; // in </> the list has "/>"
      if (!stops) for (var re = /["'{<>]|\/\s*>|\n[ \t]*(?=\n)/g, s = (stops = [], null); (s = re.exec(src));) stops.push(s);
      for (var low = 0, high = stops.length; low < high;) {
        var middle = low + high >> 1;
        if (stops[middle].index < at) low = middle + 1; else high = middle;
      }
      return stops[low];
    }
    function tagEnd(from, html) {
      var known = html ? answersHtml : answers, passed = [], at = from, end = null, s;
      while (at && (s = stopAfter(at))) {
        var c = s[0].charAt(0), i = s.index;
        if (!html && !/^[\w$:.\-=\s]*$/.test(src.slice(at, i))) break;
        if (known[i] !== undefined) { end = known[i]; break; }
        passed.push(i);
        if (c === ">") end = { to: i + 1, self: false };
        if (c === "/") end = { to: i + s[0].length, self: true };
        at = 0;
        if (c === "{") at = match[i];
        else if ((c === '"' || c === "'") && /=\s*$/.test(src.slice(Math.max(from, i - 20), i))) {
          at = src.indexOf(c, i + 1) + 1;
          if (at && /\n[ \t]*\n/.test(src.slice(i, at))) at = 0;
        }
      }
      passed.forEach(function (i) { known[i] = end; });
      return end;
    }

    // The end of the import and export lines that start at p. After an empty line only what is
    // indented or closes a bracket still belongs to them.
    function esmEnd(p) {
      // An empty line here is what blank() calls one, or the search would run on to the next.
      var outside = /\n[^\S\n]*\n(?=[^\s)\]}])/g, signs = /[{(\[)\]"'`\n]|\/\/|\/\*/g, depth = 0, first = -1, s, from = p;
      outside.lastIndex = p;
      var limit = (s = outside.exec(src)) ? s.index : n;
      signs.lastIndex = p;
      while ((s = signs.exec(src)) && s.index < limit) {
        var c = s[0], at = s.index, to = 0;
        if (c === "{") to = match[at] <= limit ? match[at] : 0;
        else if (c === "(" || c === "[") depth++;
        else if (c === ")" || c === "]") depth = Math.max(0, depth - 1);
        else if (c === "//") to = src.indexOf("\n", at);
        else if (c === "/*") to = src.indexOf("*/", at) + 1;
        else if (c !== "\n") {
          to = src.indexOf(c, at + 1) + 1;
          if (c !== "`" && src.slice(at, to).indexOf("\n") >= 0) to = 0;
        } else {
          if (first < 0) first = at;
          var end = src.indexOf("\n", at + 1), next = src.slice(at + 1, end < 0 ? n : end), line = src.slice(from, at).trim();
          from = at + 1;
          ESM.lastIndex = at + 1;
          if (depth || ESM.test(src)) continue;
          if (blank(next)) return at;
          if (/(?:=>|[=,(\[{+&|?:])$/.test(line) || /^\s*(?:[.?&)\]},;]|\|\||:\s|\/\/|\/\*)/.test(next) || /^[ \t]/.test(next) && !/["';]$/.test(line)) continue;
          return at;
        }
        if (to > limit) break;
        if (to > 0) signs.lastIndex = to;
      }
      return depth && first >= 0 ? first : limit;
    }

    var out = [], from = 0, line = 0, noMath = false, SIGN = /[{<`$\\\n]/g;
    function piece(kind, at, to, name) {
      if (at > from) out.push({ kind: "text", at: from, to: at });
      if (kind) out.push({ kind: kind, at: at, to: to, name: name || "" });
      from = to;
      SIGN.lastIndex = to;
    }
    f = 0;
    // At the start of a line: a block of code, or import and export below an empty line.
    function lineStart(at) {
      while (f < fences.length && fences[f].at < at) f++;
      if (f < fences.length && fences[f].at === at) { piece("fence", at, fences[f].to); return lineStart(fences[f].to); }
      while (starts[line] < at) line++;
      ESM.lastIndex = at;
      if ((line === 0 || blank(src.slice(starts[line - 1], at))) && ESM.test(src)) piece("esm", at, esmEnd(at));
    }
    lineStart(0);
    while ((m = SIGN.exec(src))) {
      var c = m[0];
      i = m.index;
      if (c === "\n") lineStart(i + 1);
      else if (c === "\\") SIGN.lastIndex = src.charAt(i + 1) === "\n" ? i + 1 : i + 2;
      else if (c === "`") {
        for (var past = i; src.charAt(past) === "`";) past++;
        SIGN.lastIndex = closing[i] || past;
      } else if (c === "$") {
        // The rules of renderMath in ql-render.js: the braces of a formula are the formula's.
        var stopAt = noMath || src.charAt(i + 1) !== "$" ? -1 : src.indexOf("$$", i + 3);
        if (src.charAt(i + 1) === "$" && stopAt < 0) noMath = true;
        var inline = /\$(?=\S)([^$\n|]*[^$\n|\s])\$(?!\d)/y;
        inline.lastIndex = i;
        if (stopAt >= 0) SIGN.lastIndex = stopAt + 2;
        else if (inline.test(src)) SIGN.lastIndex = inline.lastIndex;
      } else if (c === "{") {
        // A comment that never ends stays as written; its "*" would be work for the parser.
        COMMENT.lastIndex = i;
        if (match[i]) piece(notes[i] ? "note" : "expr", i, match[i]);
        else if (COMMENT.test(src)) piece("lit", i, COMMENT.lastIndex);
      } else {
        // A "<" that starts no tag must not become one with what follows, once a component's tag
        // between them is gone.
        if (!/[A-Za-z_$\/!?>]/.test(src.charAt(i + 1)) || /[a-z]/.test(src.charAt(i + 1)) && !tagEnd(i + 1, true)) { piece("lit", i, i + 1); continue; }
        TAG.lastIndex = i;
        var t = TAG.exec(src);
        if (!t || (t[2] ? !/^[A-Z_$]|\./.test(t[2]) : src.charAt(TAG.lastIndex) !== ">")) continue;
        var e = tagEnd(TAG.lastIndex);
        if (!e || t[1] && (e.self || !blank(src.slice(TAG.lastIndex, e.to - 1)))) piece("lit", i, i + 1);
        else piece(t[1] ? "close" : e.self ? "self" : "open", i, e.to, t[2]);
      }
    }
    piece("", n, n);
    return { pieces: out, starts: starts };
  }

  // ---- Which end belongs to which start, and what stands alone ----
  function pair(src, pieces) {
    var stack = [], waiting = {}, content = 0, clean = true, depth = 0, i, t, text;
    function key(t) { return "<" + t.name; }
    pieces.forEach(function (t, k) {
      text = t.kind === "text" ? src.slice(t.at, t.to) : "";
      if (t.kind === "open") {
        t.content = ++content;
        stack.push(t);
        waiting[key(t)] = (waiting[key(t)] || 0) + 1;
      } else if (t.kind === "close") {
        if (!waiting[key(t)]) { t.kind = "lit"; content++; return; }
        for (var o; (o = stack.pop());) {
          waiting[key(o)]--;
          if (o.name === t.name) break;
          o.kind = "lit";
        }
        o.pair = t;
        t.pair = o;
        o.empty = o.content === content;
      } else if (t.kind !== "note" && !(t.kind === "text" && blank(text))) content++;
    });
    stack.forEach(function (t) { t.kind = "lit"; });

    // Does nothing but components stand before it on its line, and after it?
    function sweep(t, side, edge) {
      if (t.kind === "text") {
        text = src.slice(t.at, t.to);
        var at = side === "before" ? text.lastIndexOf("\n") : text.indexOf("\n");
        clean = (at >= 0 || clean) && blank(at < 0 ? text : side === "before" ? text.slice(at + 1) : text.slice(0, at));
      } else if (t.kind === "expr" || t.kind === "lit") clean = false;
      else if (t.kind === "fence" || t.kind === "esm") clean = true;
      else t[side] = clean;
    }
    pieces.forEach(function (t) { sweep(t, "before"); });
    clean = true;
    for (i = pieces.length; i--;) sweep(pieces[i], "after");
    pieces.forEach(function (t) {
      if (t.kind === "self") t.block = t.before && t.after;
      if (t.kind === "open") { t.block = t.pair.block = t.before && t.pair.after; depth++; }
      if (t.kind === "close") depth--;
      if (t.kind === "esm" && depth) t.kind = "lit";
    });

    // How far the text in each box is indented.
    var boxes = [];
    function indent(w) { if (boxes.length) boxes[boxes.length - 1].inner = Math.min(boxes[boxes.length - 1].inner, w); }
    pieces.forEach(function (t, k) {
      if (t.kind === "close" && t.block) boxes.pop();
      if (boxes.length && t.kind === "fence") indent(width(lead(src.slice(t.at, t.to))));
      if (boxes.length && t.kind === "text") {
        var lines = src.slice(t.at, t.to).split("\n"), next = pieces[k + 1];
        for (var l = src.charAt(t.at - 1) === "\n" ? 0 : 1; l < lines.length; l++) {
          var more = l === lines.length - 1 && next && next.kind !== "fence" && next.kind !== "note" && !(next.kind === "close" && next.block);
          if (more || !blank(lines[l])) indent(width(lead(lines[l])));
        }
      }
      if (t.kind === "open" && t.block) { t.inner = 1e9; boxes.push(t); }
    });
  }

  // ---- The Markdown the core gets ----
  // { text, lines, key, names }: lines[n] is the line in src that line n of text came from.
  function rewrite(src) {
    var got = read(src), pieces = got.pieces, starts = got.starts, line = 0;
    pair(src, pieces);
    var key = "SDMDX";
    while (src.indexOf(key) >= 0) key += "X";

    var out = [], lines = [], names = [], texts = [];
    // Shown as written: a sign, because a backslash means nothing in a block of HTML.
    function literal(s) { return s && key + (texts.push(s) - 1) + "LENDSD"; }
    // now: the line being written. fresh: nothing of it is written yet, `held` is its indent.
    var now = "", at = 0, fresh = true, held = "", dropped = false;
    // The box the text is in: its indent here (out) and in the source (inner), the columns of its
    // open lists.
    var box = { out: 0, inner: 0, lists: [], root: true }, outer = [];
    function lineAt(p) { while (line + 1 < starts.length && starts[line + 1] <= p) line++; return line; }
    function push(s, n) { out.push(s); lines.push(n); }
    function endLine(next) {
      if (!(dropped && blank(now))) push(fresh ? held : now, at);
      now = held = "";
      fresh = true;
      dropped = false;
      at = next;
    }
    function base() { return box.lists.length ? box.lists[box.lists.length - 1] : box.out; }
    // The indent of a line that is w wide in the source. There is no code by indent in MDX: in a
    // box, and for a box, four more columns mean nothing.
    function place(w, flat) {
      w = Math.max(0, w - box.inner) + box.out;
      if (!out.length || blank(out[out.length - 1]) || flat) {
        while (box.lists.length && box.lists[box.lists.length - 1] > w) box.lists.pop();
        if ((flat || !box.root) && w >= base() + 4) w = base();
      }
      return w;
    }
    function write(s) {
      if (fresh) {
        if (blank(s)) { held += s; return; }
        var ws = lead(held + s), w;
        s = (held + s).slice(ws.length);
        held = "";
        w = place(width(ws));
        now = box.root ? ws : spaces(w);
        fresh = false;
        var item = LIST.exec(s);
        if (item) box.lists.push(w + item[1].length + (item[2] && width(item[2]) < 5 ? width(item[2]) : 1));
      }
      now += s;
    }
    function gap() { if (out.length && !blank(out[out.length - 1])) push("", at); }
    function sign(letter, name, w) {
      gap();
      push(spaces(w) + key + (names.length - 1) + letter + "ENDSD", at);
      push("", at);
    }
    // The end of what stands on the line before a box, and a new start behind it.
    function cut(p) {
      if (!blank(now)) push(now, at);
      now = held = "";
      fresh = dropped = true;
      at = lineAt(p);
    }
    function written(s, p) {
      s.split("\n").forEach(function (part, k) {
        if (k) endLine(lineAt(p));
        p += part.length + 1;
        if (k) part = spaces(base() - box.out + box.inner) + part.trim();
        var ws = lead(part);
        write(ws + literal(part.slice(ws.length)));
      });
    }

    for (var k = 0; k < pieces.length; k++) {
      var t = pieces[k], s = src.slice(t.at, t.to), w;
      if (t.kind === "text") {
        var p = t.at;
        s.split("\n").forEach(function (part, l) {
          if (l) endLine(lineAt(p));
          p += part.length + 1;
          // Behind the tag of a box: no indent of its own.
          if (fresh && dropped && !held) part = blank(part) ? "" : spaces(box.inner) + part.trim();
          if (part) write(part);
        });
      } else if (t.kind === "fence") {
        var first = width(lead(s)), shift = box.root ? 0 : place(first) - first;
        s.replace(/\n$/, "").split("\n").forEach(function (part, l) {
          push(shift ? spaces(width(lead(part)) + shift) + part.slice(lead(part).length) : part, at + l);
        });
        at = lineAt(t.to);
      } else if (t.kind === "expr" || t.kind === "lit") written(s, t.at);
      else if (t.block) {
        var from = src.lastIndexOf("\n", t.at - 1) + 1;
        if (t.kind === "close") {
          cut(t.at);
          w = box.out;
          if (t.name) { gap(); push(spaces(w) + key + t.pair.number + "CENDSD", at); push("", at); } else gap();
          box = outer.pop();
        } else {
          var tagLine = src.slice(from, t.at);
          cut(t.at);
          w = place(width(lead(tagLine)), true);
          names.push(t.name);
          t.number = names.length - 1;
          var alone = t.kind === "self" || t.empty && t.name;
          if (t.name) sign(alone ? "A" : "O", t.name, w); else gap();
          if (t.kind === "open" && alone) while (pieces[k] !== t.pair) k++;
          else if (t.kind === "open") {
            outer.push(box);
            box = { out: w, inner: t.inner < 1e9 ? t.inner : 0, lists: [], root: false };
          }
        }
        cut(pieces[k].to);
      } else {
        // In a sentence. A component without text: its name.
        var named = t.kind === "self" || t.kind === "open" && t.empty;
        if (named && t.name) write("<code>" + global.SD.escape(t.name) + "</code>");
        if (named && t.kind === "open") while (pieces[k] !== t.pair) k++;
        dropped = true;
        if (blank(now)) at = lineAt(pieces[k].to);
      }
      // A line that ends in a piece of several lines goes on in the line of its end.
      if (t.kind === "esm") at = lineAt(t.to);
    }
    endLine(at);
    return { text: out.join("\n"), lines: lines, key: key, names: names, texts: texts };
  }

  // ---- The boxes ----
  function boxes(html, got, plain) {
    var seen = {}, sign = got.key + "(\\d+)([OCA])ENDSD";
    var alone = new RegExp('<p>(<a data-l="[^"]*">)?' + sign + "(</a>)?</p>", "g");
    html.replace(alone, function (all, mark, i, letter) { seen[i + letter] = 1; });
    return html.replace(alone, function (all, mark, i, letter) {
      var name = "<code>" + (mark || "") + global.SD.escape(got.names[+i] || "") + (mark ? "</a>" : "") + "</code>";
      if (letter !== "A" && !(seen[i + "O"] && seen[i + "C"])) return all;
      if (plain) return letter === "A" ? "<p>" + name + "</p>" : "";
      if (letter === "C") return "</div>";
      return letter === "O" ? '<div class="sd-mdx">' + name
        : '<div class="sd-mdx sd-mdx-alone">' + name + '<samp class="sd-aside">Runs only on the finished page</samp></div>';
    }).replace(new RegExp(sign, "g"), function (all, i, letter) {
      // Where no box can stand, such as in <pre>.
      return letter === "C" ? "" : global.SD.escape(got.names[+i] || "");
    }).replace(new RegExp(got.key + "(\\d+)LENDSD", "g"), function (all, i) { return global.SD.escape(got.texts[+i] || ""); });
  }

  var DARK = "--sd-soft:#9b9ba3;--sd-hair:rgba(255,255,255,.3)";
  var CSS = ".sd-mdx{--sd-soft:#63636a;--sd-hair:rgba(0,0,0,.34)}" +
    '@media (prefers-color-scheme:dark){:root:not([data-sd-appearance="light"]) .sd-mdx{' + DARK + "}}" +
    ':root[data-sd-appearance="dark"] .sd-mdx{' + DARK + "}" +
    ".sd-mdx{border:1px dashed var(--sd-hair);border-radius:6px;padding:12px 16px;margin:0 0 1.6em}" +
    ".sd-mdx>:last-child{margin-bottom:0}" +
    ".sd-mdx>code:first-child{display:block;margin-bottom:4px;padding:0;background:none;font-size:.82em;font-weight:600;color:var(--ql-ink)}" +
    ".sd-mdx-alone{display:flex;flex-wrap:wrap;gap:4px 14px;align-items:baseline}" +
    ".sd-mdx-alone>code:first-child{margin:0}" +
    ".sd-mdx-alone>samp{background:none;font:inherit;font-size:.82em;color:var(--sd-soft);-webkit-user-select:none;user-select:none}" +
    ".sd-mdx .sd-mdx{border:0;border-radius:0;padding:0}";

  global.SD.register({
    id: "mdx",
    order: 5,
    source: function (text, cfg, page) {
      if (!page.facts.mdx) return null;
      return (page.mdx = rewrite(text));
    },
    transform: function (html, cfg, page) {
      return page.mdx && page.mdx.names.length + page.mdx.texts.length ? boxes(html, page.mdx, page.facts.bodyOnly) : html;
    },
    css: function (cfg, page) { return page.mdx && page.mdx.names.length && !page.facts.bodyOnly ? CSS : ""; }
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
