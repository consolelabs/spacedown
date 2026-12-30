# The E-ink look

A third look beside Quattro and Magazine, in the Quick Look preview, the window of the app, the web page, the browser extension, the CLI and the MCP server: a serif in dark ink on matte grey, thin lines, no colour, nothing that moves. By a decision of the owner the pictures are not in the repo; the tables say what was seen. What is open stands under "Not shown".

## Green run

The parts that open a browser or a window ran in a test machine (macOS 27.3.1), the others on a Mac.

```
Command: node web/test/build-test.js && node web/test/browser-test.js
Exit: 0
Output: web build: all 50 passed (first visit 221 KB, 47 dangers with the cleaning off, 0 with it)
        web page: all 79 passed
Verdict: PASS
```

```
Command: node web/extension/test/build-test.js && node web/extension/test/browser-test.js
Exit: 0
Output: extension build: 10 passed
        extension browser: 22 passed, 0 failed, 56 s
Verdict: PASS
```

```
Command: node integrations/safari/quick-look/test-changes.js (with a browser)
Exit: 0
Output: changes: PASS
Verdict: PASS
```

```
Command: bash tests/smoke.sh --only <section>, one section at a time
Exit: 0 for each section but quicklook
Output: cli 35, chrome 24, render 22, fonts 2, docx 10, polish 7, skim 6, reading 21, parity 2, bundle 7, notary 4, layout 1, shot 9, katex 8, xray 1, present 1, mcp 28: all passed
        quicklook: 15 passed, 1 FAILED, "preview host suite failed"
Verdict: PASS but for one check that cannot run there: the test machine has no Swift compiler. The same suite on a Mac is the next block.
```

```
Command: bash integrations/safari/quick-look/test-host.sh; node integrations/safari/quick-look/test-{look,diagrams,opening,marks,speed}.js; bash tests/reading-tab-test.sh; bash tests/space-bar-test.sh; bash tests/app-menu-test.sh; bash tests/place-service-test.sh
Exit: 0 for each
Output: page host: PASS
        look: PASS, opening: PASS, test-speed: all passed
        reading-tab-test: all 110 passed
        space-bar-test: all 62 passed
        app menu: PASS
        place-service: PASS (15 checks)
Verdict: PASS
```

The app was built in its three forms: normal, store (`BUNDLE_CLI=0`) and `--with-safari`.

```
Command: bash scripts/tests.sh --app, before and after
Exit: 0
Output: before: app 3470245 bytes, dmg 1879198 bytes
        after:  app 3479697 bytes (budget 3528000), dmg 1883894 bytes (budget 1966000)
Verdict: PASS
```

## Measured in the real preview

A page 820 points wide, opened from Finder with the space bar, in the E-ink look.

| Scroll bar | Appearance | Left / right |
|---|---|---|
| always | light | 68 / 68 |
| always | dark | 68 / 68 |
| when scrolling | light | 68 / 68 |
| when scrolling | dark | 68 / 68 |

The page of four paragraphs is 754 points high in a browser at 820 points, and `opening.js` guesses 754.

## Seen

| What | Seen |
|---|---|
| Vietnamese in Georgia: "Định hướng 2027", "chữ ệ, ộ, ự, ẫ, ướ, ượ", upright, bold and italic | every letter in one face, no letter of another font |
| Selected text, light and dark | solid ink with light letters, and the other way round; no blue |
| Table bars, code, a callout, a quote, a mark, a diagram, a picture, the sign of a change | ink and greys, light and dark |
| General in the window, light and dark | three pages of one size, no name cut; with an older theme four, "Thinking Machines serif" on two lines |
| Tab, the arrow keys and Space on the three pages | the ring moves, Space picks; the accessibility names are Quattro, Magazine, E-ink, and the one in use is selected |
| The web page 390 points wide, light and dark | no sideways scroll, three times Aa and "Open another" in one row |
| The extension 390 points wide, light and dark, and 1100 | five buttons in one row from 40 to 321 points, none over another |

Mended after looking: the frame of a diagram stood tight around it and out of line with the column, and the strip of a scroll bar that always shows was white beside the grey page of the browser.

Paper grain was tried on `html` in the real preview and left out. The panel keeps a flat strip at its edge, so the grain began at a visible seam, and it made the ground darker (mean 227 for 232).

## Negative control

Each edit was made on its own and taken back; the last one in a copy.

| Mutation | Command | Exit | Output |
|---|---|---|---|
| the paper of E-ink white | `node integrations/safari/quick-look/test-look.js` | 1 | FAIL: E-ink: the paper, ink and code colours |
| Iowan Old Style as the first face | the same | 1 | FAIL: E-ink: the first face has every letter of Vietnamese |
| the selection a clear blue | the same | 1 | FAIL: E-ink: no colour has a hue; selected text is ink turned over, light and dark |
| the mark yellow | the same | 1 | FAIL: E-ink: no colour has a hue |
| `transition: none` taken out | the same | 1 | FAIL: E-ink: nothing moves, and only there |
| the frame of a diagram as wide as the diagram | the same | 1 | FAIL: E-ink: the frame of a diagram is as wide as the column at least |
| lines of 2.4 in the guess of the height | `node integrations/safari/quick-look/test-opening.js` | 1 | FAIL: all seven themes are guessed within 15 percent |
| E-ink taken out of the window | `bash tests/reading-tab-test.sh` | 1 | FAIL: three looks for everybody: Quattro, Magazine and E-ink |
| the selection a clear blue | `node web/test/browser-test.js` | 1 | FAIL: E-ink on a phone: its colours and selection, nothing moves, one row |

The new check of the scroll bar was red for a real reason too: the dialog of the extension cannot read the paper of the page inside it (`'auto'` for `'rgb(142, 142, 135) rgb(232, 233, 228)'`). It names the two greys now.

Verdict: RED, as expected, for each. Green again after the restore.

Two of the new checks in the web test were wrong at their first run and were mended: buttons with letters of 13 and 15 points start one point apart in one row, and the first "Aa" loads Quattro when the row opens. They now compare the middle of the buttons, and ask for fonts before the row opens.

## Reproduce

`bash scripts/check.sh` on a Mac. For the browser parts set `SPACEDOWN_TEST_BROWSER` and `BROWSER` to a Chromium browser; without them these tests are skipped and say PASS.

## Not shown

- macOS 13 to 26 and an Intel Mac.
- Windows, Linux and Android have no Georgia everywhere: there the next serif of the list is used. Not looked at.
- Paper and PDF: the rules are there, no page was printed in this look.
- `test-panel-network.js` needs a Swift compiler and a browser in one machine; the test machine has no compiler.
- VoiceOver itself was not run; its names were read through the accessibility interface.
