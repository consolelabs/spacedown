// app.js: a file comes in, a page appears. Nothing leaves the device: the policy of the page
// (web/build.js) allows no request to another host.
(function () {
  "use strict";
  var LIMIT = 20e6;       // bytes of a document
  var LOOKS = ["ia", "magazine", "eink"];

  var root = document.documentElement;
  var page;               // the open document, web/src/document.js
  var input;              // our file input, held from the start: a document cannot stand in for it
  var reads = 0;          // the newest file wins, also when an older one is slow to read
  var reading = null;     // the pictures that came with the file that is being read

  function $(selector) { return document.querySelector(selector); }
  function each(selector, act) { document.querySelectorAll(selector).forEach(act); }

  // ---- The looks. This part runs before the first paint. ----
  function setLook(look) {
    root.dataset.sdTheme = look;
  }
  function storedLook() {
    var look = null;
    try { look = localStorage.getItem("look"); } catch (e) { /* no storage: the default */ }
    return LOOKS.indexOf(look) >= 0 ? look : LOOKS[0];
  }
  setLook(storedLook());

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

  // ---- The three dots ----
  var opened = -1e9;
  function tools(on) {
    var nav = $(".sd-w-nav"), dots = $(".sd-w-dots"), inside = nav.contains(document.activeElement);
    if (nav.hasAttribute("data-open") === on) return;
    nav.toggleAttribute("data-open", on);
    dots.setAttribute("aria-expanded", on);
    if (inside) (on ? $('.sd-w-look[data-to="' + root.dataset.sdTheme + '"]') : dots).focus({ preventScroll: true });
    if (on) opened = performance.now();
  }
  function pressed() { each(".sd-w-look", function (b) { b.setAttribute("aria-pressed", b.dataset.to === root.dataset.sdTheme); }); }
  function changeLook(look) {
    if (look === root.dataset.sdTheme) return;
    page.keepPlace(function () { setLook(look); });
    pressed();
    try { localStorage.setItem("look", look); } catch (e) { /* no storage: for this visit */ }
    // Some parts of a page are drawn for one look: wide tables, diagrams.
    if (root.dataset.view === "page") page.again();
  }

  document.addEventListener("DOMContentLoaded", function () {
    var nav = $(".sd-w-nav"), over = 0, ours = false;
    page = SpacedownDocument($(".sd-w-end"), {
      waiting: function (doc) { say(doc.name, ["Opening."], true); },
      shown: function (doc, title) { document.title = title; view("page"); scrollTo(0, 0); },
      failed: function (doc, why) {
        if (why === "slow") say(doc.name + " takes very long to open.", [button("Choose another file", choose), "."]);
        else if (why === "large") say(doc.name + " makes a page too large to show.", [button("Choose another file", choose), "."]);
        else say(doc.name + " cannot be opened now.", ["Load this page again, and try once more."]);
      }
    });
    pressed();

    input = $(".sd-w-file");
    input.onchange = function () { take(this.files); };
    $(".sd-w-dots").onclick = function () { this.focus({ preventScroll: true }); tools(true); };
    nav.onpointerenter = function (e) { if (e.pointerType === "mouse") tools(true); };
    nav.onpointerleave = function (e) { if (e.pointerType === "mouse") tools(false); };
    nav.addEventListener("focusout", function (e) { if (e.relatedTarget && !nav.contains(e.relatedTarget)) tools(false); });

    document.addEventListener("click", function (e) {
      var act = e.target.closest("[data-do]"), look = e.target.closest(".sd-w-look"), link = e.target.closest("a[href^='#']");
      // The row opens under the pointer: a click that was meant for the dots chooses nothing.
      if (e.detail && nav.contains(e.target) && performance.now() - opened < 250) return;
      if (act) (act.dataset.do === "paste" ? paste : choose)();
      else if (look) changeLook(look.dataset.to);
      else if (e.target.closest(".sd-w-add")) choose();
      else if (link) { e.preventDefault(); page.jump(link.getAttribute("href")); }
    });
    addEventListener("pointerdown", function (e) { if (!nav.contains(e.target)) tools(false); });
    addEventListener("keydown", function (e) {
      if (e.key === "Escape") tools(false);
      if ((e.key === "Enter" || e.key === " ") && e.target.closest(".sd-w-add")) { e.preventDefault(); choose(); }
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

    // The engine comes after the page is drawn, while the person looks for the file.
    requestAnimationFrame(function () { setTimeout(page.start, 0); });
  });
})();
