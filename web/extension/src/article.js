// article.js: what the tab holds, as a document: { name, text, base, known, web, sizes, captions, by, file }.
//
// A tab that shows a text file is the document itself. Of any other page Defuddle takes the main
// part, as Markdown. It only reads the page; its ways to ask a server are shut.
self.SpacedownArticle = (function () {
  "use strict";

  // Without a word from the server a browser may read UTF-8 as Windows-1252: "Ä‘" for "đ". Every
  // byte is still there, so the text is put back and read again. Real Windows-1252 stays as it is.
  function mended(text) {
    if (document.characterSet !== "windows-1252" || !/[\x80-\xff]/.test(text)) return text;
    var all = new Uint8Array(256).map(function (_, i) { return i; }), byte = new Map();
    [].forEach.call(new TextDecoder("windows-1252").decode(all), function (c, i) { byte.set(c, i); });
    var bytes = new Uint8Array(text.length);
    for (var i = 0; i < text.length; i++) {
      if (!byte.has(text[i])) return text;
      bytes[i] = byte.get(text[i]);
    }
    try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch (e) { return text; }
  }

  function isText() { return /^text\//.test(document.contentType) && !/^text\/(html|xml|css|javascript|vtt)$/.test(document.contentType); }

  // Where a raw file on https may take pictures from: every https host with a public name. An address
  // in numbers, localhost and the names of a home or an office are none.
  var PUBLIC = "^https://(?:[a-z0-9_-]+\\.)+(?!(?:arpa|corp|home|internal|intranet|lan|local|localdomain|localhost|private)[:/])[a-z][a-z0-9-]*(?::\\d+)?/";

  function fromText() {
    var pre = document.querySelector("body > pre"), text = pre ? mended(pre.textContent) : "";
    if (!text.trim()) return null;
    var name = location.pathname.slice(location.pathname.lastIndexOf("/") + 1);
    try { name = decodeURIComponent(name); } catch (e) { /* a stray % stays as it is */ }
    name = name || location.host;
    return { name: name, text: text, base: location.href, web: location.protocol === "https:" && PUBLIC, by: "", file: { name: fileName(name.replace(/\.(md|markdown|mdown|mkd|mdx|txt)$/i, "")), text: text } };
  }

  // ---- An article ----
  function oneLine(text) { return String(text || "").replace(/[\s\x00-\x1f\x7f-\x9f]+/g, " ").trim(); }
  function fileName(title) {
    // A sign that turns the direction of the letters could hide how a name ends.
    return (title.replace(/[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/[\x00-\x1f\x7f-\x9f/\\:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim().replace(/^\.+/, "").slice(0, 80).trim() || "article") + ".md";
  }
  // Letters of a title are letters, also when Markdown or HTML would read them as signs.
  function literal(text) { return text.replace(/[\\`*_[\]<>#$~|&=]/g, "\\$&"); }

  function date(published) {
    var day = /^\d{4}-\d\d-\d\d/.exec(published || "");
    if (day) return day[0];
    var other = new Date(published || "");
    return isNaN(other) ? "" : other.toISOString().slice(0, 10);
  }
  function longDate(day) {
    return day && new Date(day + "T12:00:00").toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
  }

  // The front matter is read by people in the Mac preview, so quotes stand only where YAML needs them.
  function frontMatter(fields) {
    var lines = Object.keys(fields).filter(function (k) { return fields[k]; }).map(function (k) {
      var v = fields[k], plain = /^[^\s\-?:,[\]{}#&*!|>'"%@`]/.test(v) && !/: |:$| #/.test(v) && !/^(true|false|null|yes|no|on|off|~|[\d.+-]+)$/i.test(v);
      return k + ": " + (plain || k === "date" ? v : JSON.stringify(v));
    });
    return "---\n" + lines.join("\n") + "\n---\n\n";
  }

  // An article is prose: some sentences that are not links. A front page, a list or a tool is not.
  // Old pages have no paragraphs, only text and line breaks, so runs of words are counted.
  var INLINE = /^(abbr|b|bdi|bdo|cite|code|del|dfn|em|font|i|ins|kbd|mark|q|s|samp|small|span|strong|sub|sup|time|tt|u|var|wbr)$/;
  function isArticle(body) {
    var links = 0, prose = 0, run = "";
    function end() { var n = oneLine(run).length; if (n > 60) prose += n; run = ""; }
    (function walk(node) {
      node.childNodes.forEach(function (child) {
        if (child.nodeType === 3) run += child.data;
        else if (child.localName === "a") links += oneLine(child.textContent).length;
        else if (INLINE.test(child.localName)) walk(child);
        else { end(); walk(child); end(); }
      });
    })(body);
    return prose >= 400 && links < oneLine(body.textContent).length / 2;
  }

  // "What is Ownership? - The Rust Book" on a page with the heading "What Is Ownership?".
  function titleOf(found) {
    var title = oneLine(found.title) || oneLine(document.title) || location.host;
    var heading = [].map.call(document.querySelectorAll("h1, h2"), function (h) { return oneLine(h.textContent); }).find(function (h) {
      return h.length > 3 && title.toLowerCase().indexOf(h.toLowerCase()) === 0 && /^\s+[-|:\u00b7\u2013\u2014]\s/.test(title.slice(h.length));
    });
    return heading || title;
  }

  // A name or a date does not break over two lines, unless it is a long one.
  function whole(text) { return text.length > 32 ? text : text.replace(/ /g, "\u00a0"); }

  // The buttons of the site above the story: "Share Save Print".
  var BUTTONS = /^(?:(?:share|save|print|tweet|email|listen|copy link|(?:\d+ )?comments?|chia s\u1ebb|l\u01b0u|in b\u00e0i|b\u00ecnh lu\u1eadn)[\s|\u00b7,]*)+$/i;

  // A counter, or the clock of the site: the date stands above the title already.
  var COUNT = /^\d{1,5}$/, CLOCK = /^\d{1,2}[/.-]\d{1,2}[/.-]\d{4}[ ,:\d]*(GMT ?[+-]\d+)?$/;

  // What Defuddle's Markdown has and our page does not know, or does not want.
  function tidy(text, title, day) {
    var notes = [];
    text = text.replace(/^\[\^([^\]\s]+)\]: /gm, function (_, id) { notes.push(id); return (notes.length === 1 ? "---\n\n" : "") + notes.length + ". "; });
    if (notes.length) text = text.replace(/```[\s\S]*?```|`[^`\n]*`|\[\^([^\]\s]+)\]/g, function (all, id) { return notes.indexOf(id) < 0 ? all : "<sup>" + (notes.indexOf(id) + 1) + "</sup>"; });
    text = text.replace(/^(advertisement|qu\u1ea3ng c\u00e1o)$/gim, "").replace(/\n{3,}/g, "\n\n").trim();
    var first = /^#{1,6} (.+)\n/.exec(text);
    if (first && oneLine(first[1]).toLowerCase() === title.toLowerCase()) text = text.slice(first[0].length).trim();
    text = text.split("\n\n").filter(function (part, i) { part = part.trim(); return i > 2 || !(BUTTONS.test(part) || COUNT.test(part) || day && CLOCK.test(part)); }).join("\n\n");
    return "# " + literal(title) + "\n\n" + text + "\n";
  }

  // Defuddle makes elements out of text. In the page of the tab a picture among them would load, and
  // run its handler, before any wall of ours stands. So it gets a copy, and a copy has no window.
  // What only the page itself knows is read there: which pictures are small on the screen, what
  // stands in open shadow trees, and the rules for narrow windows.
  function defuddle() {
    var copy = document.cloneNode(true), pictures = copy.querySelectorAll("img, svg");
    document.querySelectorAll("img, svg").forEach(function (e, i) {
      var style = getComputedStyle(e), box = e.getBoundingClientRect();
      ["width", "height"].forEach(function (side) {
        var size = parseInt(style[side]) || box[side];
        if (size > 0 && size < 33) pictures[i].setAttribute(side, Math.max(1, Math.floor(size)));
      });
    });
    var work = new Defuddle(copy, {
      url: location.href, separateMarkdown: true, useAsync: false, includeReplies: false,
      fetch: function () { return Promise.reject(new Error("Spacedown asks no server")); }
    }), inner = work.defuddle;
    ["flattenShadowRoots", "_evaluateMediaQueries"].forEach(function (name) {
      var act = inner[name];
      inner[name] = function (from, to) { return act.call(inner, from === copy ? document : from, to); };
    });
    return work.parse();
  }

  function fromPage() {
    var found = defuddle();
    var body = new DOMParser().parseFromString(found.content || "", "text/html").body, known = [];
    if (!isArticle(body)) return null;
    var sizes = new Map();
    [].forEach.call(document.images, function (img) { if (img.naturalWidth > 1) sizes.set(img.currentSrc, [img.naturalWidth, img.naturalHeight]); });
    // Pictures may come from where the article had them, and from nowhere else.
    body.querySelectorAll("img[src]").forEach(function (img) {
      try { known.push(new URL(img.getAttribute("src"), location.href).href); } catch (e) { /* no address */ }
    });
    var title = titleOf(found), captions = [].map.call(body.querySelectorAll("figcaption"), function (c) { return oneLine(c.textContent); });
    var author = oneLine(found.author).slice(0, 80), site = oneLine(found.site) || location.host.replace(/^www\./, ""), day = date(found.published);
    // An article of Wikipedia has the date of its first draft, years ago.
    if (/(^|\.)wikipedia\.org$/.test(location.host)) day = "";
    var text = tidy(found.contentMarkdown || "", title, day);
    return {
      name: title, text: text, base: location.href, known: known, sizes: sizes, captions: captions,
      by: [site.toLowerCase().indexOf(author.toLowerCase()) < 0 && author, longDate(day), site].filter(Boolean).map(whole).join(" \u00b7 "),
      file: { name: fileName(title), text: frontMatter({ title: title, address: location.href, author: author, date: day }) + text }
    };
  }

  return { isText: isText, isPage: function () { return /^(text\/html|application\/xhtml\+xml)$/.test(document.contentType); }, fromText: fromText, fromPage: fromPage };
})();
