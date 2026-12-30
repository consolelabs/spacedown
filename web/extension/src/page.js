// page.js: our page over the tab. It runs beside the scripts of the site, in a world of its own.
//
// The page stands in a closed shadow tree, in a modal dialog: the styles of the site do not reach
// it, nothing of the site can lie over it, and find in page, the Tab key and paper see our page
// only. The site below is not touched, so going back is taking ours away.
self.spacedown = (function () {
  "use strict";
  var LOOKS = ["ia", "magazine", "eink"];
  var STYLE = SPACEDOWN_STYLE;      // style.js, written by the build
  var now = null;                   // the open page
  var faces = new Map();            // file of a font -> the promise of a FontFace

  try { CSS.registerProperty({ name: "--sd-rem", syntax: "<length>", inherits: true, initialValue: "16px" }); } catch (e) { /* it is known */ }

  function sheet(text) { var s = new CSSStyleSheet(); s.replaceSync(text); return s; }

  // After an update of the extension this page is cut off from background.js, and a message throws.
  function ask(message) { try { return chrome.runtime.sendMessage(message); } catch (e) { return Promise.reject(e); } }
  function tell(message) { ask(message).catch(function () {}); }

  // The engine lives in background.js. document.js talks to it as to a Worker.
  function engine() {
    return {
      postMessage: function (job) {
        var worker = this;
        ask({ render: job }).then(function (page) { if (page) worker.onmessage({ data: page }); else worker.onerror(); }, function () { worker.onerror(); });
      },
      terminate: function () {} // the browser itself ends an engine that hangs
    };
  }

  function same(address, base) {
    try { address = new URL(address); return address.host === new URL(base).host && /^(https?|file):$/.test(address.protocol); } catch (e) { return false; }
  }

  // ---- Fonts ----
  // The policy of the site decides about fonts with an address, so ours come as bytes. Only the
  // parts this text needs are asked for. The answer comes when they are ready.
  function face(f) {
    if (!faces.has(f.file)) faces.set(f.file, ask({ font: f.file }).then(function (part) {
      var bytes = Uint8Array.from(atob(part), function (c) { return c.charCodeAt(0); });
      return new FontFace(f.family, bytes, { style: f.style, weight: f.weight, unicodeRange: f.range }).load();
    }));
    return faces.get(f.file);
  }
  function fonts(open) {
    var text = open.body.textContent, code = open.body.querySelector("code, pre, kbd, samp, tt"), slanted = open.body.querySelector("em, i, cite, dfn, var, address, blockquote");
    return Promise.all(STYLE.fonts.filter(function (f) {
      if (/^KaTeX/.test(f.family)) return open.body.querySelector(".katex");
      if (/Mono/.test(f.family) && !code || f.style === "italic" && !slanted) return false;
      return /Quattro/.test(f.family) && open.look !== "ia" ? /quattro-latin/.test(f.file) : new RegExp("[" + f.letters + "]", "u").test(text);
    }).map(function (f) {
      return face(f).then(function (ready) { if (now === open) { document.fonts.add(ready); open.faces.add(ready); } });
    }));
  }

  // ---- Pictures ----
  // A file on the web may show pictures of other hosts: they get no address of the page, and no
  // cookie. A host that refuses to answer so is asked once more as any site would ask it. What
  // does not come at all leaves its words.
  var refused = new Set(), gone = new Set();
  function other(img, doc) { return doc.web && /^https:/i.test(img.src) && !same(img.src, doc.base); }
  function pictureOnly(e) { return !!e && (e.localName === "img" || e.localName === "a" && !e.textContent.trim() && e.childElementCount === 1 && e.firstElementChild.localName === "img" || e.classList.contains("sd-pic")); }
  function words(img) { (img.closest(".sd-pic") || img).replaceWith(img.alt); }
  function dress(body, doc) {
    // The look sets a passage after a picture as its caption. In an article we know which ones are.
    if (doc.captions) body.querySelectorAll("p + p").forEach(function (p) {
      if (!p.previousElementSibling.textContent.trim() && doc.captions.indexOf(p.textContent.replace(/\s+/g, " ").trim()) < 0) p.classList.add("sd-w-text");
    });
    body.querySelectorAll("img[src]").forEach(function (img) {
      var size = doc.sizes && doc.sizes.get(img.src);
      if (gone.has(img.src)) return words(img);
      if (other(img, doc)) {
        img.referrerPolicy = "no-referrer";
        if (!refused.has(img.src)) img.crossOrigin = "anonymous";
      }
      // The site knew the size already, so the text below does not move when the picture comes.
      // Badges stand in a row: a line break between two pictures is a space.
      var row = pictureOnly(img.parentElement) ? img.parentElement : img, br = row.nextElementSibling;
      if (br && br.localName === "br" && row.nextSibling === br && pictureOnly(br.nextElementSibling)) br.replaceWith(" ");
      if (size && !img.hasAttribute("width")) { img.width = size[0]; img.height = size[1]; }
    });
  }
  function late(e) {
    var img = e.target;
    if (img.localName !== "img" || /^data:/.test(img.src)) return;
    if (img.crossOrigin) {
      // Until the second answer the place stays empty: no broken picture is seen.
      img.style.visibility = "hidden";
      img.addEventListener("load", function () { img.removeAttribute("style"); }, { once: true });
      refused.add(img.src); img.removeAttribute("crossorigin");
    }
    else { gone.add(img.src); words(img); }
  }

  // The page comes when its letters and its first pictures are there, so nothing moves after it.
  // In a tab that is not seen the timers of the browser may take many seconds, so there it comes at
  // once.
  function ready(open) {
    var first = [].slice.call(open.body.querySelectorAll(".sd-slide img[src]"), 0, 4).map(function (img) {
      return img.complete && img.naturalWidth ? 0 : new Promise(function (ok) {
        img.addEventListener("load", ok);
        img.addEventListener("error", function () { if (gone.has(img.src)) ok(); });
      });
    });
    function atMost(ms, work) { return Promise.race([work.catch(function () {}), new Promise(function (ok) { setTimeout(ok, ms); })]); }
    var hidden = new Promise(function (ok) {
      function look() { if (document.hidden) ok(); }
      document.addEventListener("visibilitychange", look); look();
      open.unseen = look;
    });
    return Promise.race([hidden, Promise.all([atMost(600, fonts(open)), atMost(250, Promise.all(first))])]).then(function () { document.removeEventListener("visibilitychange", open.unseen); });
  }

  // ---- Open ----
  function show(doc, look) {
    // A site may have given this name to an element of its own. Made in the page, ours would be one
    // of those, and its code would get the closed tree. So it is made elsewhere and brought here.
    var host = document.adoptNode(new DOMParser().parseFromString("", "text/html").createElement("spacedown-page")), root = host.attachShadow({ mode: "closed" });
    var dialog = document.createElement("dialog"), html = document.createElement("html"), body = document.createElement("body");
    var open = now = { host: host, root: root, dialog: dialog, body: body, look: look, doc: doc, title: document.querySelector("title") && document.title, x: scrollX, y: scrollY, playing: [], faces: new Set(), raising: 0 };

    html.className = "sd-root";
    html.lang = document.documentElement.lang;
    html.dataset.sdAppearance = "system";
    dialog.setAttribute("closedby", "none"); // Esc closes the three dots, not the page
    dialog.tabIndex = -1;
    body.append.apply(body, new DOMParser().parseFromString(STYLE.shell, "text/html").body.childNodes);
    html.append(body); dialog.append(html); root.append(dialog);
    root.adoptedStyleSheets = [sheet(STYLE.page), sheet(STYLE.around)];
    // First the styles around our page: until they are there, the site could hide it.
    var dressed = Promise.race([ask({ around: "on" }).catch(function () {}), new Promise(function (ok) { setTimeout(ok, 1000); })]);

    function $(selector) { return body.querySelector(selector); }
    function each(selector, act) { body.querySelectorAll(selector).forEach(act); }
    function view(name) { html.dataset.view = name; }
    function say(title, line, moving) {
      $(".sd-w-say h1").textContent = title; $(".sd-w-say p").textContent = line;
      $(".sd-w-say").classList.toggle("sd-w-moving", !!moving);
      view("say"); up();
    }
    function up() {
      if (open.up) return;
      open.up = true;
      dressed.then(function () { if (now === open) stand(); });
    }
    // All in one step of the browser: there is no picture of it half done.
    function stand() {
      open.watch.observe(document.documentElement, { childList: true });
      document.documentElement.append(host);
      // One scrollbar, not two.
      open.overflow = [document.documentElement.style.getPropertyValue("overflow"), document.documentElement.style.getPropertyPriority("overflow")];
      document.documentElement.style.setProperty("overflow", "hidden", "important");
      // The site took us out at once: open.watch gives its page back.
      if (!host.isConnected) return;
      dialog.showModal();
      dialog.focus({ preventScroll: true });
      html.style.setProperty("--sd-bar", dialog.offsetWidth - dialog.clientWidth + "px");
      document.addEventListener("toggle", open.above, true);
      document.querySelectorAll("video, audio").forEach(function (m) { if (!m.paused) { m.pause(); open.playing.push(m); } });
    }
    // The site took us out of its page: give it back whole.
    open.watch = new MutationObserver(function () { if (!host.isConnected) back(); });
    // A dialog or popover of the site opened above ours: ours goes on top again. The event of the
    // closing comes later, and a site may open two before the first one is here: they are counted.
    open.above = function (e) {
      if (e.newState !== "open" || e.target === host) return;
      var at = dialog.scrollTop;
      open.raising++; dialog.close(); dialog.showModal(); dialog.focus({ preventScroll: true });
      dialog.scrollTop = at;
    };
    function setLook(to) {
      open.look = html.dataset.sdTheme = to;
      each(".sd-w-look", function (b) { b.setAttribute("aria-pressed", b.dataset.to === to); });
    }

    var page = open.page = SpacedownDocument($(".sd-w-end"), {
      root: root, scroller: dialog, html: html, engine: engine, css: SpacedownScope,
      wall: function (parsed) {
        var clean = SpacedownWall(parsed, function (address) { return same(address, doc.base) || (doc.known || []).indexOf(address) >= 0 || !!doc.web && new RegExp(doc.web).test(address); });
        dress(clean, doc);
        return clean;
      },
      waiting: function () { say(doc.name, "Opening.", true); },
      shown: function (d, title) {
        $(".sd-w-by").textContent = doc.by;
        ready(open).then(function () {
          if (now !== open) return;
          view("page"); up();
          if (SpacedownArticle.isText()) document.title = title;
        });
      },
      failed: function (d, why) {
        say(doc.name + ({ slow: " takes very long to open.", large: " is too large to show." }[why] || " cannot be opened now."), "");
      }
    });
    setLook(look);

    // ---- The three dots ----
    // The row opens beside them, so nothing new lies under the pointer: a click that was meant for
    // the dots chooses nothing.
    var nav = $(".sd-w-nav"), dots = $(".sd-w-dots");
    function tools(on) {
      var inside = nav.contains(root.activeElement);
      if (nav.hasAttribute("data-open") === on) return;
      nav.toggleAttribute("data-open", on);
      dots.setAttribute("aria-expanded", on);
      if (inside) (on ? $('.sd-w-look[data-to="' + open.look + '"]') : dots).focus({ preventScroll: true });
    }
    dots.onclick = function (e) { dots.focus({ preventScroll: true }); tools(e.pointerType === "mouse" || !nav.hasAttribute("data-open")); };
    nav.onpointerenter = function (e) { if (e.pointerType === "mouse") tools(true); };
    nav.onpointerleave = function (e) { if (e.pointerType === "mouse") tools(false); };
    nav.addEventListener("focusout", function (e) { if (e.relatedTarget && !nav.contains(e.relatedTarget)) tools(false); });
    root.addEventListener("pointerdown", function (e) { if (!nav.contains(e.target)) tools(false); });
    root.addEventListener("keydown", function (e) {
      if (e.key === "Escape") tools(false);
      // "Select all" of the browser finds nothing in a dialog of a shadow tree.
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "a") {
        var parts = body.querySelectorAll(".sd-slide"), end = parts[parts.length - 1];
        if (!end) return;
        e.preventDefault();
        // The one of our tree: that of the window would tell the site which elements these are.
        root.getSelection().setBaseAndExtent(parts[0], 0, end, end.childNodes.length);
      }
    });
    root.addEventListener("click", function (e) {
      if (!e.isTrusted) return; // no person
      var act = e.target.closest("[data-do]"), to = e.target.closest(".sd-w-look"), link = e.target.closest("a[href]"), href = link && link.getAttribute("href");
      if (act && act.dataset.do === "save") save(doc.file);
      else if (act) back();
      else if (to && to.dataset.to !== open.look) {
        page.keepPlace(function () { setLook(to.dataset.to); });
        page.again(); fonts(open);
        try { chrome.storage.local.set({ look: open.look }); } catch (e) { /* cut off: the look holds here */ }
      } else if (link && href[0] === "#") { e.preventDefault(); page.jump(href); }
      else if (link && shut() && /^https?:/i.test(href)) { e.preventDefault(); tell({ link: href }); }
    });
    dialog.addEventListener("cancel", function (e) { e.preventDefault(); });
    dialog.addEventListener("close", function () { if (open.raising) open.raising--; else if (now === open) back(); });
    root.addEventListener("error", late, true);
    // What the person does here is not for the site: no shortcut of it, no word added to a copy.
    ["keydown", "keypress", "keyup", "copy", "cut", "paste", "click", "auxclick", "contextmenu", "selectstart"].forEach(function (type) {
      host.addEventListener(type, function (e) { e.stopPropagation(); });
    });

    // The letters every page needs are asked for now, not after the engine.
    STYLE.fonts.filter(function (f) { return /quattro-latin\./.test(f.file); }).forEach(face);
    page.open(doc);
  }

  // ---- Back to the site, at the same place ----
  function back() {
    var open = now, style = document.documentElement.style;
    if (!open) return;
    now = null;
    open.page.close();
    open.watch.disconnect();
    document.removeEventListener("toggle", open.above, true);
    tell({ around: "off" });
    if (open.overflow) {
      if (open.overflow[0]) style.setProperty("overflow", open.overflow[0], open.overflow[1]); else style.removeProperty("overflow");
      if (!style.length && !document.documentElement.getAttribute("style")) document.documentElement.removeAttribute("style");
    }
    if (open.dialog.open) open.dialog.close();
    open.host.remove();
    open.faces.forEach(function (face) { document.fonts.delete(face); });
    if (SpacedownArticle.isText()) { if (open.title === null) document.querySelectorAll("title").forEach(function (t) { t.remove(); }); else document.title = open.title; }
    if (scrollX !== open.x || scrollY !== open.y) scrollTo({ left: open.x, top: open.y, behavior: "instant" });
    open.playing.forEach(function (m) { m.play().catch(function () { /* the site said no */ }); });
  }
  // A step in the history of the site brings another page of it: ours is out of date.
  addEventListener("popstate", back);

  // ---- Save as .md ----
  // GitHub shows a raw file in a sandbox, where a page may neither save a file nor open a tab.
  function shut() { return self.origin === "null" && location.protocol !== "file:"; }
  function save(file) {
    if (shut()) return tell({ save: file });
    var link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([file.text], { type: "text/markdown" }));
    link.download = file.name;
    link.click();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 60000);
  }

  function open(doc) {
    if (!doc) return "nothing";
    return chrome.storage.local.get("look").then(function (stored) {
      show(doc, LOOKS.indexOf(stored.look) >= 0 ? stored.look : LOOKS[0]);
      return "open";
    });
  }
  var first = true, last = -1e9;
  return {
    // One press. "article" asks background.js for Defuddle, and to press once more (`more`).
    press: function (more) {
      // A double click is one press, and a page on its way is not sent back before it was seen.
      var again = !more && performance.now() - last < 350;
      last = performance.now();
      if (again || now && !now.overflow) return "wait";
      if (now) { back(); return "back"; }
      // A page that the extension opened before its update. Taken out, it cleans up after itself.
      var old = first && document.querySelector("html > spacedown-page");
      first = false;
      if (old) { old.remove(); return "back"; }
      if (SpacedownArticle.isText()) return open(SpacedownArticle.fromText());
      if (!SpacedownArticle.isPage()) return "nothing";
      return Object.hasOwn(self, "Defuddle") ? open(SpacedownArticle.fromPage()) : "article";
    }
  };
})();
self.spacedown.press();
