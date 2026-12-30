// app.js: a file comes in, a page appears. Nothing leaves the device: the policy of the page
// (web/build.js) allows no request to another host.
(function () {
  "use strict";
  var LIMIT = 20e6;       // bytes of a document
  var LOOKS = ["ia", "magazine", "eink-paper", "eink"];
  var APPEARANCES = ["system", "light", "dark"];
  var APPEAR_LABELS = { system: "System", light: "Light", dark: "Dark" };
  var SIZE_MIN = 14, SIZE_MAX = 24, SIZE_STEP = 2, SIZE_DEFAULT = 18;
  var WPM = 230;
  var INTERACTIVE = "a, button, input, textarea, select, label, summary, img, picture, svg, pre, table, .sd-w-nav, .sd-w-toc, .sd-w-strip, .sd-w-end, .sd-w-add, .sd-pic";

  var root = document.documentElement;
  var page;               // the open document, web/src/document.js
  var input;              // our file input, held from the start: a document cannot stand in for it
  var reads = 0;          // the newest file wins, also when an older one is slow to read
  var reading = null;     // the pictures that came with the file that is being read
  var totalWords = 0;
  var tocHeadings = [];
  var activeHeadingIdx = -1;
  var progressFrame = 0;
  var openedAtScroll = 0;
  var openedTime = -1e9;
  var downX = 0, downY = 0;

  function $(selector) { return document.querySelector(selector); }
  function each(selector, act) { document.querySelectorAll(selector).forEach(act); }
  function isEink() { return root.dataset.sdTheme === "eink" || root.dataset.sdTheme === "eink-paper"; }
  function isEditable(target) {
    return !!(target && target.closest && target.closest("input, textarea, select, [contenteditable=''], [contenteditable='true']"));
  }

  // ---- Stored preferences. This part runs before the first paint. ----
  function setLook(look) { root.dataset.sdTheme = look; }
  function setAppearance(mode) { root.dataset.sdAppearance = mode; }
  function setSize(size) { root.dataset.sdSize = String(size); }

  function storedLook() {
    var look = null;
    try { look = localStorage.getItem("look"); } catch (e) { /* no storage: the default */ }
    return LOOKS.indexOf(look) >= 0 ? look : LOOKS[0];
  }
  function storedAppearance() {
    var mode = null;
    try { mode = localStorage.getItem("appearance"); } catch (e) { /* no storage: the default */ }
    return APPEARANCES.indexOf(mode) >= 0 ? mode : APPEARANCES[0];
  }
  function storedSize() {
    var raw = null;
    try { raw = localStorage.getItem("size"); } catch (e) { /* no storage: the default */ }
    var n = parseInt(raw, 10);
    return n >= SIZE_MIN && n <= SIZE_MAX ? n : SIZE_DEFAULT;
  }
  setLook(storedLook());
  setAppearance(storedAppearance());
  setSize(storedSize());

  // ---- What the window shows: the empty page, a sentence of ours, or the document ----
  function view(name) {
    root.dataset.view = name;
    performance.mark("sd-w-" + name);
  }
  function button(text, act) {
    var b = document.createElement("button");
    b.type = "button"; b.textContent = text; b.onclick = act;
    return b;
  }
  function say(title, parts, moving) {
    var box = $(".sd-w-say"), line = box.querySelector("p");
    box.querySelector("h1").textContent = title;
    line.textContent = "";
    parts.forEach(function (part) { line.append(part); });
    box.classList.toggle("sd-w-moving", !!moving);
    scrollTo(0, 0);
    view("say");
  }
  function empty() {
    document.title = "Spacedown";
    tools(false);
    scrollTo(0, 0);
    view("empty");
  }

  // ---- Files in ----
  function isPicture(file) { return /^image\//.test(file.type) || /\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i.test(file.name); }
  function isMarkdown(file) { return /\.(md|markdown|mdown|mkd|mdx|txt)$/i.test(file.name); }

  // UTF-8, UTF-16 with its mark, else Windows-1252. null: this is no text.
  function decode(bytes) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
    if (bytes.subarray(0, 4096).indexOf(0) >= 0) return null;
    try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); }
    catch (e) { return new TextDecoder("windows-1252").decode(bytes); }
  }

  function choose() { input.value = ""; input.click(); }
  function paste() {
    navigator.clipboard.readText().then(function (text) { openText("Pasted text", text); }, function () { /* the person said no */ });
  }
  function openText(name, text) { if (text.trim()) open({ name: name, text: text, pictures: {} }); }
  function notText(file) { say(file.name + " is not a text file.", [button("Choose a Markdown file", choose), ". Its name ends in .md."]); }

  function take(list) {
    var files = [].slice.call(list), others = files.filter(function (f) { return !isPicture(f); }), pictures = {};
    if (!files.length) return;
    files.filter(isPicture).forEach(function (f) { pictures[f.name.normalize("NFC").toLowerCase()] = f; });
    var file = others.filter(isMarkdown)[0] || others[0];
    // Pictures alone belong to the file that is on its way, or to the page that is open.
    if (!file && reading) return Object.assign(reading, pictures);
    if (!file) return page.busy() || root.dataset.view === "page" ? page.add(files) : notText(files[0]);
    var read = ++reads;
    reading = null;
    if (file.size > LIMIT) return say(file.name + " is very large.", [button("Choose a file", choose), " of up to 20 MB."]);
    reading = pictures;
    file.arrayBuffer().then(function (buffer) {
      if (read !== reads) return;
      reading = null;
      var text = decode(new Uint8Array(buffer));
      if (text === null) notText(file); else open({ name: file.name, text: text, pictures: pictures });
    }, function () { // a folder, or a file that is gone
      if (read !== reads) return;
      reading = null;
      say(file.name + " cannot be opened.", [button("Choose a Markdown file", choose), "."]);
    });
  }

  // The entry in the history holds a mark, never the document or its name.
  function open(doc) {
    reads++; reading = null;
    history[history.state ? "replaceState" : "pushState"]({ page: 1 }, "");
    page.open(doc);
  }

  // ---- Reading progress and TOC ----
  function refreshDoc() {
    var blocks = page.blocks ? page.blocks() : [];
    var words = 0;
    tocHeadings = [];
    blocks.forEach(function (b) {
      var text = (b.textContent || "").trim();
      if (text) words += text.split(/\s+/).length;
      b.querySelectorAll("h1, h2, h3").forEach(function (h) {
        var label = (h.textContent || "").replace(/\s+/g, " ").trim();
        if (label) tocHeadings.push({ el: h, level: Number(h.localName.slice(1)), text: label });
      });
    });
    totalWords = words;
    activeHeadingIdx = -1;
    buildToc();
    updateProgress();
  }

  function buildToc() {
    var box = $(".sd-w-toc");
    if (!box) return;
    box.textContent = "";
    if (!tocHeadings.length) {
      var none = document.createElement("p");
      none.className = "sd-w-toc-empty";
      none.textContent = "No headings";
      box.append(none);
      return;
    }
    var list = document.createElement("ul");
    list.className = "sd-w-toc-list";
    tocHeadings.forEach(function (item, idx) {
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
    if (root.dataset.view !== "page") return;
    var scroller = document.scrollingElement || root;
    var maxScroll = Math.max(0, scroller.scrollHeight - innerHeight);
    var top = Math.max(0, scroller.scrollTop);
    var ratio = maxScroll > 0 ? Math.min(1, top / maxScroll) : 1;
    var pct = Math.round(ratio * 100);
    var remainingWords = Math.round(totalWords * (1 - ratio));
    var mins = remainingWords <= 0 ? 0 : Math.max(1, Math.ceil(remainingWords / WPM));
    var pctEl = $(".sd-w-pct"), etaEl = $(".sd-w-eta"), secEl = $(".sd-w-sec"), sepEl = $(".sd-w-sec-sep");
    if (pctEl) pctEl.textContent = pct + "%";
    if (etaEl) etaEl.textContent = mins + " min";
    var idx = tocHeadings.length ? 0 : -1;
    for (var i = 0; i < tocHeadings.length; i++) {
      if (tocHeadings[i].el.getBoundingClientRect().top <= 80) idx = i;
      else break;
    }
    if (secEl && sepEl) {
      if (idx >= 0) {
        secEl.textContent = tocHeadings[idx].text;
        secEl.hidden = false;
        sepEl.hidden = false;
      } else {
        secEl.textContent = "";
        secEl.hidden = true;
        sepEl.hidden = true;
      }
    }
    if (idx !== activeHeadingIdx) {
      activeHeadingIdx = idx;
      each(".sd-w-toc-item", function (b) {
        if (Number(b.dataset.to) === idx) b.setAttribute("aria-current", "true");
        else b.removeAttribute("aria-current");
      });
    }
  }

  function scheduleProgress() {
    if (progressFrame) return;
    progressFrame = requestAnimationFrame(function () {
      progressFrame = 0;
      updateProgress();
    });
  }

  // ---- Option C floating capsule and TOC ----
  function syncControls() {
    var look = root.dataset.sdTheme;
    var mode = root.dataset.sdAppearance || "system";
    var size = parseInt(root.dataset.sdSize, 10) || SIZE_DEFAULT;
    each(".sd-w-look", function (b) { b.setAttribute("aria-pressed", b.dataset.to === look); });
    var appearBtn = $(".sd-w-appear");
    if (appearBtn) {
      appearBtn.textContent = APPEAR_LABELS[mode] || "System";
      appearBtn.setAttribute("aria-label", "Appearance: " + appearBtn.textContent);
    }
    var smaller = $('.sd-w-size[data-do="smaller"]'), larger = $('.sd-w-size[data-do="larger"]');
    if (smaller) smaller.disabled = size <= SIZE_MIN;
    if (larger) larger.disabled = size >= SIZE_MAX;
  }

  function toc(on) {
    var box = $(".sd-w-toc"), btn = $(".sd-w-toc-btn");
    if (!box || !btn || box.hidden === !on) return;
    box.hidden = !on;
    btn.setAttribute("aria-expanded", String(on));
    if (on) {
      var active = box.querySelector('.sd-w-toc-item[aria-current="true"]');
      if (active) active.scrollIntoView({ behavior: "instant", block: "nearest" });
    }
  }

  function tools(on) {
    var nav = $(".sd-w-nav"), strip = $(".sd-w-strip");
    if (!nav || !strip) return;
    if (!on) toc(false);
    if (nav.hasAttribute("data-open") === on) return;
    nav.toggleAttribute("data-open", on);
    strip.setAttribute("aria-expanded", String(on));
    if (on) {
      openedAtScroll = (document.scrollingElement || root).scrollTop;
      openedTime = performance.now();
    }
  }

  function changeLook(look) {
    if (LOOKS.indexOf(look) < 0 || look === root.dataset.sdTheme) return;
    page.keepPlace(function () { setLook(look); });
    openedAtScroll = (document.scrollingElement || root).scrollTop;
    syncControls();
    try { localStorage.setItem("look", look); } catch (e) { /* no storage: for this visit */ }
    if (root.dataset.view === "page") page.again();
  }

  function changeAppearance() {
    var cur = root.dataset.sdAppearance || "system";
    var next = APPEARANCES[(APPEARANCES.indexOf(cur) + 1) % APPEARANCES.length];
    setAppearance(next);
    syncControls();
    try { localStorage.setItem("appearance", next); } catch (e) { /* no storage: for this visit */ }
    if (root.dataset.view === "page") page.again();
  }

  function changeSize(delta) {
    var cur = parseInt(root.dataset.sdSize, 10) || SIZE_DEFAULT;
    var next = Math.min(SIZE_MAX, Math.max(SIZE_MIN, cur + delta));
    if (next === cur) return;
    page.keepPlace(function () { setSize(next); });
    openedAtScroll = (document.scrollingElement || root).scrollTop;
    syncControls();
    try { localStorage.setItem("size", String(next)); } catch (e) { /* no storage: for this visit */ }
    updateProgress();
  }

  function jumpHeading(idx) {
    var item = tocHeadings[idx];
    if (!item || !item.el) return;
    item.el.scrollIntoView({ behavior: isEink() ? "instant" : "auto", block: "start" });
    if (!item.el.hasAttribute("tabindex")) item.el.tabIndex = -1;
    item.el.focus({ preventScroll: true });
    toc(false);
    tools(false);
    updateProgress();
  }

  function hasSelection() {
    var sel = typeof getSelection === "function" ? getSelection() : null;
    return !!(sel && !sel.isCollapsed && sel.toString().trim());
  }

  document.addEventListener("DOMContentLoaded", function () {
    var nav = $(".sd-w-nav"), strip = $(".sd-w-strip"), tocEl = $(".sd-w-toc"), over = 0, ours = false;
    page = SpacedownDocument($(".sd-w-end"), {
      waiting: function (doc) { tools(false); say(doc.name, ["Opening."], true); },
      shown: function (doc, title) {
        document.title = title;
        tools(false);
        view("page");
        scrollTo(0, 0);
        refreshDoc();
      },
      failed: function (doc, why) {
        tools(false);
        if (why === "slow") say(doc.name + " takes very long to open.", [button("Choose another file", choose), "."]);
        else if (why === "large") say(doc.name + " makes a page too large to show.", [button("Choose another file", choose), "."]);
        else say(doc.name + " cannot be opened now.", ["Load this page again, and try once more."]);
      },
      kept: function (changed) {
        openedAtScroll = (document.scrollingElement || root).scrollTop;
        openedTime = performance.now();
        if (changed) refreshDoc();
        else updateProgress();
      }
    });
    syncControls();

    input = $(".sd-w-file");
    input.onchange = function () { take(this.files); };

    addEventListener("pointerdown", function (e) { downX = e.clientX; downY = e.clientY; }, true);
    addEventListener("scroll", function () {
      scheduleProgress();
      if (nav.hasAttribute("data-open") && performance.now() - openedTime > 150) {
        var top = (document.scrollingElement || root).scrollTop;
        if (Math.abs(top - openedAtScroll) > 12) tools(false);
      }
    }, { passive: true });
    addEventListener("resize", scheduleProgress, { passive: true });

    document.addEventListener("click", function (e) {
      var act = e.target.closest("[data-do]"), look = e.target.closest(".sd-w-look"), link = e.target.closest("a[href^='#']");
      if (e.target.closest(".sd-w-strip")) {
        tools(!nav.hasAttribute("data-open"));
        return;
      }
      if (act) {
        var verb = act.dataset.do;
        if (verb === "paste") paste();
        else if (verb === "choose") choose();
        else if (verb === "smaller") changeSize(-SIZE_STEP);
        else if (verb === "larger") changeSize(SIZE_STEP);
        else if (verb === "appearance") changeAppearance();
        else if (verb === "toc") toc(tocEl.hidden);
        else if (verb === "jump") jumpHeading(Number(act.dataset.to));
        return;
      }
      if (look) { changeLook(look.dataset.to); return; }
      if (e.target.closest(".sd-w-add")) { choose(); return; }
      if (link) { e.preventDefault(); page.jump(link.getAttribute("href")); return; }
      if (root.dataset.view !== "page") return;
      if (nav.hasAttribute("data-open") || !tocEl.hidden) {
        if (!nav.contains(e.target) && !tocEl.contains(e.target) && !strip.contains(e.target)) tools(false);
        return;
      }
      if (e.button !== 0 || e.detail > 1 || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 10) return;
      if (e.target.closest(INTERACTIVE) || hasSelection()) return;
      if (e.clientX >= innerWidth * 0.18 && e.clientX <= innerWidth * 0.82 && e.clientY >= innerHeight * 0.15 && e.clientY <= innerHeight * 0.85) {
        tools(true);
      }
    });

    addEventListener("keydown", function (e) {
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
      if ((e.key === "Enter" || e.key === " ") && e.target.closest(".sd-w-add")) { e.preventDefault(); choose(); return; }
      if (root.dataset.view !== "page" || e.metaKey || e.ctrlKey || e.altKey || isEditable(e.target)) return;
      var step = Math.max(120, Math.round(innerHeight * 0.25));
      if (e.key === "j") { e.preventDefault(); scrollBy({ top: step, behavior: isEink() ? "instant" : "auto" }); }
      else if (e.key === "k") { e.preventDefault(); scrollBy({ top: -step, behavior: isEink() ? "instant" : "auto" }); }
      else if (e.key === "t") { e.preventDefault(); changeLook(LOOKS[(LOOKS.indexOf(root.dataset.sdTheme) + 1) % LOOKS.length]); }
      else if (e.key === "[" || e.key === "o") {
        e.preventDefault();
        if (!nav.hasAttribute("data-open")) tools(true);
        toc(tocEl.hidden);
      }
    });

    // A part of the page can be dragged too. That is no file.
    addEventListener("dragstart", function () { ours = true; });
    addEventListener("dragend", function () { ours = false; });
    addEventListener("dragenter", function (e) { if (ours) return; e.preventDefault(); over++; root.toggleAttribute("data-over", true); });
    addEventListener("dragover", function (e) { if (!ours) e.preventDefault(); });
    addEventListener("dragleave", function () { if (!ours && --over <= 0) { over = 0; root.removeAttribute("data-over"); } });
    addEventListener("drop", function (e) {
      e.preventDefault();
      over = 0; root.removeAttribute("data-over");
      if (ours) return;
      if (e.dataTransfer.files.length) take(e.dataTransfer.files);
      else openText("Dropped text", e.dataTransfer.getData("text/plain"));
    });
    addEventListener("paste", function (e) {
      if (e.clipboardData.files.length) take(e.clipboardData.files);
      else openText("Pasted text", e.clipboardData.getData("text/plain"));
    });

    addEventListener("popstate", function (e) {
      reads++; reading = null;
      page.close();
      if (e.state && page.current()) page.open(page.current()); else empty();
    });

    if ("serviceWorker" in navigator && typeof navigator.serviceWorker.register === "function") {
      addEventListener("load", function () {
        navigator.serviceWorker.register(page.swUrl()).catch(function () {});
      });
    }

    // The engine comes after the page is drawn, while the person looks for the file.
    requestAnimationFrame(function () { setTimeout(page.start, 0); });
  });
})();
