# Corrections to the facts for the Reading settings

Follow-up to the contract for the Reading settings. A picture whose address holds an HTML entity (`a&amp;b.png` for the file `a&b.png`) was reported as missing. The core now decodes the address before it asks the host, and the preview decodes it before it reads the file.

Also corrected:

- `SD.headings` reads a hostile document in one pass; an unclosed formula or tag made it quadratic.
- The last change is that of the document, not of a link to it, and the core never gives one after `now`.
- The memory just written is never dropped, also after a wrong clock.
- A memory over 1 MB takes the earlier one with it.
- The limit of the window height to the screen and `bodyOnly` of the browser page have a test.

## Green run

```
Command: node integrations/safari/quick-look/test-contract.js
Exit: 0
Output: ok: the host gets the decoded address of a picture, the key stays as written
  contract: PASS
Verdict: PASS

Command: bash integrations/safari/quick-look/test-host.sh
Exit: 0
Output: ok: a picture whose address holds an entity is found and shown
  ok: the memory just written stays, also when the others are dated ahead
  ok: a wish is kept on the screen, and never under 320
  host: PASS
  ok: page: only the body is bodyOnly
  ok: page: through a link, the last change is that of the document
  page host: PASS
Verdict: PASS

Command: NO_INSTALL=1 bash integrations/build-safari.sh
Exit: 0
Output: .../Build/Products/Release/Spacedown.app
Verdict: PASS

Command: bash scripts/check.sh
Exit: 0
Output: smoke: all 194 passed
  check: 0 failed
Verdict: PASS
```

Body and CSS against `main` before the Reading settings, 12 documents, keys on and off: 24 comparisons, 0 differ. Nine hostile documents of about 400 to 900 KB each stay under the limit of 2 seconds in `test-contract.js`.

## Negative control

```
Command: node integrations/safari/quick-look/test-contract.js
Exit: 0 (green before the mutation)
Mutation: in newPage, ask(srcs.map(unescapeHTML)) becomes ask(srcs)
Exit: 1 (under the mutation)
Output: FAIL: the host gets the decoded address of a picture, the key stays as written
Restore: git checkout HEAD -- integrations/safari/quick-look/Resources/ql-render.js
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

Five more breaks, each restored after the run:

| Break | Command | Exit | Red check |
|---|---|---|---|
| the height is not kept on the screen | `test-host.sh` | 1 | a wish is kept on the screen, and never under 320 |
| the file just written counts among the old ones | `test-host.sh` | 1 | the memory just written stays |
| `bodyOnly` is always false | `test-host.sh` | 1 | page: only the body is bodyOnly |
| the date of the link | `test-host.sh` | 1 | page: through a link, the last change is that of the document |
| no limit to `now` | `test-contract.js` | 1 | a last change after now reads as now |

## The wide-table warning of --shot

The smoke check for the warning took its picture 1300 px wide, where the table will fit once tables may use the whole window. It now uses 420 px. Command each time: `bash tests/smoke.sh --only shot`.

| Tree | Exit | The check |
|---|---|---|
| this branch | 0 | ok, all 9 passed |
| this branch joined with the wide tables (#121) and the new measure of `--shot` | 0 | ok, all 9 passed |
| this branch, warning taken out of `bin/spacedown` | 1 | FAIL: --shot wide cell |

The first run on this branch, with the three trees at the same time on a busy Mac, had one other failure: the browser wrote no picture for the KaTeX check. Run alone, all 9 passed.
