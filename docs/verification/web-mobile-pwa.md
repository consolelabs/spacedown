# Mobile Option C controls, offline PWA, and Safari WebKit fixes

The web reader (`/read/`) and the browser extension (`web/extension/`) now use Option C reading controls with four looks (`ia`, `magazine`, `eink-paper`, `eink`), a fixed bottom safe-area progress strip, a single-row floating capsule (`A-`/`A+`, `System`/`Light`/`Dark`, TOC popover, `Open` or `Save .md` + `Original`), guarded keyboard shortcuts (`j`, `k`, `t`, `[`, `o`, `Esc`), and zero motion for both E-ink looks. `/read/` adds an offline PWA (`manifest.webmanifest`, `sw.js`, and `manifest-src 'self'` with strict `connect-src 'none'`). The extension adds Safari MV3 compatibility (`--safari` manifest flag without `minimum_chrome_version` or `importScripts`, lazy `pele.js` loading, `chrome.storage.session` saving state, inline toast fallback when `action.openPopup` is unavailable, `isAllowedFileSchemeAccess` guard, feature-detected `root.getSelection` fallback, and `navigator.share` file export on iOS WebKit). No proof images are committed; browser tests on a real VM and `mac-check` run after rebasing onto `contract/eink-ia-tones` once `spacedown1` is free.

## Green run

```
Command: node web/test/build-test.js
Exit: 0
Output: web build: all 60 passed (first visit 225 KB, 47 dangers with the cleaning off, 0 with it)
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
Output: extension (safari): /tmp/sd-safari-check
        bg has importScripts: false
        worker has importScripts: false
        manifest omits minimum_chrome_version; background.scripts = ["engine.js", "worker.js", "background.js"], persistent = false
Verdict: PASS
```

```
Command: bash scripts/tests.sh --static
Exit: 0
Output: ok    syntax (0s) 41 scripts parse under /bin/bash
        ok    actionlint (0s) actionlint: clean
        ok    kit-hook (1s) failures: 0
        ok    check-list (1s) failures: 0
        ok    ci-summary (1s) failures: 0
        ok    release-all (3s) failures: 0
        ok    mac-check (5s) failures: 0
        ok    repo-guard (7s) failures: 0
        tests: 8 parts, 0 failed
Verdict: PASS
```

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
```

## Not shown

- Browser tests (`node web/test/browser-test.js`, `node web/extension/test/browser-test.js`) and `scripts/mac-check.sh` were intentionally skipped in this phase because `spacedown1` is in use by the parallel `contract/eink-ia-tones` worker. Run them after rebasing onto `contract/eink-ia-tones` (and update `web/test/browser-test.js` E-ink font assertions when `contract/eink-ia-tones` replaces Georgia with iA Writer Quattro).
- Real iPhone/iPad Safari Web Extension device verification (fonts in closed shadow DOM, `navigator.share` sheet, safe-area inset sizing) happens in Phase 2.
