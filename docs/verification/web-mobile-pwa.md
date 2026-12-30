# Mobile Option C controls, offline PWA, and Safari WebKit fixes

The web reader (`/read/`) and the browser extension (`web/extension/`) use Option C reading controls with four looks (`ia`, `magazine`, `eink-paper`, `eink`) flowing directly from `ql-settings.css` and `ql-render.js` on `main`, a fixed bottom safe-area progress strip (`21px` tall, `%`, minutes left at 230 wpm, active heading), a single-row floating capsule (`A-`/`A+`, `System`/`Light`/`Dark`, TOC popover, `Open` or `Save .md` + `Original`), guarded keyboard shortcuts (`j`, `k`, `t`, `[`, `o`, `Esc`), and zero motion for both E-ink looks. `/read/` adds an offline PWA (`manifest.webmanifest`, `sw.js`, and `manifest-src 'self'` with strict `connect-src 'none'`). The extension adds Safari MV3 compatibility (`--safari` manifest flag without `minimum_chrome_version` or `importScripts`, lazy `pele.js` loading, `chrome.storage.session` saving state, inline toast fallback when `action.openPopup` is unavailable, `isAllowedFileSchemeAccess` guard, feature-detected `root.getSelection` fallback, and `navigator.share` file export on iOS WebKit). Screenshots were inspected outside git.

## Green run

Non-browser checks ran locally on Mac; browser suites and 390x844 phone screenshots ran inside the `spacedown1` macOS VM.

```
Command: node web/test/build-test.js
Exit: 0
Output: web build: all 60 passed (first visit 224 KB, 47 dangers with the cleaning off, 0 with it)
Verdict: PASS
```

```
Command: node web/extension/test/build-test.js
Exit: 0
Output: extension build: 14 passed
Verdict: PASS
```

```
Command: node web/extension/build.js --safari /tmp/sd-safari-check
Exit: 0
Output: min_chrome: false bg: {"scripts":["engine.js","worker.js","background.js"],"persistent":false} bg_import: false w_import: false
Verdict: PASS
```

```
Command: bash scripts/tests.sh --static
Exit: 0
Output: tests: 8 parts, 0 failed
Verdict: PASS
```

```
Command: node web/test/browser-test.js (inside spacedown1 VM, commit 14dbe98)
Exit: 0
Output: with both walls down: scripts of 1 files ran, 10 requests left
        web page: all 83 passed
Verdict: PASS
```

```
Command: node web/extension/test/browser-test.js (inside spacedown1 VM, commit 656166c)
Exit: 0
Output: extension browser: 22 passed, 0 failed, 76 s
Verdict: PASS
```

## Seen (390x844 phone screenshots inside `spacedown1`)

| Check | Result |
|---|---|
| `1-web-phone-option-c.png` (`eink-paper`, EN + VI) | Zero top bar, `21px` bottom strip (`0% · 1 min · Định hướng 2027`), warm `#f2efe7` paper, `#e9e5db` callout, crisp Vietnamese `Spacedown Quattro` glyphs, `scrollWidth` 390 / 390 |
| `2-web-phone-capsule-toc.png` (scrolled, capsule + TOC) | Strip reads `31% · 1 min · Khách ghé đảo`; single-row capsule (`l:54 r:336 h:42`, `sameRow: true`, `noOverlap: true`), TOC popover sits cleanly above (`t:595 b:766`, 4 headings), zero horizontal overflow |

Two real issues caught and fixed during VM testing: `button.sd-w-strip { all: unset }` overrode `.sd-w-strip`'s `position: fixed` until lowered with `:where(...)`, and flex layout collapsed spaces around `·` until `.sd-w-sep` received `padding: 0 5px`.

## Negative control

Each mutation was applied against commit `87fa609` and restored with `git checkout HEAD -- <file>`.

```
Command: node web/test/build-test.js
Exit: 0 (green before the mutation)
Mutation: append @media (max-width: 890px) { .sd-w-nav { position: absolute; } } to web/src/shell.css
Exit: 1 (under the mutation)
Output: FAIL  shell.css never switches .sd-w-nav to position: absolute below 890px | web build: 1 of 60 FAILED
Restore: git checkout HEAD -- web/src/shell.css
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

```
Command: node web/test/build-test.js
Exit: 0 (green before the mutation)
Mutation: remove manifest-src 'self'; connect-src 'none'; from PAGE_POLICY in web/build.js
Exit: 1 (under the mutation)
Output: FAIL  the page has the policy of the rules: ... | web build: 1 of 60 FAILED
Restore: git checkout HEAD -- web/build.js
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

```
Command: node web/extension/test/build-test.js
Exit: 0 (green before the mutation)
Mutation: stop deleting minimum_chrome_version in safariManifest() in web/extension/build.js
Exit: 1 (under the mutation)
Output: FAIL safari build strips minimum_chrome_version and importScripts, loads pele lazily | extension build: 13 passed
Restore: git checkout HEAD -- web/extension/build.js
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

```
Command: node web/extension/test/build-test.js
Exit: 0 (green before the mutation)
Mutation: remove typeof root.getSelection === "function" guard in selectAll() in web/extension/src/page.js
Exit: 1 (under the mutation)
Output: FAIL page.js handles missing root.getSelection and uses navigator.share on iOS | extension build: 13 passed
Restore: git checkout HEAD -- web/extension/src/page.js
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

## Reproduce

```bash
node web/test/build-test.js
node web/extension/test/build-test.js
node web/extension/build.js --safari /tmp/sd-safari-check && trash /tmp/sd-safari-check
bash scripts/tests.sh --static
# Inside a macOS VM with SPACEDOWN_TEST_BROWSER set to Chromium:
node web/test/browser-test.js
node web/extension/test/browser-test.js
```

## Not shown

- Real iPhone/iPad Safari Web Extension device verification (font loading in closed shadow DOM, `navigator.share` sheet, safe-area inset sizing) happens in the next iOS packaging step.
- Real touch hardware swipe feel and standalone iOS home-screen PWA install flow were not exercised on a physical iPhone.
