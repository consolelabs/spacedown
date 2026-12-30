// page.js: our page over the tab. It runs beside the scripts of the site, in a world of its own.
//
// The page stands in a closed shadow tree, in a modal dialog: the styles of the site do not reach
// it, nothing of the site can lie over it, and find in page, the Tab key and paper see our page
// only. The site below is not touched, so going back is taking ours away.
self.spacedown = (function () {
  "use strict";
  var LOOKS = ["ia", "magazine", "eink-paper", "eink"];
  var APPEARANCES = ["system", "light", "dark"];
  var APPEAR_LABELS = { system: "System", light: "Light", dark: "Dark" };
  var SIZE_MIN = 14, SIZE_MAX = 24, SIZE_STEP = 2, SIZE_DEFAULT = 18;
  var WPM = 230;
  var INTERACTIVE = "a, button, input, textarea, select, label, summary, img, picture, svg, pre, table, .sd-w-nav, .sd-w-toc, .sd-w-strip, .sd-w-end, .sd-w-add, .sd-pic";
  var STYLE = SPACEDOWN_STYLE;      // style.js, written by the build
  var now = null;                   // the open page
  var faces = new Map();            // file of a font -> the promise of a FontFace

  try { CSS.registerProperty({ name: "--sd-rem", syntax: "<length>", inherits: true, initialValue: "16px" }); } catch (e) { /* it is known */ }

  function sheet(text) { var s = new CSSStyleSheet(); s.replaceSync(text); return s; }
  function isEditable(target) {
    return !!(target && target.closest && target.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']"));
  }
  function isIOSWebKit() {
    var nav = typeof navigator !== "undefined" ? navigator : null;
    if (!nav) return false;
    var ua = nav.userAgent || "";
    return /iPad|iPhone|iPod/i.test(ua) || (nav.platform === "MacIntel" && nav.maxTouchPoints > 1);
  }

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
      return /Quattro/.test(f.family) && open.look === "magazine" ? /quattro-latin/.test(f.file) : new RegExp("[" + f.letters + "]", "u").test(text);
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

  // ---- WebKit-safe selection helpers ----
  function getTreeSelection(root) {
    if (root && typeof root.getSelection === "function") {
      try { return root.getSelection(); } catch (e) { /* fallback to window */ }
    }
    return typeof window !== "undefined" && typeof window.getSelection === "function" ? window.getSelection() : null;
  }
  function selectAll(root, parts) {
    var end = parts[parts.length - 1];
    if (!end) return;
    var sel = root && typeof root.getSelection === "function" ? root.getSelection() : null;
    if (sel && typeof sel.setBaseAndExtent === "function") {
      sel.setBaseAndExtent(parts[0], 0, end, end.childNodes.length);
      return;
    }
    var winSel = typeof window !== "undefined" && typeof window.getSelection === "function" ? window.getSelection() : null;
    if (!winSel) return;
    if (typeof winSel.setBaseAndExtent === "function") {
      try { winSel.setBaseAndExtent(parts[0], 0, end, end.childNodes.length); return; } catch (e) { /* fall back to Range */ }
    }
    if (typeof document !== "undefined" && typeof document.createRange === "function") {
      try {
        var range = document.createRange();
        range.setStart(parts[0], 0);
        range.setEnd(end, end.childNodes.length);
        winSel.removeAllRanges();
        winSel.addRange(range);
      } catch (e) { /* closed tree range unavailable */ }
    }
  }
  function hasSelection(root) {
    var sel = getTreeSelection(root);
    if (!sel) return false;
    if (typeof sel.getComposedRanges === "function") {
      try {
        var ranges = sel.getComposedRanges({ shadowRoots: [root] });
        if (ranges && ranges.length && !ranges[0].collapsed) return true;
      } catch (e) { /* unsupported options */ }
    }
    return !sel.isCollapsed && !!String(sel.toString ? sel.toString() : "").trim();
  }

  // ---- Open ----
  function show(doc, prefs) {
    // A site may have given this name to an element of its own. Made in the page, ours would be one
    // of those, and its code would get the closed tree. So it is made elsewhere and brought here.
    var host = document.adoptNode(new DOMParser().parseFromString("", "text/html").createElement("spacedown-page")), root = host.attachShadow({ mode: "closed" });
    var dialog = document.createElement("dialog"), html = document.createElement("html"), body = document.createElement("body");
    var open = now = {
      host: host, root: root, dialog: dialog, body: body,
      look: prefs.look, appearance: prefs.appearance, size: prefs.size,
      doc: doc, title: document.querySelector("title") && document.title,
      x: scrollX, y: scrollY, playing: [], faces: new Set(), raising: 0,
      totalWords: 0, tocHeadings: [], activeHeadingIdx: -1,
      progressFrame: 0, openedAtScroll: 0, openedTime: -1e9, downX: 0, downY: 0,
      flashTimer: 0
    };

    html.className = "sd-root";
    html.lang = document.documentElement.lang;
    html.dataset.sdAppearance = prefs.appearance;
    html.dataset.sdSize = String(prefs.size);
    dialog.setAttribute("closedby", "none"); // Esc closes TOC/capsule, not the page
    dialog.tabIndex = -1;
    body.append.apply(body, new DOMParser().parseFromString(STYLE.shell, "text/html").body.childNodes);
    html.append(body); dialog.append(html); root.append(dialog);
    root.adoptedStyleSheets = [sheet(STYLE.page), sheet(STYLE.around)];
    // First the styles around our page: until they are there, the site could hide it.
    var dressed = Promise.race([ask({ around: "on" }).catch(function () {}), new Promise(function (ok) { setTimeout(ok, 1000); })]);

    function $(selector) { return body.querySelector(selector); }
    function each(selector, act) { body.querySelectorAll(selector).forEach(act); }
    function isEink() { return open.look === "eink" || open.look === "eink-paper"; }
    function view(name) { html.dataset.view = name; }
    function say(title, line, moving) {
      tools(false);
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

    function syncControls() {
      each(".sd-w-look", function (b) { b.setAttribute("aria-pressed", b.dataset.to === open.look); });
      var appearBtn = $(".sd-w-appear");
      if (appearBtn) {
        appearBtn.textContent = APPEAR_LABELS[open.appearance] || "System";
        appearBtn.setAttribute("aria-label", "Appearance: " + appearBtn.textContent);
      }
      var smaller = $('.sd-w-size[data-do="smaller"]'), larger = $('.sd-w-size[data-do="larger"]');
      if (smaller) smaller.disabled = open.size <= SIZE_MIN;
      if (larger) larger.disabled = open.size >= SIZE_MAX;
    }
    function setLook(to) { open.look = html.dataset.sdTheme = to; syncControls(); }
    function setAppearance(to) { open.appearance = html.dataset.sdAppearance = to; syncControls(); }
    function setSize(to) { open.size = to; html.dataset.sdSize = String(to); syncControls(); }

    function flashStrip(text) {
      var secEl = $(".sd-w-sec"), sepEl = $(".sd-w-sec-sep");
      if (!secEl || !sepEl) return;
      clearTimeout(open.flashTimer);
      secEl.textContent = text;
      secEl.hidden = false;
      sepEl.hidden = false;
      open.flashTimer = setTimeout(function () { updateProgress(); }, 2000);
    }

    function refreshDoc() {
      var blocks = page.blocks ? page.blocks() : [];
      var wordsCount = 0;
      open.tocHeadings = [];
      blocks.forEach(function (b) {
        var text = (b.textContent || "").trim();
        if (text) wordsCount += text.split(/\s+/).length;
        b.querySelectorAll("h1, h2, h3").forEach(function (h) {
          var label = (h.textContent || "").replace(/\s+/g, " ").trim();
          if (label) open.tocHeadings.push({ el: h, level: Number(h.localName.slice(1)), text: label });
        });
      });
      open.totalWords = wordsCount;
      open.activeHeadingIdx = -1;
      buildToc();
      updateProgress();
    }

    function buildToc() {
      var box = $(".sd-w-toc");
      if (!box) return;
      box.textContent = "";
      if (!open.tocHeadings.length) {
        var none = document.createElement("p");
        none.className = "sd-w-toc-empty";
        none.textContent = "No headings";
        box.append(none);
        return;
      }
      var list = document.createElement("ul");
      list.className = "sd-w-toc-list";
      open.tocHeadings.forEach(function (item, idx) {
        var li = document.createElement("li");
        li.className = "sd-w-toc-l" + item.level;
        var b = document.createElement("button");
        b.type = "button";
        b.className = "sd-w-toc-item";
        b.dataset.do = "jump";
        b.dataset.to = String(idx);
        b.textContent = item.text;
        li.append(b);
        list.append(li);
      });
      box.append(list);
    }

    function updateProgress() {
      if (html.dataset.view !== "page") return;
      var maxScroll = Math.max(0, dialog.scrollHeight - dialog.clientHeight);
      var top = Math.max(0, dialog.scrollTop);
      var ratio = maxScroll > 0 ? Math.min(1, top / maxScroll) : 1;
      var pct = Math.round(ratio * 100);
      var remainingWords = Math.round(open.totalWords * (1 - ratio));
      var mins = remainingWords <= 0 ? 0 : Math.max(1, Math.ceil(remainingWords / WPM));
      var pctEl = $(".sd-w-pct"), etaEl = $(".sd-w-eta"), secEl = $(".sd-w-sec"), sepEl = $(".sd-w-sec-sep");
      if (pctEl) pctEl.textContent = pct + "%";
      if (etaEl) etaEl.textContent = mins + " min";
      var idx = open.tocHeadings.length ? 0 : -1;
      for (var i = 0; i < open.tocHeadings.length; i++) {
        if (open.tocHeadings[i].el.getBoundingClientRect().top <= 80) idx = i;
        else break;
      }
      if (secEl && sepEl) {
        if (idx >= 0) {
          secEl.textContent = open.tocHeadings[idx].text;
          secEl.hidden = false;
          sepEl.hidden = false;
        } else {
          secEl.textContent = "";
          secEl.hidden = true;
          sepEl.hidden = true;
        }
      }
      if (idx !== open.activeHeadingIdx) {
        open.activeHeadingIdx = idx;
        each(".sd-w-toc-item", function (b) {
          if (Number(b.dataset.to) === idx) b.setAttribute("aria-current", "true");
          else b.removeAttribute("aria-current");
        });
      }
    }

    function scheduleProgress() {
      if (open.progressFrame) return;
      open.progressFrame = requestAnimationFrame(function () {
        open.progressFrame = 0;
        updateProgress();
      });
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
          tools(false);
          view("page"); up();
          refreshDoc();
          if (SpacedownArticle.isText()) document.title = title;
        });
      },
      failed: function (d, why) {
        say(doc.name + ({ slow: " takes very long to open.", large: " is too large to show." }[why] || " cannot be opened now."), "");
      },
      kept: function (changed) {
        open.openedAtScroll = dialog.scrollTop;
        open.openedTime = performance.now();
        if (changed) refreshDoc();
        else updateProgress();
      }
    });
    setLook(prefs.look);

    // ---- Option C floating capsule and TOC ----
    var nav = $(".sd-w-nav"), strip = $(".sd-w-strip"), tocEl = $(".sd-w-toc");
    function toc(on) {
      var btn = $(".sd-w-toc-btn");
      if (!tocEl || !btn || tocEl.hidden === !on) return;
      tocEl.hidden = !on;
      btn.setAttribute("aria-expanded", String(on));
      if (on) {
        var active = tocEl.querySelector('.sd-w-toc-item[aria-current="true"]');
        if (active) active.scrollIntoView({ behavior: "instant", block: "nearest" });
      }
    }
    function tools(on) {
      if (!nav || !strip) return;
      if (!on) toc(false);
      if (nav.hasAttribute("data-open") === on) return;
      nav.toggleAttribute("data-open", on);
      strip.setAttribute("aria-expanded", String(on));
      if (on) {
        open.openedAtScroll = dialog.scrollTop;
        open.openedTime = performance.now();
      }
    }
    function changeLook(to) {
      if (LOOKS.indexOf(to) < 0 || to === open.look) return;
      page.keepPlace(function () { setLook(to); });
      open.openedAtScroll = dialog.scrollTop;
      page.again(); fonts(open);
      try { chrome.storage.local.set({ look: open.look }); } catch (e) { /* cut off: the look holds here */ }
    }
    function changeAppearance() {
      var next = APPEARANCES[(APPEARANCES.indexOf(open.appearance) + 1) % APPEARANCES.length];
      setAppearance(next);
      page.again();
      try { chrome.storage.local.set({ appearance: open.appearance }); } catch (e) { /* cut off */ }
    }
    function changeSize(delta) {
      var next = Math.min(SIZE_MAX, Math.max(SIZE_MIN, open.size + delta));
      if (next === open.size) return;
      page.keepPlace(function () { setSize(next); });
      open.openedAtScroll = dialog.scrollTop;
      try { chrome.storage.local.set({ size: open.size }); } catch (e) { /* cut off */ }
      updateProgress();
    }
    function jumpHeading(idx) {
      var item = open.tocHeadings[idx];
      if (!item || !item.el) return;
      item.el.scrollIntoView({ behavior: isEink() ? "instant" : "auto", block: "start" });
      if (!item.el.hasAttribute("tabindex")) item.el.tabIndex = -1;
      item.el.focus({ preventScroll: true });
      toc(false);
      tools(false);
      updateProgress();
    }

    dialog.addEventListener("scroll", function () {
      scheduleProgress();
      if (nav.hasAttribute("data-open") && performance.now() - open.openedTime > 150) {
        if (Math.abs(dialog.scrollTop - open.openedAtScroll) > 12) tools(false);
      }
    }, { passive: true });
    open.onResize = scheduleProgress;
    addEventListener("resize", open.onResize, { passive: true });
    root.addEventListener("pointerdown", function (e) { open.downX = e.clientX; open.downY = e.clientY; }, true);
    root.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        if (tocEl && !tocEl.hidden) {
          toc(false);
          var tocBtn = $(".sd-w-toc-btn");
          if (tocBtn) tocBtn.focus({ preventScroll: true });
        } else if (nav.hasAttribute("data-open")) {
          tools(false);
          strip.focus({ preventScroll: true });
        }
        return;
      }
      // "Select all" of the browser finds nothing in a dialog of a shadow tree.
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "a") {
        var parts = body.querySelectorAll(".sd-slide");
        if (!parts.length) return;
        e.preventDefault();
        selectAll(root, parts);
        return;
      }
      if (html.dataset.view !== "page" || e.metaKey || e.ctrlKey || e.altKey || isEditable(e.target)) return;
      var step = Math.max(120, Math.round(innerHeight * 0.25));
      if (e.key === "j") { e.preventDefault(); dialog.scrollBy({ top: step, behavior: isEink() ? "instant" : "auto" }); }
      else if (e.key === "k") { e.preventDefault(); dialog.scrollBy({ top: -step, behavior: isEink() ? "instant" : "auto" }); }
      else if (e.key === "t") { e.preventDefault(); changeLook(LOOKS[(LOOKS.indexOf(open.look) + 1) % LOOKS.length]); }
      else if (e.key === "[" || e.key === "o") {
        e.preventDefault();
        if (!nav.hasAttribute("data-open")) tools(true);
        toc(tocEl.hidden);
      }
    });
    root.addEventListener("click", function (e) {
      if (!e.isTrusted) return; // no person
      var act = e.target.closest("[data-do]"), to = e.target.closest(".sd-w-look"), link = e.target.closest("a[href]"), href = link && link.getAttribute("href");
      if (e.target.closest(".sd-w-strip")) {
        tools(!nav.hasAttribute("data-open"));
        return;
      }
      if (act) {
        var verb = act.dataset.do;
        if (verb === "save") save(doc.file, flashStrip);
        else if (verb === "smaller") changeSize(-SIZE_STEP);
        else if (verb === "larger") changeSize(SIZE_STEP);
        else if (verb === "appearance") changeAppearance();
        else if (verb === "toc") toc(tocEl.hidden);
        else if (verb === "jump") jumpHeading(Number(act.dataset.to));
        else back();
        return;
      }
      if (to) { changeLook(to.dataset.to); return; }
      if (link && href[0] === "#") { e.preventDefault(); page.jump(href); return; }
      if (link && shut() && /^https?:/i.test(href)) { e.preventDefault(); tell({ link: href }); return; }
      if (html.dataset.view !== "page") return;
      if (nav.hasAttribute("data-open") || !tocEl.hidden) {
        if (!nav.contains(e.target) && !tocEl.contains(e.target) && !strip.contains(e.target)) tools(false);
        return;
      }
      if (e.button !== 0 || e.detail > 1 || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (Math.hypot(e.clientX - open.downX, e.clientY - open.downY) > 10) return;
      if (e.target.closest(INTERACTIVE) || hasSelection(root)) return;
      if (e.clientX >= innerWidth * 0.18 && e.clientX <= innerWidth * 0.82 && e.clientY >= innerHeight * 0.15 && e.clientY <= innerHeight * 0.85) {
        tools(true);
      }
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
    clearTimeout(open.flashTimer);
    removeEventListener("resize", open.onResize);
    if (open.progressFrame && typeof cancelAnimationFrame === "function") cancelAnimationFrame(open.progressFrame);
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
  // iOS Safari rejects blob downloads, so prefer navigator.share({ files }) or clipboard copy.
  function shut() { return self.origin === "null" && location.protocol !== "file:"; }
  function copyText(text, notify) {
    if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard.writeText(text).then(
        function () { if (notify) notify("Copied .md"); },
        function () { if (notify) notify("Cannot save .md"); }
      );
      return true;
    }
    if (notify) notify("Cannot save .md");
    return false;
  }
  function save(file, notify) {
    if (isIOSWebKit()) {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function" && typeof File === "function") {
        var mdFile = new File([file.text], file.name, { type: "text/markdown" });
        var data = { files: [mdFile], title: file.name };
        if (typeof navigator.canShare !== "function" || navigator.canShare(data)) {
          navigator.share(data).catch(function (err) {
            if (err && err.name === "AbortError") return;
            copyText(file.text, notify);
          });
          return;
        }
      }
      copyText(file.text, notify);
      return;
    }
    if (shut()) return tell({ save: file });
    var link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([file.text], { type: "text/markdown" }));
    link.download = file.name;
    link.click();
    setTimeout(function () { URL.revokeObjectURL(link.href); }, 60000);
  }

  function open(doc) {
    if (!doc) return "nothing";
    return chrome.storage.local.get(["look", "appearance", "size"]).then(function (stored) {
      stored = stored || {};
      var size = parseInt(stored.size, 10);
      show(doc, {
        look: LOOKS.indexOf(stored.look) >= 0 ? stored.look : LOOKS[0],
        appearance: APPEARANCES.indexOf(stored.appearance) >= 0 ? stored.appearance : APPEARANCES[0],
        size: size >= SIZE_MIN && size <= SIZE_MAX ? size : SIZE_DEFAULT
      });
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
