# Proof of done: reading-page

Five parts of the reading page come together: pictures and tables, the line on top with wrapped code and the copy button, the outline, the window height with the kept place, and the marks beside new passages. Each has its own proof file in this folder. This file is about what shows only when they meet.

| Seam | Now |
|---|---|
| The number of new passages in the line on top | the same as the number of marks, on both surfaces; a click goes to the first one |
| A table a little wider than the text | takes the whole window, less 29 points on each side; before, it grew only to what it needed |
| A new row in a table on the whole window, in its own box or in a list | the bar stands 18 points left of the table |
| A new header row | its bar goes along with the header that stays in view, and bars of rows go away under it |
| The outline and a larger picture | lie above a header that stays in view |
| Text in the paragraph of a missing picture | has the space of a paragraph above it |
| The height of the window | counts the line on top, the boxes, wrapped code and wide tables |

![The parts together: line, marks, wide table, outline over the header, box with text](reading-page/together.png)

Each setting alone on (top row) and alone off (bottom row), in the order line, outline, marks, wide tables, wrapped code, window, kept place:

![Fourteen pages](reading-page/settings.png)

## Green run

```
Command: for t in integrations/safari/quick-look/test-*.js; do node $t; done
Exit: 0 for each of the ten
Verdict: PASS
```

```
Command: bash scripts/check.sh
Exit: 0
Output: smoke: all 198 passed; check: 0 failed
Verdict: PASS
```

```
Command: NO_INSTALL=1 bash integrations/build-safari.sh
Exit: 0
Verdict: PASS (built and signed ad hoc, nothing installed)
```

```
Command: node docs/verification/opening/browser-check.js
Exit: 0
Output: browser: PASS
Verdict: PASS
```

## The height of the window

`docs/verification/opening/heights.js` now measures each page in the window that was asked for, because a table in its own box is four fifths of the window high. The rule is 15 percent.

```
Command: node docs/verification/opening/heights.js [theme]
Exit: 0
Output:
ia 18: 130 documents. Window: 0 over 15%, worst +9.2%. Page, 98 documents under 4500 points: 1 over 15%, mean +2.0%.
tm 18: 130 documents. Window: 0 over 15%, worst -7.1%. Page, 100 documents under 4500 points: 1 over 15%, mean +1.8%.
paper 18: 130 documents. Window: 0 over 15%, worst +13.0%. Page, 99 documents under 4500 points: 1 over 15%, mean +2.4%.
read 18: 130 documents. Window: 0 over 15%, worst -7.1%. Page, 101 documents under 4500 points: 1 over 15%, mean +1.8%.
mono 18: 130 documents. Window: 0 over 15%, worst +9.2%. Page, 98 documents under 4500 points: 1 over 15%, mean +1.6%.
Verdict: PASS
```

Short pages where one new part is most of the page, theme ia, guess and real height in points:

| Page | Guess | Real |
|---|---|---|
| A table on the whole window, three rows | 512 | 511 |
| Thirteen columns in their own box | 664 | 663 |
| Wrapped code | 839 | 839 |
| Five missing pictures | 803 | 804 |
| One line of 700 characters | 495 | 497 |

In the other themes the worst of these is 11 percent.

## Time

A document of 0.5 MB in JavaScriptCore, best of five, every setting on, one word changed since the last opening. Without its compiler is how a sandboxed app is expected to run it.

| Document | main | With all parts | main, no compiler | With all parts, no compiler |
|---|---|---|---|---|
| Prose | 30 ms | 35 ms | 282 ms | 335 ms |
| Prose, lists, tables, code | 62 ms | 95 ms | 413 ms | 602 ms |

The marks take 22 and 43 ms of the last column; their limit is 40 ms. `reading.js` takes 21 and 114 ms, after a change that took a third off (41 and 160 before) and gave the same bytes on 138 documents. No cheap gain was found for the marks: a document full of formulas stays over the limit, as `changed-passages.md` says.

## Print

The page of the command and the page of the preview, printed to PDF: no line on top, no bars, no buttons. The boxes for missing pictures and the wrapped code are there.

## Negative control

```
Command: node integrations/safari/quick-look/test-reading.js
Exit: 0 (green before the mutation)
Mutation: the least width of a wide table is the text column again
Exit: 1 (under the mutation)
Output: FAIL: a little wider than the column: the whole window; not wider: the column
Restore: git checkout HEAD -- integrations
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

```
Command: node integrations/safari/quick-look/test-changes.js
Exit: 0 (green before the mutation)
Mutation: the mark of a header row is not put into its first cell
Exit: 1 (under the mutation)
Output: FAIL: ia: every bar is 3 wide, 18 out from the text column or a full table at any depth, as high as its passage, not cut off
Restore: git checkout HEAD -- integrations
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

## Known and left

- `spacedown --shot` still warns about a wide table that now fits the window. The corrected measure is ready, but one check in `tests/smoke.sh` asks for that warning on a table that fits now, and that file is frozen: it needs a contract pull request first.
- The heights and the browser page were measured in Chromium, the pictures come from the WebKit of macOS, off screen.

## Still to be seen in the live panel

In a virtual machine or a clean macOS user: the height of the window, the click on the number in the line, the bar of a header while scrolling, the outline over a table, macOS 13.

## Reproduce

```
for t in integrations/safari/quick-look/test-*.js; do node $t; done
export SPACEDOWN_TEST_BROWSER=<a Chromium-family browser>
node docs/verification/opening/heights.js
node docs/verification/opening/browser-check.js
```
