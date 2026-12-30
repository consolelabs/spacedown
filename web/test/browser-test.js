#!/usr/bin/env node
// browser-test.js: the web page in a headless Chrome, served with its real policy. Every line names
// the rule it holds. The hostile files run four times: with all walls, without the cleaning, without
// the policy, and without both, where the attacks have to work.
//
// It opens a browser of its own (SPACEDOWN_TEST_BROWSER) with an empty profile and a free port.
// SPACEDOWN_TEST_SLOW=6 makes the processor of every page six times slower. A check waits for what it
// is about and not for a time: a slow machine is right too.
const fs = require("fs"), os = require("os"), path = require("path");
const { execFileSync } = require("child_process");
const root = path.join(__dirname, "..", "..");
try { execFileSync("/bin/bash", [path.join(root, "tests/browser-ok.sh")], { stdio: ["ignore", "inherit", "inherit"] }); } catch (e) { process.exit(0); }
if (!process.env.SPACEDOWN_TEST_BROWSER) { console.log("skip: SPACEDOWN_TEST_BROWSER names no browser"); process.exit(0); }
const { launch } = require(path.join(root, "docs/verification/opening/browser.js"));
const { build } = require("../build.js"), { serve } = require("./serve.js"), hostile = require("./hostile.js");

let n = 0, bad = 0;
function check(name, ok, note) { n++; if (!ok) bad++; if (!ok || process.env.VERBOSE) console.log(`${ok ? "ok  " : "FAIL"}  ${name}: ${JSON.stringify(note)}`); }

// Runs in the page before its own scripts: what the policy stops, what goes wrong, and give(), which
// drops files like a hand does and waits until the page or a sentence stands there.
const HELP = `
  window.viol = []; addEventListener("securitypolicyviolation", (e) => viol.push(e.effectiveDirective + " " + e.blockedURI));
  window.errs = []; addEventListener("error", (e) => errs.push(e.message)); addEventListener("unhandledrejection", (e) => errs.push(String(e.reason)));
  window.wait = (ms) => new Promise((r) => setTimeout(r, ms));
  window.view = () => document.documentElement.dataset.view;
  window.$ = (s) => document.querySelector(s);
  window.seen = (e) => !!e && e.checkVisibility() && getComputedStyle(e).opacity !== "0";
  window.words = (s) => $(s).innerText.replace(/\\s+/g, " ").trim();
  window.until = async (test, ms = 30000) => { const t = performance.now(); while (!test() && performance.now() - t < ms) await wait(15); return !!test(); };
  // The engine has answered every question, and what it gave is laid out.
  window.jobs = 0;
  { const post = Worker.prototype.postMessage, end = Worker.prototype.terminate;
    Worker.prototype.postMessage = function (m) { if (!this.heard) { this.heard = true; this.addEventListener("message", () => { jobs--; }); } jobs++; post.call(this, m); };
    Worker.prototype.terminate = function () { jobs = 0; end.call(this); }; }
  window.settled = async () => { await until(() => !jobs); for (let i = 0; i < 2; i++) await Promise.race([new Promise(requestAnimationFrame), wait(500)]); await document.fonts.ready; };
  window.file = (name, text) => new File([text], name);
  // A picture for the open document is dropped only: the page stands still, and nothing is marked.
  window.drop = (...files) => { const d = new DataTransfer(); files.forEach((f) => d.items.add(f)); dispatchEvent(new DragEvent("drop", { dataTransfer: d, bubbles: true, cancelable: true })); };
  window.give = async (...files) => {
    performance.clearMarks();
    drop(...files);
    // On a slow machine "Opening." comes first. That is not the end.
    await until(() => performance.getEntriesByType("mark").some((m) => /page|say/.test(m.name)) && !(view() === "say" && $(".sd-w-moving")));
    await document.fonts.ready;
    return view();
  };
  // What stands in the page and is not ours. A control never clicks a part of the document.
  window.strangers = () => [...document.body.childNodes].filter((e) => e.nodeType === 1 ? !own.includes(e) : e.nodeType === 3 && e.data.trim());
  addEventListener("DOMContentLoaded", () => { window.own = [...document.body.children]; window.ownFile = $(".sd-w-file"); });
  window.clicks = []; { const click = HTMLElement.prototype.click; HTMLElement.prototype.click = function () { if (this.localName === "button") click.call(this); else clicks.push(this === ownFile ? "ours" : this.outerHTML.slice(0, 80)); }; }
  window.press = (e) => e.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  window.dot = () => new Promise((r) => { const c = document.createElement("canvas"); c.width = 60; c.height = 40; c.getContext("2d").fillRect(0, 0, 60, 40); c.toBlob(r); });
  window.parts = () => strangers().filter((e) => e.nodeType === 1);`;

const lorem = "The ferry leaves at seven, while the harbour is still asleep. Stand on the left side of the deck and look at the lighthouse. ".repeat(3);
const table = "| a | b | c | d | e | f | g | h |\n|---|---|---|---|---|---|---|---|\n" + "| a long first cell | 1200 | second column | 3400 | third column | 5600 | fourth column | 7800 |\n".repeat(3);
const LONG = "# A long walk\n\n" + Array.from({ length: 60 }, (_, i) => `## Part ${i + 1}\n\n${lorem}\n\n${i % 9 ? "" : table}\n\n- one ${i}\n- two\n`).join("\n");
const TRIP = "# Three days\n\nText with a [part](#the-end-1), a [site](https://example.com/a), a [mail](mailto:a@example.com) and a [neighbour](other.md).\n\n![The bay](pictures/bay.png)\n\n" + lorem + "\n\n![Far](https://example.com/far.png)\n\n" + (lorem + "\n\n").repeat(12) + "## The end\n\nNot yet.\n\n" + (lorem + "\n\n").repeat(9) + "## The end!\n\nLast.\n";

(async () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "sd-web-"));
  build(out);
  const site = await serve(out), chrome = await launch();

  // A fresh visitor. walls: see serve.js. before: script that runs ahead of the page
  async function visit({ walls = "", before = "", phone, reuse, ...size } = {}) {
    const t = await chrome.tab({ width: 1080, height: 700, ...(reuse ? { context: reuse.context } : {}), ...size });
    await t.call("Emulation.setFocusEmulationEnabled", { enabled: true }); // many windows at once: a covered one would stand still
    if (process.env.SPACEDOWN_TEST_SLOW) await t.call("Emulation.setCPUThrottlingRate", { rate: Number(process.env.SPACEDOWN_TEST_SLOW) });
    if (phone) {
      await t.call("Emulation.setDeviceMetricsOverride", { width: 390, height: 760, deviceScaleFactor: 2, mobile: true });
      await t.call("Emulation.setTouchEmulationEnabled", { enabled: true });
    }
    await t.call("Page.addScriptToEvaluateOnNewDocument", { source: HELP + before });
    const id = String(++visitors);
    t.asked = () => site.asked.filter((a) => a.id === id).map((a) => a.url).join(" ");
    // A step that never answers says which one it was.
    t.run = (body, ...args) => new Promise((ok, no) => {
      const late = setTimeout(() => no(new Error("no answer after 90 s: " + body.slice(0, 120))), 90000);
      t.eval(`(async (...a) => { ${body} })(...${JSON.stringify(args)})`).then(ok, no).finally(() => clearTimeout(late));
    });
    t.done = async (what) => { const r = await t.run("return [viol, errs]"); check(what + ": the policy stopped nothing of ours, no error", !r[0].length && !r[1].length, r); await t.close(); };
    await t.go(site.url + (walls && "/" + walls) + "/" + id + "/read/");
    return t;
  }
  let visitors = 0;
  const until = async (is) => { for (const end = Date.now() + 30000; !is() && Date.now() < end;) await new Promise((ok) => setTimeout(ok, 20)); };

  async function emptyPage() {
    let t = await visit();
    let r = await t.run(`return { text: document.body.innerText.trim(), extra: [...document.querySelectorAll("img, svg, nav, ul, a")].filter(seen).length,
      above: $(".sd-w-empty h1").getBoundingClientRect().top, below: innerHeight - $(".sd-w-empty p:not(.sd-w-touch)").getBoundingClientRect().bottom, wide: document.documentElement.scrollWidth - innerWidth }`);
    check("1, 2: one sentence and one way to choose a file", /^Drop a Markdown file, and read\.\s+Or choose one\.$/.test(r.text) && !r.extra, r);
    check("3: more free space below than above", r.below > r.above && r.wide <= 0, r);
    await until(() => /engine\.js/.test(t.asked()));
    check("4: the engine is asked for after the page", t.asked().indexOf("engine.js") > t.asked().indexOf("app.js"), t.asked());
    check("35: no Vietnamese, italic, code or formula font yet", !/-vi|-ext|italic|mono|katex/.test(t.asked()), t.asked());
    await t.done("empty page");
    t = await visit({ scripts: false });
    const doc = await t.call("DOMSnapshot.captureSnapshot", { computedStyles: [] });
    check("4: the empty page is complete with no script at all", doc.documents[0].layout.text.some((i) => i >= 0 && /and read\./.test(doc.strings[i])), "");
    await t.close();
    t = await visit({ phone: true });
    r = await t.run("return [document.body.innerText.trim(), document.documentElement.scrollWidth - innerWidth]");
    check("2: a touch device says Open and offers to paste", /^Open a Markdown file, and read\.\s+Choose a file or paste text\.$/.test(r[0]) && r[1] <= 0, r);
    await t.done("phone");
  }

  async function sign() {
    const t = await visit();
    await t.run("await give(file('a.md', a[0]))", LONG);
    let r = await t.run(`const s = $(".sd-w-strip"), b = s.getBoundingClientRect(); return { h: b.height, bottom: innerHeight - b.bottom, text: words(".sd-w-strip"), tools: seen($(".sd-w-nav")),
      last: parts().pop().compareDocumentPosition($(".sd-w-end")) & 4, end: words(".sd-w-end") }`);
    check("5: Option C bottom strip at rest, zero top bar", r.h <= 28 && r.bottom <= 2 && /0%/.test(r.text) && /min/.test(r.text) && !r.tools, r);
    check("5: Open another file stands after the last line", r.last && r.end === "Open another file", r);
    const press = async (key, code, text) => { for (const type of [text ? "keyDown" : "rawKeyDown", "keyUp"]) await t.call("Input.dispatchKeyEvent", { type, key, code: key, windowsVirtualKeyCode: code, ...(type === "keyDown" ? { text } : {}) }); };
    const state = () => t.run("return [seen($('.sd-w-nav')), $('.sd-w-strip').getAttribute('aria-expanded'), seen($('.sd-w-toc'))].join()");
    await t.run("$('.sd-w-strip').click()");
    check("5: tapping strip opens floating capsule", (await state()) === "true,true,false", await state());
    await press("[", 219, "[");
    check("5: [ toggles TOC popover", (await state()) === "true,true,true", await state());
    await press("Escape", 27);
    check("5: first Esc closes TOC", (await state()) === "true,true,false", await state());
    await press("Escape", 27);
    check("5: second Esc closes capsule", (await state()) === "false,false,false", await state());
    await t.run("$('.sd-w-strip').click()"); await t.click(10, 10);
    check("5: a tap elsewhere closes capsule", /^false,false/.test(await state()), await state());
    r = JSON.stringify(await t.run("return [...document.querySelectorAll('.sd-w-look')].map((b) => [b.ariaLabel, b.getAttribute('aria-pressed')])"));
    check("12: Quattro is on, the four looks have their names", r === '[["Quattro","true"],["Magazine","false"],["Paper","false"],["E-ink","false"]]', r);
    r = await t.run("return $('.sd-ql-toolbar, .sd-top, .sd-ol, .sd-xr, .sd-xr-toggle, .sd-present-btn, .sd-bar, .sd-ab, .sd-line-changed')?.outerHTML");
    check("9: the tools of the Mac preview are off", !r, r);
    await t.call("Emulation.setEmulatedMedia", { media: "print" });
    check("paper: only the document is printed", await t.run("return !seen($('.sd-w-nav')) && !seen($('.sd-w-strip')) && !seen($('.sd-w-toc')) && !seen($('.sd-w-end')) && seen($('.sd-slide h1'))"), "");
    await t.done("sign");
  }

  async function widths(look) {
    const t = await visit({ before: `; localStorage.look = "${look}";` });
    await t.run("await give(file('a.md', a[0]))", LONG + "\n\n" + "w".repeat(300) + "\n\n```\n" + "c".repeat(300) + "\n```\n\n$$" + "a+".repeat(200) + "b$$\n");
    const sideways = [], place = [];
    for (const w of [320, 390, 600, 759, 760, 860, 861, 890, 891, 900, 940, 1000, 1280]) {
      await t.call("Emulation.setDeviceMetricsOverride", { width: w, height: 700, deviceScaleFactor: 1, mobile: false });
      const r = await t.run(`await until(() => innerWidth === ${w});
        scrollTo(0, 0); return { side: document.documentElement.scrollWidth - innerWidth, fixedNav: getComputedStyle($(".sd-w-nav")).position === "fixed", fixedStrip: getComputedStyle($(".sd-w-strip")).position === "fixed" }`);
      if (r.side > 0) sideways.push([w, r.side]);
      if (!r.fixedNav || !r.fixedStrip) place.push(w);
    }
    check(`6: Option C strip and capsule stay fixed, 320 to 1280 points, ${look}`, !place.length, place);
    check(`7: the page never scrolls sideways, ${look}`, !sideways.length, sideways);
    await t.done("widths " + look);
  }

  async function documents() {
    const t = await visit();
    const where = await t.run("return location.href");
    await t.run("await give(file('trip.md', a[0]))", TRIP);
    let r = await t.run(`return { title: document.title, links: [...document.querySelectorAll(".sd-slide a")].map((a) => [a.textContent, a.getAttribute("href"), a.target, a.rel].join("|")),
      boxes: [...document.querySelectorAll(".sd-gone")].map((b) => b.innerText.replace(/\\s+/g, " ")), add: document.querySelectorAll(".sd-w-add").length }`);
    check("8: the title is the first heading", r.title === "Three days", r.title);
    check("30: links", r.links.includes("site|https://example.com/a|_blank|noopener noreferrer") && r.links.some((l) => /^part\|#/.test(l)) && r.links.includes("neighbour|||"), r.links);
    check("20, 21: a picture that is not there is a box with its name, one on the web with its address", r.boxes.length === 2 && /^bay\.png This picture lies beside your file\. Drop it here too\.$/.test(r.boxes[0]) && /example\.com/.test(r.boxes[1]) && r.add === 1, r.boxes);
    r = await t.run("press($('.sd-w-add')); $('.sd-w-add').focus(); $('.sd-w-add').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); return clicks.join()");
    check("20: a click or Enter on the box chooses the picture", r === "ours,ours", r);
    r = await t.run(`scrollTo(0, 500); await wait(50); const p = [...document.querySelectorAll(".sd-slide p")].find((e) => e.getBoundingClientRect().bottom > 300), y = p.getBoundingClientRect().top;
      drop(new File([await dot()], "BAY.png", { type: "image/png" })); await until(() => $("img")?.naturalWidth); await settled();
      return { size: $("img")?.naturalWidth, moved: Math.round(p.getBoundingClientRect().top - y), on: p.isConnected, left: document.querySelectorAll(".sd-w-add").length }`);
    check("20: a dropped picture takes its place and the page does not move", r.size === 60 && Math.abs(r.moved) <= 2 && r.on && r.left === 0, r);
    r = await t.run(`press($(".sd-slide a[href^='#']")); await wait(100); const h = document.activeElement; return { at: h.getBoundingClientRect().top, is: h.innerText, href: location.href, state: JSON.stringify(history.state) }`);
    check("31: a link inside the document moves the page, the address stays", r.is === "The end!" && r.at >= 0 && r.at < 700 && r.href === where && r.state === '{"page":1}', r);
    r = await t.run("const o = [view()]; history.back(); await until(() => view() === 'empty'); o.push(view(), document.title); history.forward(); await until(() => view() === 'page'); o.push(view(), document.title, location.href); return o.join()");
    check("10: Back is the empty page, Forward the document", r === ["page", "empty", "Spacedown", "page", "Three days", where].join(), r);
    r = await t.run(`dispatchEvent(new DragEvent("dragenter")); await until(() => getComputedStyle($(".sd-w-drop")).opacity === "1"); const o = [getComputedStyle($(".sd-w-drop")).opacity, words(".sd-w-drop")];
      await give(file("next.txt", "No heading here.")); return [...o, document.documentElement.hasAttribute("data-over"), document.title].join("|")`);
    check("11: a held file fades the text, dropped it opens. 8: no heading, so the name is the title", r === "1|Drop it, and read.|false|next.txt", r);
    r = await t.run(`await give(file("trip.md", "![](a/b/Bay%20one.PNG)"), new File([await dot()], "bay one.png", { type: "image/png" })); await until(() => $("img")?.naturalWidth); return $("img")?.naturalWidth`);
    check("19: a file and its picture come together", r === 60, r);
    r = await t.run(`const read = File.prototype.arrayBuffer; let go; const held = new Promise((ok) => { go = ok; });
      File.prototype.arrayBuffer = async function () { await held; return read.call(this); };
      drop(file("later.md", "# Later\\n\\n![](bay.png)")); drop(new File([await dot()], "bay.png", { type: "image/png" })); go();
      await until(() => document.title === "Later" && $("img")?.naturalWidth); File.prototype.arrayBuffer = read; return [document.title, $("img")?.naturalWidth].join()`);
    check("19: a picture that comes while its file is read joins it", r === "Later,60", r);
    r = await t.run(`const long = "\\n\\n" + "word ".repeat(60000); await give(file("one.md", "# One" + long));
      const post = Worker.prototype.postMessage;
      const chosen = new Promise((ok) => { Worker.prototype.postMessage = function (m) { Worker.prototype.postMessage = post; post.call(this, m); queueMicrotask(() => { $(".sd-w-look[data-to=magazine]").click(); ok(); }); }; });
      drop(file("two.md", "# Two" + long)); await chosen; await settled(); $(".sd-w-look[data-to=ia]").click(); await settled();
      await until(() => $(".sd-slide h1")?.innerText === "Two" && document.title === "Two"); return [$(".sd-slide h1")?.innerText, document.title].join()`);
    check("12: the look changes while a file opens: its title comes along", r === "Two,Two", r);
    r = await t.run("const d = new DataTransfer(); d.setData('text/plain', '# Pasted words'); dispatchEvent(new ClipboardEvent('paste', { clipboardData: d })); await until(() => document.title === 'Pasted words'); return document.title");
    check("2: pasted text opens", r === "Pasted words", r);
    await t.done("documents");
  }

  async function files() {
    const t = await visit(), names = [];
    const bytes = (name, list) => t.run("await give(new File([new Uint8Array(a[1])], a[0])); return [view(), view() === 'page' ? $('.sd-slide h1')?.innerText : words('.sd-w-say'), !!$('.sd-w-say button')]", name, list);
    const b = (s, code) => [...Buffer.from(s, code)];
    for (const end of ["md", "markdown", "mdown", "mkd", "mdx", "txt", "log", "MD"]) names.push((await bytes("a." + end, b("# T " + end)))[1]);
    check("16: every Markdown name and other text opens", names.join() === "T md,T markdown,T mdown,T mkd,T mdx,T txt,T log,T MD", names);
    let r = await bytes("holiday.zip", [80, 75, 3, 4, 0, 0, 7]);
    check("17: a file that is no text says so and offers another", r.join("|") === "say|holiday.zip is not a text file. Choose a Markdown file. Its name ends in .md.|true", r);
    r = await bytes("<img src=x onerror=alert(1)>.md", [0, 0]);
    check("17: a file name is shown as text", r[1].startsWith("<img src=x onerror=alert(1)>.md is not"), r);
    r = await bytes("a.md", [255, 254, ...b("# Trà đá", "utf16le")]);
    check("17: UTF-16 with its mark is text", r[1] === "Trà đá", r);
    r = [(await bytes("a.md", b("# Đảo")))[1], (await bytes("a.md", [35, 32, 67, 97, 102, 233, 32, 128]))[1]];
    check("18: UTF-8, then Windows-1252", r.join() === "Đảo,Café €", r);
    r = await t.run("await give(new File([new Uint8Array(20e6 + 1).fill(97)], 'big.md')); return words('.sd-w-say')");
    check("23: the limit is 20 MB", r === "big.md is very large. Choose a file of up to 20 MB.", r);
    r = await t.run("await give(file('deep.md', '>'.repeat(20000) + ' deep')); return [view(), $('.sd-w-plain')?.textContent.length].join()");
    check("24: a document nested too deep is plain text", r === "page,20005", r);
    r = await t.run(`const slow = file("slow.md", "# Old"), read = slow.arrayBuffer.bind(slow); let go; const old = new Promise((ok) => { go = ok; }).then(read); slow.arrayBuffer = () => old;
      const d = { files: [slow] }, e = new Event("drop"); e.dataTransfer = d; dispatchEvent(e);
      await give(file("new.md", "# New")); go(); await old; await wait(100); await settled(); return document.title`);
    check("two files at once: the newest stays, also when the older is slow to read", r === "New", r);
    // With a smaller limit: a page of 30 million letters takes a slow machine more than the 20 s an engine gets.
    const small = await visit({ walls: "small" });
    r = await small.run("const o = []; for (const sums of [50, 5000]) o.push(await give(file('sums.md', '$x$ '.repeat(sums))), words('.sd-w-say')); return o.join('|')");
    check("a page too large to lay out is not shown", r === "page||say|sums.md makes a page too large to show. Choose another file.", r);
    await small.done("a small limit");
    r = await t.run("return [Object.keys(localStorage), Object.keys(sessionStorage), document.cookie, (await indexedDB.databases()).length, location.href.endsWith('/read/')].join('|')");
    check("no file leaves a trace on the device", r === "|||0|true", r);
    check("34: no formula font so far", !/katex/.test(t.asked()), t.asked());
    r = await t.run(`await give(file("d.md", "# D\\n\\n\`\`\`mermaid\\nflowchart LR\\n A[One] --> B[Two]\\n\`\`\`\\n\\n$$\\\\frac{1}{2}$$")); await until(() => $(".sd-slide img")?.naturalWidth); await settled();
      return [$(".sd-slide img")?.naturalWidth > 50, !!$(".katex .vlist > span")?.style.top].join()`);
    check("34: a diagram and a formula bring theirs, and the formula has its shape", r === "true,true" && /pele\.js/.test(t.asked()) && /katex\//.test(t.asked()), [r, t.asked()]);
    await t.done("files");
  }

  async function patience() {
    const t = await visit({ before: `; { const set = window.setTimeout; window.setTimeout = (f, ms) => ms === 20000 ? (window.enough = f, 0) : set(f, ms);
      const post = Worker.prototype.postMessage, end = Worker.prototype.terminate; window.hang = true; window.ended = 0;
      Worker.prototype.postMessage = function (m) { if (!hang) post.call(this, m); }; Worker.prototype.terminate = function () { ended++; end.call(this); }; }` });
    let r = await t.run("const from = performance.now(); give(file('war-and-peace.md', '# x')); await until(() => view() === 'say'); const after = performance.getEntriesByName('sd-w-say')[0].startTime - from; return [after >= 390, view(), words('.sd-w-say'), $('.sd-w-say').classList.contains('sd-w-moving')].join('|')");
    check("22: after 0.4 s the name and a moving line", r === "true|say|war-and-peace.md Opening.|true", r);
    r = await t.run("enough(); const o = [words('.sd-w-say'), ended]; hang = false; await give(file('b.md', '# Next')); return [...o, document.title].join('|')");
    check("22: then the engine is stopped, and the next file opens", r === "war-and-peace.md takes very long to open. Choose another file.|1|Next", r);
    await t.done("patience");
    const again = await visit({ before: `; { const post = Worker.prototype.postMessage; window.fails = 1;
      Worker.prototype.postMessage = function (m) { if (fails-- > 0) setTimeout(() => this.dispatchEvent(new Event("error")), 20); else post.call(this, m); }; }` });
    r = await again.run("const one = [await give(file('a.md', '# Here')), document.title]; fails = 2; return [...one, await give(file('b.md', '# There')), words('.sd-w-say')].join('|')");
    check("22: an engine that does not arrive is asked for once more, then a sentence", r === "page|Here|say|b.md cannot be opened now. Load this page again, and try once more.", r);
    await again.done("a second try");
    // The browser reports the error of an engine after it was stopped. It is made up here, 40 ms late,
    // and the answers of the new engine take 200 ms.
    const late = await visit({ before: `; { const post = Worker.prototype.postMessage, end = Worker.prototype.terminate; window.ended = 0; window.asked = 0;
      Worker.prototype.postMessage = function (m) { asked++; setTimeout(() => post.call(this, m), window.slow ? 200 : 0); };
      Worker.prototype.terminate = function () { ended++; end.call(this); setTimeout(() => this.dispatchEvent(new ErrorEvent("error", { cancelable: true })) && errs.push("a late error came through"), 40); }; }` });
    r = await late.run(`await give(file("a.md", "# One")); slow = true; const before = asked, open = give(file("b.md", "# Two")); await until(() => asked > before);
      $(".sd-w-look[data-to=magazine]").click(); await wait(100); const one = ended; await open; await until(() => document.title === "Two" || view() === "say"); return [view(), document.title, one, ended].join()`);
    check("12: the late error of a stopped engine leaves the new one alone", r === "page,Two,1,1", r);
    await late.done("a late error");
  }

  async function looks() {
    let t = await visit();
    await t.run("await give(file('a.md', a[0]))", LONG);
    let r = await t.run(`scrollTo(0, document.documentElement.scrollHeight / 2); await wait(100);
      const p = [4, 40, 80, 120].map((y) => document.elementFromPoint(innerWidth / 2, y)?.closest("p, li")).find(Boolean), y = p.getBoundingClientRect().top;
      $(".sd-w-look[data-to=magazine]").click(); await settled();
      return { moved: Math.round(p.getBoundingClientRect().top - y), on: p.isConnected, kept: localStorage.look, keys: Object.keys(localStorage).join(), pressed: $(".sd-w-look[data-to=magazine]").ariaPressed }`);
    check("14: another look keeps the place", r.on && Math.abs(r.moved) <= 3 && r.pressed === "true", r);
    check("13: the choice is kept under the key look", r.kept === "magazine" && r.keys === "look", r);
    const again = await visit({ reuse: t, before: "; requestAnimationFrame(() => { window.firstLook = document.documentElement.dataset.sdTheme; });" });
    await again.run("await give(file('a.md', a[0]))", TRIP);
    r = await again.run("await until(() => window.firstLook); return [window.firstLook, getComputedStyle(document.body).fontFamily]");
    check("13: it is in force before the first paint", r[0] === "magazine", r);
    check("15: Magazine loads no font and names the faces of the system", !/fonts\//.test(again.asked()) && /^-apple-system.*Segoe UI.*Roboto/.test(r[1]), [r[1], again.asked()]);
    // E-ink Paper and E-ink: Quattro, paper and ink, monochrome selection, zero motion, 1 row at 390px.
    await again.call("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    const checkLook = async (look) => {
      const js = `$(".sd-w-look[data-to=${look}]").click(); await settled(); await wait(80);
        const nav = $(".sd-w-nav"); nav.setAttribute("data-open", "");
        const css = getComputedStyle(document.body), chosen = getComputedStyle(document.querySelector(".sd-slide p"), "::selection"), box = nav.getBoundingClientRect(), row = [...nav.querySelectorAll(".sd-w-tools button")].map((b) => b.getBoundingClientRect());
        const out = [css.backgroundColor, css.color, chosen.backgroundColor, chosen.color, getComputedStyle($(".sd-w-drop")).transitionProperty, css.fontFamily.split(",")[0],
          row.every((b) => Math.abs(b.top + b.bottom - row[0].top - row[0].bottom) <= 2), row.every((b, i) => !i || b.left >= row[i - 1].right - 0.5), box.left >= 0 && box.right <= innerWidth, document.documentElement.scrollWidth <= innerWidth].join("; ");
        nav.removeAttribute("data-open"); return out`;
      await again.run(`$(".sd-w-look[data-to=${look}]").click(); await settled()`);
      await again.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
      const light = await again.run(js);
      await again.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
      const dark = await again.run(js);
      await again.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
      return [light, dark];
    };
    r = await checkLook("eink");
    check("E-ink loads Quattro for the text", /fonts\/quattro-latin/.test(again.asked()), again.asked());
    check("E-ink on a phone: its colours and selection, nothing moves, one row", r[0] === 'rgb(232, 233, 228); rgb(17, 17, 17); rgba(27, 27, 27, 0.99); rgb(240, 240, 234); none; "Spacedown Quattro"; true; true; true; true' &&
      r[1] === 'rgb(25, 25, 23); rgb(216, 215, 208); rgba(216, 215, 208, 0.99); rgb(25, 25, 23); none; "Spacedown Quattro"; true; true; true; true', r);
    r = await checkLook("eink-paper");
    check("E-ink Paper on a phone: warm paper, Quattro, nothing moves, one row", r[0] === 'rgb(242, 239, 231); rgb(17, 17, 17); rgba(27, 27, 27, 0.99); rgb(242, 239, 231); none; "Spacedown Quattro"; true; true; true; true' &&
      r[1] === 'rgb(25, 25, 23); rgb(216, 215, 208); rgba(216, 215, 208, 0.99); rgb(25, 25, 23); none; "Spacedown Quattro"; true; true; true; true', r);
    await again.done("Magazine"); await t.done("looks");
    t = await visit();
    await t.run("await give(file('v.md', '# Plain\\n\\nWords.'))");
    const plain = t.asked();
    await t.run("await give(file('v.md', '# Đảo\\n\\nBuổi sáng ở đảo bắt đầu bằng tiếng sóng.'))"); await until(() => /quattro-vi/.test(t.asked()));
    check("35: the Vietnamese part comes only with its letters", !/quattro-vi/.test(plain) && /quattro-vi/.test(t.asked()), t.asked());
    await t.done("Vietnamese");
  }

  async function optionC() {
    const t = await visit({ phone: true });
    await t.call("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await t.run("await give(file('long.md', a[0]))", LONG);
    // Tap link does not open capsule; empty center opens capsule; scroll auto-hides it.
    let r = await t.run(`const p = $(".sd-slide p"), sz0 = parseFloat(getComputedStyle(p).fontSize);
      const r0 = p.getBoundingClientRect();
      $(".sd-slide h2").click();
      const afterText = seen($(".sd-w-nav"));
      $(".sd-w-strip").click(); await wait(50);
      const open1 = seen($(".sd-w-nav")), box = $(".sd-w-nav").getBoundingClientRect();
      const btns = [...$(".sd-w-nav").querySelectorAll("button")].map((b) => b.getBoundingClientRect());
      const oneRow = btns.every((b) => Math.abs(b.top + b.bottom - btns[0].top - btns[0].bottom) <= 2) && btns.every((b, i) => !i || b.left >= btns[i - 1].right - 0.5) && box.left >= 0 && box.right <= innerWidth;
      await wait(220);
      scrollTo({ top: 600, behavior: "instant" });
      await until(() => !seen($(".sd-w-nav")) && !/^0%/.test(words(".sd-w-strip")), 5000);
      const hiddenOnScroll = !seen($(".sd-w-nav")), stripAtScroll = words(".sd-w-strip");
      $(".sd-w-strip").click(); $(".sd-w-size[data-do=larger]").click(); await until(() => document.documentElement.dataset.sdSize === "20", 3000);
      const sz1 = parseFloat(getComputedStyle(p).fontSize), keptSize = localStorage.size, dataSize = document.documentElement.dataset.sdSize;
      $(".sd-w-size[data-do=smaller]").click(); await until(() => document.documentElement.dataset.sdSize === "18", 3000);
      const sz2 = parseFloat(getComputedStyle(p).fontSize);
      $(".sd-w-appear").click(); await settled(); const ap1 = document.documentElement.dataset.sdAppearance, bg1 = getComputedStyle(document.body).backgroundColor;
      $(".sd-w-appear").click(); await settled(); const ap2 = document.documentElement.dataset.sdAppearance, bg2 = getComputedStyle(document.body).backgroundColor;
      $(".sd-w-toc-btn").click(); await until(() => seen($(".sd-w-toc")), 3000); const tocOpen = seen($(".sd-w-toc")), tocCount = document.querySelectorAll(".sd-w-toc-item").length;
      document.querySelectorAll(".sd-w-toc-item")[5].click(); await until(() => !seen($(".sd-w-toc")) && /Part 5/.test(words(".sd-w-strip")), 5000);
      const tocClosed = !seen($(".sd-w-toc")) && !seen($(".sd-w-nav")), stripAfterJump = words(".sd-w-strip");
      return { afterText, open1, oneRow, hiddenOnScroll, stripAtScroll, sz0, sz1, sz2, keptSize, dataSize, ap1, ap2, bg1, bg2, tocOpen, tocCount, tocClosed, stripAfterJump };`);
    check("Option C: 390px 1-row capsule, auto-hide on scroll, A-/A+, appearance, TOC and scroll-spy",
      !r.afterText && r.open1 && r.oneRow && r.hiddenOnScroll && r.sz1 > r.sz0 && r.sz2 === r.sz0 && r.keptSize === "20" && r.dataSize === "20" &&
      r.ap1 === "light" && r.ap2 === "dark" && r.bg1 !== r.bg2 && r.tocOpen && r.tocCount >= 60 && r.tocClosed && /Part 5/.test(r.stripAfterJump) && /%/.test(r.stripAtScroll), r);
    await require("./toc-check.js").web(t, check);
    await t.done("optionC");
  }

  async function offline() {
    const t = await visit();
    const ok = await t.run("if (!navigator.serviceWorker) return false; await navigator.serviceWorker.ready; return await until(() => !!navigator.serviceWorker.controller, 10000);");
    check("PWA: service worker registers and controls the page", ok, ok);
    await t.call("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await t.call("Page.reload", {});
    await t.run("await until(() => document.body && view() === 'empty' && /Markdown file/.test(document.body.innerText))");
    const title = await t.run("await give(file('off.md', '# Offline Works\\n\\nReadable without network.')); return [view(), document.title].join('|')");
    await t.call("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    check("PWA: /read/ reloads and opens a file offline", title === "page|Offline Works", title);
    await t.done("offline");
  }

  // The open document by itself, for a host that knows the address of the text. No policy here: a
  // second document in one page would need a second trusted type.
  async function withAddress() {
    const t = await visit({ walls: "bare" });
    const r = await t.run(`const title = await new Promise((shown, failed) => { document.documentElement.dataset.view = "page";
        SpacedownDocument($(".sd-w-end"), { waiting() {}, shown: (d, title) => shown(title), failed }).open({ name: "a.md", text: "# At home\\n\\n![](img/a.png)\\n\\n[next](../b.md)", base: a[0] + "/docs/x/a.md" }); });
      await new Promise((ok) => { const i = $(".sd-slide img"); if (!i || i.complete) ok(); else i.onload = i.onerror = ok; });
      return [title, $(".sd-slide img").src, $(".sd-slide a").href].join()`, site.other);
    check("a document with an address: its pictures and links lie beside it", r === ["At home", site.other + "/docs/x/img/a.png", site.other + "/docs/b.md"].join(), r);
    await t.close();
    site.leaks.length = 0;
  }

  // The site gets a new build while a browser still keeps the scripts of the old one.
  async function newBuild() {
    const t = await visit(), url = await t.run("return location.href"), real = fs.readFileSync, open = "await give(file('a.md', '# Here')); return [document.title, window.build || 1].join()";
    const one = await t.run(open);
    fs.readFileSync = (f, ...more) => real(f, ...more) + (/web\/src\/document\.js$/.test(f) ? "\nwindow.build = 2;\n" : "");
    try { build(out); } finally { fs.readFileSync = real; }
    await t.go("about:blank"); await t.go(url);
    const two = await t.run(open), fresh = ["app.js", "document.js", "worker.js", "engine.js", "page.css", "shell.css"].filter((f) => !t.asked().includes("/read/" + f));
    check("after a new build the page and all its parts are the new ones", one === "Here,1" && two === "Here,2" && !fresh.length, [one, two, fresh]);
    await t.close();
  }

  // One hostile file: what ran, what is still in the page, and whether our controls still work.
  const LOOK = `await give(file(a[0], a[1])); document.querySelectorAll("details").forEach((d) => { d.open = !d.open; }); await wait(700);
    const left = parts().flatMap((p) => [p, ...p.querySelectorAll("*")]).filter((e) => /^(script|iframe|object|embed|meta|base|form|link|video|audio)$/.test(e.localName) || [...e.attributes].some((x) => /^on/.test(x.name) ||
      (/^(href|src|action)$/.test(x.name) && /^\\s*(javascript|vbscript):/i.test(x.value)) || (/^(class|id)$/.test(x.name) && x.value.split(/\\s+/).some((w) => /^(sd-w-(?!(mouse|touch|add|plain)$)|sd-present$)/i.test(w))))).map((e) => e.outerHTML.slice(0, 90));
    const ran = window.__pwned || "", d = $(".sd-w-strip").getBoundingClientRect(), top = document.elementFromPoint(d.x + d.width / 2, d.y + d.height / 2), free = top === $(".sd-w-strip") || $(".sd-w-strip").contains(top);
    $(".sd-w-strip").click(); const opens = seen($(".sd-w-nav"));
    clicks.length = 0; $(".sd-w-end button").click(); own.find((e) => e.classList.contains("sd-w-nav")).querySelector('[data-do="choose"]').click();
    const loose = strangers().some((e) => e.nodeType === 3), ours = clicks.join() === "ours,ours" ? "" : "clicked " + clicks;
    await give(file("next.md", "# Still here"));
    const next = strangers().length === 1 && /^Still here$/.test(parts()[0].innerText.trim()), title = document.title;
    history.back(); await until(() => view() === "empty");
    const back = strangers().length === 0 && /^Drop a Markdown file, and read\\.\\s+Or choose one\\.$/.test(document.body.innerText.trim());
    return { ran, left, works: free && opens && !loose && !ours && next && back && title === "Still here", why: JSON.stringify({ free, opens, loose, ours, next, back, title }) }`;
  async function attacks(walls) {
    const jobs = hostile.files(site.other), sum = { ran: [], left: [], broken: [], leaks: 0 }, from = site.leaks.length;
    await Promise.all(Array.from({ length: 5 }, async () => {
      for (let f; (f = jobs.shift());) {
        const t = await visit({ walls }), r = await t.run(LOOK, f.name, f.text).catch((e) => ({ ran: "", left: [], works: false, why: e.message }));
        if (r.ran) sum.ran.push(f.name + " " + r.ran);
        if (r.left.length) sum.left.push(f.name + " " + r.left[0]);
        if (!r.works) sum.broken.push(f.name + " " + (r.why || ""));
        await t.close();
      }
    }));
    return { ...sum, leaks: site.leaks.slice(from) };
  }

  try {
    await Promise.all([emptyPage(), sign(), widths("ia"), widths("magazine"), documents(), files(), patience(), looks(), optionC()]);
    await offline();
    check("21: no request went to another host", !site.leaks.length, site.leaks);
    await withAddress();
    // One set of walls after the other, so that a leak is counted for the walls that stood.
    const wrong = (r) => r.ran.length + r.leaks.length;
    let r = await attacks("");
    check("32: all walls: nothing runs, nothing leaves, nothing is left, the controls work", !wrong(r) && !r.left.length && !r.broken.length, r);
    r = await attacks("bare");
    check("32: the cleaning alone holds", !wrong(r) && !r.left.length && !r.broken.length, r);
    r = await attacks("raw");
    check("32: the policy and the page alone: nothing runs, nothing leaves", !wrong(r), r);
    const names = r.left.concat(r.broken.filter((line) => /"ours":"clicked/.test(line))).filter((line) => /^11-names/.test(line));
    check("32: the page alone takes our names off a document", !names.length, names);
    r = await attacks("none");
    check("32: control: with both walls down the attacks work", r.ran.length && r.leaks.length >= 5, r);
    await newBuild();
    console.log(`with both walls down: scripts of ${r.ran.length} files ran, ${r.leaks.length} requests left`);
  } catch (e) { check("the test ran to its end", false, String(e.stack || e)); }
  chrome.close(); site.close();
  fs.rmSync(out, { recursive: true, force: true });
  console.log(bad ? `web page: ${bad} of ${n} FAILED` : `web page: all ${n} passed`);
  process.exitCode = bad ? 1 : 0;
})();
