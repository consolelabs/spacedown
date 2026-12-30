// document.js: the open document. It takes text and gives a page, and knows nothing of what stands
// around it, so another host (a browser extension) can use it as it is:
//
//   var page = SpacedownDocument(end, { waiting(doc), shown(doc, title), failed(doc, why) });
//   page.open({ name, text, pictures, base })
//
// end        the element of the body that the document goes before
// pictures   { "bay.jpg": File }, found by name whatever folder the document writes
// base       the address of the document, or nothing for a file of the reader. With it, a picture or
//            a link beside the document gets its full address; the policy of the host decides whether
//            the picture may load. Without it, a picture is a box and a link is plain words.
// waiting    after 0.4 s of work.   failed   why is "slow" (stopped after 20 s), "large" or "engine".
// known      addresses on other hosts that a document with a base may take pictures from
//
// web        a pattern: a document with a base may take pictures from every address that fits it
//
// The page is the window, unless the host says more (web/extension/src/page.js):
//   root, scroller, html   the tree the page stands in, what scrolls it, the element with the look
//   engine()               something like a Worker with worker.js in it
//   css(text)              the styles of the engine, made to fit that tree
//   wall(body, doc)        a last look at the page before it is shown; gives the body to show
window.SpacedownDocument = function (end, host) {
  "use strict";
  var PATIENCE = 20000;   // ms for the engine
  // The tools of the Mac preview are off here.
  var SETTINGS = { topLine: false, outlineInPreview: false, markChanges: false, tableBars: false, explainWords: false, fitWindow: false, resumeReading: false };

  var root = host.root || document, scroller = host.scroller || document.scrollingElement, html = host.html || document.documentElement;
  // Attributes that would reach a control of ours.
  var OURS = ["for", "form", "popovertarget", "commandfor", "data-do", "data-to"];

  var worker = null, busy = false, job = 0, waiting, giveUp;
  var now = null;            // the open document
  var standing = null;       // the one whose elements stand in the page: another one may still be on its way
  var blocks = [];           // its elements, children of the body
  var addresses = new Map(); // File -> blob address, for the pictures of the open document
  var addressesOf = null;    // the document they belong to
  var sheet = new CSSStyleSheet();
  root.adoptedStyleSheets.push(sheet);

  var policy = window.trustedTypes && !host.engine ? trustedTypes.createPolicy("sd", {
    createHTML: function (s) { return s; },
    createScriptURL: function (s) { return s === "./sw.js" ? "./sw.js" : "worker.js"; }
  }) : null;

  // "a/B%20c.png?x" is "b c.png". worker.js has the same function: the two share no scope.
  function fileName(address) {
    var name = address.split(/[?#]/)[0];
    try { name = decodeURIComponent(name); } catch (e) { /* a stray % stays as it is */ }
    return plain(name.slice(name.lastIndexOf("/") + 1));
  }
  function plain(name) { return name.normalize("NFC").toLowerCase(); }

  // ---- The engine ----
  function engine() {
    if (!worker) worker = host.engine ? host.engine() : new Worker(policy ? policy.createScriptURL("") : "worker.js");
    return worker;
  }
  function stop() {
    job++;
    clearTimeout(waiting); clearTimeout(giveUp);
    if (busy) { worker.terminate(); worker = null; busy = false; }
  }
  // stay: the same document again, with a new picture or look. The page stands still meanwhile.
  function render(doc, stay, again) {
    stop();
    engine(); busy = true; now = doc;
    if (!stay || doc !== standing) waiting = setTimeout(function () { host.waiting(doc); }, 400);
    // A file that keeps the engine busy is stopped. The page itself never waits for it.
    giveUp = setTimeout(function () {
      stop(); now = null;
      host.failed(doc, "slow");
    }, PATIENCE);
    worker.onmessage = function (message) {
      if (message.data.id !== job) return; // the answer to an older question
      clearTimeout(waiting); clearTimeout(giveUp); busy = false;
      if (message.data.large) { now = null; return host.failed(doc, "large"); }
      show(message.data, doc, stay);
    };
    worker.onerror = function (e) {
      // The browser may still report the end of an engine that was stopped. That is not this one.
      if (this !== worker) { if (e) e.preventDefault(); return; }
      stop(); // the engine did not arrive: once more, quietly
      if (!again) return render(doc, stay, true);
      now = null;
      host.failed(doc, "engine");
    };
    worker.postMessage({ id: job, text: doc.text, base: doc.base || "", known: doc.known || [], web: doc.web || "", pictures: Object.keys(doc.pictures), settings: Object.assign({ theme: html.dataset.sdTheme, appearance: html.dataset.sdAppearance || "system" }, SETTINGS) });
  }

  // ---- The document ----
  function show(page, doc, stay) {
    var fresh = build(page, doc), heading;
    if (stay && doc === standing && sameShape(fresh.blocks)) {
      var changed = false;
      keepPlace(function () { sheet.replaceSync(fresh.css); changed = exchange(fresh.blocks); }, true);
      if (host.kept) host.kept(changed);
      return;
    }
    clear();
    blocks = fresh.blocks; standing = doc;
    sheet.replaceSync(fresh.css);
    blocks.forEach(function (b) { heading = heading || b.querySelector("h1, h2, h3, h4, h5, h6"); });
    end.before(fresh.all);
    host.shown(doc, (heading && heading.textContent.trim().slice(0, 80)) || doc.name);
  }

  // Nothing of a closed document stays, also not its styles.
  function clear() {
    blocks.forEach(function (b) { b.remove(); });
    blocks = []; standing = null;
    sheet.replaceSync("");
  }

  // Only what differs is changed, so pictures do not flicker and nothing jumps.
  function sameShape(fresh) {
    return fresh.length === blocks.length && fresh.every(function (b, i) { return b.childElementCount === blocks[i].childElementCount; });
  }
  function exchange(fresh) {
    var changed = false;
    fresh.forEach(function (b, i) {
      [].slice.call(b.children).forEach(function (child, k) {
        var old = blocks[i].children[k];
        if (!old.isEqualNode(child)) { old.replaceWith(child); changed = true; }
      });
    });
    return changed;
  }

  function build(page, doc) {
    // This HTML has been through SD.sanitize, in the worker.
    var body = new DOMParser().parseFromString(policy ? policy.createHTML(page.body) : page.body, "text/html").body;
    // The engine starts the page with a style of its own. No other one passes the cleaning.
    var first = body.firstElementChild, css = page.css, all = document.createDocumentFragment();
    if (first && first.localName === "style") { css = first.textContent + "\n" + css; first.remove(); }
    if (host.css) css = host.css(css);
    // A second wall: the policy cannot stop a page that sends the reader away.
    body.querySelectorAll("script, style, meta, base, link, form, iframe, frame, frameset, object, embed, template, portal, fencedframe").forEach(function (e) { e.remove(); });
    // A third one: no part of a document has the name of a part of ours, however it got through.
    body.querySelectorAll("*").forEach(function (e) {
      var names = (e.getAttribute("class") || "").split(/\s+/), free = names.filter(function (c) { return !/^sd-w-/i.test(c) || c === "sd-w-plain"; });
      if (free.length < names.length) e.setAttribute("class", free.join(" "));
      if (/^\s*sd-/i.test(e.id)) e.removeAttribute("id");
      OURS.forEach(function (a) { e.removeAttribute(a); });
    });
    setPictures(body, doc);
    setLinks(body, doc.base);
    if (host.wall) body = host.wall(body, doc);
    // The policy allows no style in HTML. Formulas need theirs, so a script of ours sets it.
    var styled = [].map.call(body.querySelectorAll("[style]"), function (e) {
      var style = e.getAttribute("style");
      e.removeAttribute("style");
      return [e, style];
    });
    // A document can close our section. Its loose words get an element, so they are hidden and
    // removed like the rest.
    while (body.firstChild) {
      var part = body.firstChild;
      if (part.nodeType !== 1) {
        var p = document.createElement("p");
        p.textContent = part.nodeType === 3 ? part.data : "";
        part.remove();
        if (!p.textContent.trim()) continue;
        part = p;
      }
      all.append(part);
    }
    styled.forEach(function (pair) { pair[0].style.cssText = pair[1]; });
    return { css: css, all: all, blocks: [].slice.call(all.children) };
  }

  function setPictures(body, doc) {
    if (doc !== addressesOf) {
      addresses.forEach(function (address) { URL.revokeObjectURL(address); });
      addresses.clear();
      addressesOf = doc;
    }
    body.querySelectorAll("img").forEach(function (img) {
      var src = img.getAttribute("src") || "", name = fileName(src);
      if (/^data:/i.test(src)) return;
      if (!Object.prototype.hasOwnProperty.call(doc.pictures, name)) {
        // A picture without an address of its own would ask for the document once more.
        var full = doc.base && beside(src, doc.base);
        if (full && full.split("#")[0] !== doc.base.split("#")[0]) img.src = full; else img.removeAttribute("src");
        return;
      }
      var file = doc.pictures[name];
      if (!addresses.has(file)) addresses.set(file, URL.createObjectURL(file));
      img.setAttribute("src", addresses.get(file));
    });
    // The words of this box are for the Mac, where a picture lies in a folder.
    body.querySelectorAll(".sd-gone").forEach(function (box) {
      var name = box.querySelector("b"), step = name && name.nextElementSibling;
      if (!step || !/ is not here yet$/.test(name.textContent)) return;
      name.textContent = name.textContent.replace(/ is not here yet$/, "");
      step.replaceChildren("This picture lies beside your file. ", words("mouse", "Drop it here too."), words("touch", "Tap to add it."));
      box.classList.add("sd-w-add");
      box.tabIndex = 0;
      box.setAttribute("role", "button");
    });
  }
  function words(device, text) {
    var i = document.createElement("i");
    i.className = "sd-w-" + device; i.textContent = text;
    return i;
  }

  function setLinks(body, base) {
    body.querySelectorAll("a[href]").forEach(function (a) {
      var href = a.getAttribute("href");
      if (base && !/^(#|[a-z][a-z0-9+.-]*:)/i.test(href)) a.href = href = beside(href, base);
      if (/^https?:/i.test(href)) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
      else if (!/^(#|mailto:|tel:)/i.test(href) && !(/^file:/i.test(base) && /^file:/i.test(href))) a.removeAttribute("href"); // a file beside this one: words only
    });
  }
  function beside(address, base) {
    try { return new URL(address, base).href; } catch (e) { return ""; }
  }
  // A link inside the document moves the page. It does not go into the address of the page, which
  // would then hold words of the document.
  function jump(href) {
    var id = href.slice(1);
    try { id = decodeURIComponent(id); } catch (e) { /* as it is written */ }
    var to = id && (root.getElementById(id) || heading(id));
    if (!to || !blocks.some(function (b) { return b.contains(to); })) return;
    to.scrollIntoView({ behavior: isEink() ? "instant" : "auto" });
    if (!to.hasAttribute("tabindex")) to.tabIndex = -1;
    to.focus({ preventScroll: true });
  }
  function isEink() { return html.dataset.sdTheme === "eink" || html.dataset.sdTheme === "eink-paper"; }

  // The engine gives headings no id. Their names are those of GitHub: "The end!" is "the-end", and
  // the second one of that name is "the-end-1".
  function heading(id) {
    var seen = {}, all = [];
    blocks.forEach(function (b) { all.push.apply(all, b.querySelectorAll("h1, h2, h3, h4, h5, h6")); });
    return all.find(function (h) {
      var name = h.textContent.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, "").replace(/ /g, "-");
      var again = seen["$" + name] = (seen["$" + name] || 0) + 1;
      return (again > 1 ? name + "-" + (again - 1) : name) === id.toLowerCase();
    });
  }

  // ---- Place ----
  // The passage at the top of the window stays there while the page around it changes.
  function keepPlace(change, quiet) {
    var held = null, y, block, child;
    for (y = 4; !held && scroller.scrollTop > 40 && y < innerHeight; y += 12) {
      held = root.elementFromPoint(innerWidth / 2, y);
      held = held && held.closest("h1, h2, h3, h4, p, li, pre, tr");
      block = blocks.findIndex(function (b) { return b.contains(held); });
      if (block < 0) held = null;
    }
    if (!held) return change();
    y = held.getBoundingClientRect().top;
    child = [].findIndex.call(blocks[block].children, function (c) { return c.contains(held); });
    change();
    if (!held.isConnected) { held = blocks[block].children[child]; }
    if (held) scroller.scrollTop += held.getBoundingClientRect().top - y;
    if (!quiet && host.kept) host.kept(false);
  }

  return {
    open: function (doc) { doc.pictures = doc.pictures || {}; render(doc, false); },
    // The same document again: for another look, or for files that belong to it.
    again: function () { if (now) render(now, true); },
    add: function (files) { files.forEach(function (f) { now.pictures[plain(f.name)] = f; }); render(now, true); },
    current: function () { return now; },
    busy: function () { return busy; },
    // Off the page. current() stays, so it can be opened again.
    close: function () { stop(); clear(); },
    start: engine, keepPlace: keepPlace, jump: jump,
    blocks: function () { return blocks.slice(); },
    swUrl: function () { return policy ? policy.createScriptURL("./sw.js") : "./sw.js"; }
  };
};
