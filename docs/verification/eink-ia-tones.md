# E-ink in Quattro, on two grounds, and four looks two by two

The E-ink look has the faces and the spacing of Quattro now, not Georgia. It comes on warm paper (`eink-paper`) and on matte grey (`eink`), with one dark. General in the window shows the four looks in two rows. By a decision of the owner the pictures are not in the repo; the tables say what was seen.

## Green run

What opens a browser or the live preview ran in a test machine (macOS 27.3.1), the rest on a Mac.

```
Command: node integrations/safari/quick-look/test-{abbr,bars,boxdraw,contract,diagrams,look,marks,mdx,opening,outline,place,present,reading-off,reading,render,sanitize,speed,xray}.js
Exit: 0 for each
Output: look: PASS, diagrams: PASS, opening: PASS, and 15 more
Verdict: PASS
```

```
Command: bash tests/reading-tab-test.sh; bash tests/space-bar-test.sh; bash tests/app-menu-test.sh; bash integrations/safari/quick-look/test-host.sh
Exit: 0 for each
Output: reading-tab-test: all 123 passed
        space-bar-test: all 62 passed
        app menu: PASS
        page host: PASS
Verdict: PASS
```

```
Command: bash tests/smoke.sh --only <section>, in the test machine
Exit: 0 for each section but quicklook
Output: cli 35, chrome 24, render 22, fonts 2, docx 10, polish 7, skim 6, reading 21, parity 2, bundle 7, notary 4, layout 1, shot 9, katex 8, xray 1, present 1, mcp 28: all passed
        quicklook: 14 passed, 2 FAILED: the changes suite and the preview host suite
Verdict: the first was real: a check counted seven themes. Mended, and green in the next block. The second needs a Swift compiler, which the test machine lacks; it is green on a Mac above.
```

```
Command: node integrations/safari/quick-look/test-changes.js (with a browser, eight themes)
Exit: 0
Output: changes: PASS
Verdict: PASS
```

```
Command: swiftc -typecheck -target {arm64,x86_64}-apple-macos13.0 (the app)
Exit: 0 for each
Output: 0 errors, 0 warnings
Verdict: PASS
```

```
Command: node web/test/build-test.js; node web/extension/test/build-test.js; node web/extension/test/browser-test.js; node web/test/browser-test.js
Exit: 0, 0, 0, 1
Output: web build: all 50 passed; extension build: 10 passed; extension browser: 22 passed, 0 failed
        web page: 2 of 79 FAILED: "E-ink loads no font of ours for the text" and "E-ink on a phone: its colours and selection, nothing moves, one row"
Verdict: the two asked for Georgia and for no font of ours. They ask for Quattro now, and are green in the next block. Nothing else in web/ changed.
```

```
Command: node web/test/browser-test.js, after the change of the two checks
Exit: 0
Output: web page: all 79 passed
Verdict: PASS
```

The app was built in its three forms: normal, store (`BUNDLE_CLI=0`) and `--with-safari`.

```
Command: bash scripts/tests.sh --app
Exit: 0
Output: before: app 3479697 bytes, dmg 1883894 bytes
        after:  app 3480635 bytes (budget 3528000), dmg 1890547 bytes (budget 1966000)
Verdict: PASS
```

## The other looks

The 34 rules of `ql-settings.css` that are not for E-ink are the same as on `main`, in the same order: a script compared both files. `test-look.js` now holds their count and their sum, and reads every part of every selector. Before, it looked only at rules that named E-ink, so a rule that lost its theme passed.

## Seen in the live preview and the window

| What | Seen |
|---|---|
| `eink-paper` and `eink`, light, scroll bar always | Quattro with every Vietnamese letter; callout, code and diagram on one ground, a step darker than the paper |
| Dark | the same shape on `#191917`; a marked word in a soft heading is in full ink |
| Bars in a table | a thin line of ink on its track, below the number |
| Diagram | ink lines, boxes in the paper of the page |
| General, light and dark | four pages in two rows, 225 points wide, no name cut |
| General with an older theme | one low row below the four, with its small page and its name |
| Accessibility names | Quattro, Magazine, E-ink Paper (selected), E-ink |
| Restore defaults | Quattro is picked again |
| Height of the page of four paragraphs at 820 points | 897 in a browser, 896 guessed, both grounds |

Mended after looking: the grey filter made the boxes of a diagram a cold white on warm paper.

## Negative control

Each edit was made on its own in a copy.

| Mutation | Command | Exit | Output |
|---|---|---|---|
| none | `node test-look.js` | 0 | look: PASS |
| `h3 { font-style: italic; }` added for every theme | the same | 1 | FAIL: no rule of it reaches another look, and the rules of the others are the known ones |
| the h1 rule of E-ink without its theme | the same | 1 | the same check |
| `mark, h3` in an E-ink rule | the same | 1 | the same check, and the one for marked text |
| Quattro named beside E-ink in `:is()` | the same | 1 | the same check |
| a value of Magazine changed | the same | 1 | the same check |
| the bright callout | the same | 1 | FAIL: a callout, code and a diagram have one ground |
| Georgia | the same | 1 | FAIL: the faces, the width and the spacing of Quattro |
| marked text in the colour around it | the same | 1 | FAIL: also a marked word in soft text |
| a yellow mark | the same | 1 | FAIL: no colour has a hue |
| white boxes in a diagram | `node test-diagrams.js` | 1 | FAIL: the boxes have the paper of the page |
| lines of 2.4 in the guess of the height | `node test-opening.js` | 1 | FAIL: all eight themes are guessed within 15 percent |
| `eink-paper` out of the list of themes | `node test-diagrams.js` | 1 | FAIL: eink-paper: ink and paper of the theme |

Verdict: RED, as expected, for each.

## Not shown

- The web page and the browser extension offer `eink` alone until their own pull request adds `eink-paper`. They take the new look of `eink` from the same style sheet.
- macOS 13 to 26 and an Intel Mac; the code was type-checked for macOS 13.
- A printed page in this look.
- The store and `--with-safari` forms were built, not opened.
- The arrow keys were tested as a function over both layouts, not pressed in a live window. VoiceOver itself was not run.
