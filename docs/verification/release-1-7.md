# Release 1.7.0

Quattro gets more air, the left and right sides of a page are equal also beside a scroll bar, and the app has one window in place of four. By a decision of the owner the pictures are not in the repo; the table says what was seen. What is open stands under "Not shown".

## Green run

The parts that open a browser or a window ran in a test machine (macOS 27.3.1), the others on a Mac.

```
Command: node web/test/build-test.js && node web/test/browser-test.js
Exit: 0
Output: web build: all 50 passed (first visit 219 KB, 47 dangers with the cleaning off, 0 with it)
        web page: all 77 passed
Verdict: PASS, with the scroll bar always shown
```

```
Command: node web/extension/test/build-test.js && node web/extension/test/browser-test.js
Exit: 0
Output: extension build: 10 passed
        extension browser: 22 passed, 0 failed, 55 s
Verdict: PASS
```

```
Command: node integrations/safari/quick-look/test-changes.js (with a browser)
Exit: 0
Output: changes: PASS
Verdict: PASS, with the scroll bar always shown
```

```
Command: bash tests/smoke.sh --only <section>, one section at a time
Exit: 0 for each section but quicklook
Output: cli 35, chrome 24, render 22, fonts 2, docx 10, polish 7, skim 6, reading 21, parity 2, bundle 7, notary 4, layout 1, shot 9, katex 8, xray 1, present 1, mcp: all passed
        quicklook: 1 FAILED, "preview host suite failed"
Verdict: PASS but for one check that cannot run there: the test machine has no Swift compiler. The same suite on a Mac is the next block.
```

```
Command: bash integrations/safari/quick-look/test-host.sh; bash tests/app-menu-test.sh; bash tests/space-bar-test.sh; bash tests/reading-tab-test.sh; bash tests/place-service-test.sh; bash scripts/tests.sh --static
Exit: 0 for each
Output: page host: PASS
        app menu: PASS
        space-bar-test: all 62 passed
        reading-tab-test: all 103 passed
        place-service: PASS (15 checks)
        tests: 8 parts, 0 failed
Verdict: PASS
```

The app was built in its three forms: normal, store (`BUNDLE_CLI=0`) and `--with-safari`.

## The sides, measured in the real preview

A page 820 points wide, opened from Finder with the space bar. Points from the edge of the page to the text.

| Theme | Scroll bar | 1.6.0, left / right | 1.7.0, left / right |
|---|---|---|---|
| Quattro | always | 73 / 90 | 81.5 / 81.5 |
| Quattro | hidden | 81.5 / 81.5 | 81.5 / 81.5 |
| Magazine | always | 34.5 / 51.5 | 51.5 / 51.5 |
| Magazine | hidden | 35 / 35 | 35 / 35 |

The page in the browser, 1300 wide with a scroll bar and the outline closed: 321.5 / 321.5. With the outline open the rule is off. At 390 points: 37 / 37.

## Seen in the test machine

| What | Seen |
|---|---|
| Preview | both looks, light and dark; lists with one to three digits, three levels, tasks; change bars; Present; the four older themes |
| Browser page | outline open and closed, a phone width, a PDF |
| Window | the four tabs in light and dark; the card in its three answers; the help sheet, and the sample it opens; a third theme page; the store form and the form with Safari |
| Start | first start, Settings and Welcome open General; About opens About; the red button ends the app |
| Dock click | a window in the Dock or behind comes back on its tab |
| Service "Copy with place" | the words are copied, 0 windows in 301 looks over 6 seconds, the app ends after 1 second |
| Keyboard and VoiceOver | Tab and the arrows pick a theme; every control has a name |

Mended while looking: the sample of the help sheet opened behind the window; General kept an empty strip below three theme pages; the numbers of Paper touched their text; on paper the first digit of "10." was cut off, also in 1.6.0; the line on top ran into X-ray on a narrow page; the dots of the web page lay over a line of Magazine at 861 points beside a scroll bar.

## Negative control

Each edit was made in a copy of the repo and taken back.

| Mutation | Command | Exit | Output |
|---|---|---|---|
| `scrollbar-gutter` taken out of `ql-reading.css` | `node integrations/safari/quick-look/test-look.js` | 1 | FAIL: the left side gives as much room as the scroll bar takes on the right, on screen only |
| `--ql-gap` of Quattro back to 1.15em | the same | 1 | FAIL: Quattro: lines 1.7, paragraphs 1.4em, list items .45em apart |
| `--ql-number` set to 0 | the same | 1 | FAIL: in WebKit the iA faces need that room |
| the indent of `ol` on paper taken out | the same | 1 | FAIL: on paper the numbers of a list have room for two digits, or three |
| an `Onboarding.swift` put back | `bash tests/app-menu-test.sh` | 1 | FAIL: something is left of an old window: Onboarding.swift |
| General as high with three theme pages as with two | `bash tests/reading-tab-test.sh` | 1 | FAIL: paper: General has its size ((540.0, 571.0), (540.0, 628.0)) |
| `keepPlace` lands 9 points off | the two browser tests | 1 | Passage 7. moved by -18.09; "14: another look keeps the place" and "20: ... the page does not move" FAIL |

Verdict: RED, as expected, for each.

Three checks of the browser tests were rewritten, because they held on to a point of the old spacing: they now follow one passage and measure it, and they count the room of a scroll bar.

## Reproduce

`bash scripts/check.sh` on a Mac. For the browser parts set `SPACEDOWN_TEST_BROWSER` and `BROWSER` to a Chromium browser; without them these tests are skipped and say PASS.

## Not shown

- macOS 13 to 26 and an Intel Mac. The padding for Safari before 18.2 was only tried on macOS 27.
- A small screen: `tests/reading-tab-test.sh` places the window on one of 500 points, nobody looked at it.
- The control "General as high as with two pages" does not cover the long name "Thinking Machines serif". It was only looked at.

## After the review: the menu bar with the sheet open, the window in the Dock, the app hidden

Seen in the test machine, with the real app:

| What | Seen |
|---|---|
| The help sheet is open, then About in the menu bar | About shows, the sheet goes with General |
| Then Settings | General with the sheet, which closes with Escape as before |
| The window in the Dock, then Settings or About | it comes back on the right tab, in its place |
| The app hidden with Cmd H, then Settings or About | the right tab, but the window jumped back to the middle of the screen |

The jump is mended: a hidden window is not visible, and that counted as closed. Now only a window that was closed gets its place anew. Seen after it: moved to 200, 300, the window stays there with Cmd H and About, with the Dock and About, with a Dock click, and when the tab changes.

```
Command: bash tests/reading-tab-test.sh
Exit: 0
Output: ok: a window that is not closed stays where it is ((7.0, 9.0))
        ok: after closing it opens in the middle again
        reading-tab-test: all 105 passed
Verdict: PASS
```

```
Command: bash tests/reading-tab-test.sh, in a copy without `guard !placed` in `place(in:)`
Exit: 1
Output: FAIL: a window that is not closed stays where it is ((558.0, 217.0))
        reading-tab-test: 104 passed, 1 FAILED
Verdict: RED, as expected
```
