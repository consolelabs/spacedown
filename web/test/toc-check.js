// toc-check.js: Note 1 browser checks ensuring TOC entries and strip stay live after look or appearance changes.
async function web(t, check) {
  const r = await t.run(`const sc = document.scrollingElement || document.documentElement;
    const openNav = async () => { if (!seen($(".sd-w-nav"))) $(".sd-w-strip").click(); await until(() => seen($(".sd-w-nav")), 2000); };
    const openToc = async () => { await openNav(); if (!seen($(".sd-w-toc"))) $(".sd-w-toc-btn").click(); await until(() => seen($(".sd-w-toc")), 2000); };
    const h5 = document.querySelectorAll(".sd-slide h2")[4];
    await openNav(); $(".sd-w-look[data-to=eink-paper]").click(); await until(() => !h5.isConnected, 5000); await settled();
    const h5b = document.querySelectorAll(".sd-slide h2")[4];
    await openToc(); document.querySelectorAll(".sd-w-toc-item")[5].click(); await until(() => !seen($(".sd-w-toc")), 2000);
    await openNav(); $(".sd-w-appear").click(); await until(() => !h5b.isConnected, 5000); await settled();
    scrollTo({ top: 0, behavior: "instant" });
    const topStrip = await until(() => /A long walk/.test(words(".sd-w-strip")), 1500);
    await openToc(); document.querySelectorAll(".sd-w-toc-item")[5].click(); await until(() => !seen($(".sd-w-toc")), 2000);
    const after5 = { y: sc.scrollTop, strip: /Part 5/.test(words(".sd-w-strip")), active: document.activeElement.isConnected && /Part 5/.test(document.activeElement.textContent) };
    scrollTo({ top: 0, behavior: "instant" }); await settled();
    await openToc(); document.querySelectorAll(".sd-w-toc-item")[0].click(); await until(() => !seen($(".sd-w-toc")), 2000);
    const h0 = $(".sd-slide h1");
    await openNav(); $(".sd-w-look[data-to=magazine]").click(); await until(() => !h0.isConnected, 5000); await settled();
    scrollTo({ top: 2000, behavior: "instant" }); await settled();
    await openToc(); document.querySelectorAll(".sd-w-toc-item")[0].click(); await until(() => !seen($(".sd-w-toc")), 2000);
    const after0 = { y: sc.scrollTop, strip: /A long walk/.test(words(".sd-w-strip")), active: document.activeElement.isConnected && /A long walk/.test(document.activeElement.textContent) };
    return { topStrip, after5, after0 };`);
  check("Option C: TOC entries stay live after look and appearance switches",
    r.topStrip && r.after5.y > 400 && r.after5.strip && r.after5.active && r.after0.y <= 80 && r.after0.strip && r.after0.active, r);
}

function ext(test, assert, LINE) {
  test("TOC entries stay live after look and appearance switches", async (b, s) => {
    const ps = (t, k) => Array.from({ length: k }, (_, i) => `${t} ${i}. ${LINE.repeat(2)}`).join("\n\n");
    s.extra["/docs/toc.md"] = ["text/plain; charset=utf-8", `# One\n\n${ps("Paragraph", 30)}\n\n## Two\n\n${ps("After", 12)}`];
    const p = await b.open(s.url + "/docs/toc.md");
    try {
      assert(await p.read(), "it did not open");
      const openNav = async () => { if (!(await p.ours("return root.querySelector('.sd-w-nav').hasAttribute('data-open')"))) await p.click(".sd-w-strip"); await p.until("return root.querySelector('.sd-w-nav').hasAttribute('data-open')"); };
      const openToc = async () => { await openNav(); if (await p.ours("return root.querySelector('.sd-w-toc').hidden")) await p.click("[data-do=toc]"); await p.until("return !root.querySelector('.sd-w-toc').hidden"); };
      await openToc(); await p.click(".sd-w-toc-item[data-to='0']"); assert(await p.until("return root.querySelector('.sd-slide h1').hasAttribute('tabindex')"), "h1 tabindex");
      await openNav(); await p.click("[data-to=eink-paper]"); assert(await p.until("return root.querySelector('html').dataset.sdTheme === 'eink-paper' && !root.querySelector('.sd-slide h1').hasAttribute('tabindex')"), "eink-paper replaced h1");
      await p.ours("root.querySelector('dialog').scrollTop = 1500"); await openToc(); await p.click(".sd-w-toc-item[data-to='0']");
      assert(await p.until("return root.querySelector('dialog').scrollTop <= 80 && /One/.test(root.querySelector('.sd-w-strip').textContent)"), "jump One after look switch");
      await openToc(); await p.click(".sd-w-toc-item[data-to='1']"); assert(await p.until("return root.querySelector('dialog').scrollTop > 400 && root.querySelector('.sd-slide h2').hasAttribute('tabindex')"), "jump Two");
      await openNav(); await p.click("[data-do=appearance]"); assert(await p.until("return root.querySelector('html').dataset.sdAppearance === 'light' && !root.querySelector('.sd-slide h2').hasAttribute('tabindex')"), "appearance replaced h2");
      await p.ours("root.querySelector('dialog').scrollTop = 0"); assert(await p.until("return /One/.test(root.querySelector('.sd-w-strip').textContent)", 3000), "strip updated after appearance switch");
      await openToc(); await p.click(".sd-w-toc-item[data-to='1']"); assert(await p.until("return root.querySelector('dialog').scrollTop > 400 && root.querySelector('.sd-slide h2').hasAttribute('tabindex')"), "jump Two after appearance switch");
      await openNav(); await p.click("[data-to=magazine]"); assert(await p.until("return root.querySelector('html').dataset.sdTheme === 'magazine' && !root.querySelector('.sd-slide h2').hasAttribute('tabindex')"), "magazine replaced h2");
      await p.ours("root.querySelector('dialog').scrollTop = 0"); await openToc(); await p.click(".sd-w-toc-item[data-to='1']");
      assert(await p.until("return root.querySelector('dialog').scrollTop > 400 && /Two/.test(root.querySelector('.sd-w-strip').textContent)"), "jump Two after look switch");
    } finally { await p.close(); await b.background("chrome.storage.local.clear()"); }
  });
}

module.exports = { web, ext };
