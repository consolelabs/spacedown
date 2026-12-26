# Proof of Done, reading-pictures-tables

Pictures and tables of the reading page, in `Resources/reading.js`. A picture that cannot be shown leaves a box with its name and one next step. A click makes a picture as large as the window, a second click closes it. The header of a table stays in view. With "Wide tables use the whole window" on, a table that needs more than the text column takes the window, less 29 points on each side.

The preview pictures come from the WebKit of macOS, off screen, 820 points wide, page scripts off, on the page that the extension builds (same parts, same order). The browser page was measured in a headless Chromium browser.

| Before | After |
|---|---|
| ![A wide table cut at the text column](reading-pictures-tables/wide-table-before.png) | ![The same table on the whole window, its header under the toolbar](reading-pictures-tables/wide-table-after.png) |

![One box for each reason](reading-pictures-tables/pictures.png)

![A larger picture](reading-pictures-tables/larger-picture.png)

Themes tm (dark), paper, read (dark), mono; ia is above:

![The four other themes](reading-pictures-tables/themes.png)

A table of thirteen columns scrolls in its own box, in the preview and on the browser page:

![Thirteen columns in the preview, dark](reading-pictures-tables/very-wide-table-dark.png)

![Thirteen columns on the browser page](reading-pictures-tables/browser-page.png)

## Green run

```
Command: node integrations/safari/quick-look/test-reading.js
Exit: 0
Output: reading: PASS
Verdict: PASS
```

```
Command: node integrations/safari/quick-look/test-reading-off.js
Exit: 0
Output: reading-off: PASS
Verdict: PASS. With all seven settings off the body has the same bytes. css is not compared any more: the header that stays in view has no setting.
```

```
Command: bash scripts/check.sh
Exit: 0
Output: check: 0 failed
Verdict: PASS
```

Measured in WebKit at 820 points, sample with seven columns:

| What | Result |
|---|---|
| The table | from 29 to 791, no sideways scroll of the page, all five themes |
| The same at 700 points | scrolls in its own box, text from 29, box to 671 |
| Thirteen columns | own box, 608 of 760 points high (four fifths), header stays, 18 points of room on the left inside the box for the bar of a changed row |
| Two tables that fit, before and after | 0 pixels differ |
| Larger picture opened and closed at scroll 300 | place is 300 again |

Browser page: at 390, 768, 1470 and 1728 points `scripts/layout-check` finds no sideways scroll, light and dark. A picture near the end of the page opens at 1200 by 900, the whole window, and closing keeps the place (994 before, 994 after). In print the header is not sticky, tables have no box and the switch of a picture is gone. A table of 3,000 rows (410 KB) renders in 246 ms, 232 ms with wide tables off.

## Negative control

```
Command: node integrations/safari/quick-look/test-reading.js
Exit: 0 (green before the mutation)
Mutation: in box(), print the title without SD.escape
Exit: 1 (under the mutation)
Output: FAIL: shown as text, never as HTML: %3Cimg%20src=x%20onerror=alert(1)%3E.jpg
        reading: 2 FAILED
Restore: git checkout HEAD -- integrations/safari/quick-look/Resources/reading.js
Exit: 0 (reading: PASS)
Verdict: RED, as expected
```

## Changes to other tests

- `test-xray.js`, `test-present.js`: three checks on the css of one plug-in read the css of all plug-ins. They now read their own.
- `test-reading-off.js`: `css` is not compared any more, as its own comment asked for.

## Still to be seen in the live panel

In a virtual machine or a clean macOS user: the click on a picture and back, the header under the toolbar while scrolling, a sideways scroll of the thirteen columns, a picture on another disk, and macOS 13.

## Reproduce

1. `node integrations/safari/quick-look/test-reading.js`
2. `spacedown <file.md>` with a table of seven columns, a missing picture and a picture that is there.
