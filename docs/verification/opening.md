# Proof of done: opening

Two parts of how a document opens. The window of the preview gets a height that follows a guess of the page, 320 to 1040 points, 820 wide as before (setting `fitWindow`). The page in the browser opens at the passage where the reader stopped, when that was more than one window down (setting `resumeReading`). The place is one small entry per document in the store of the browser, under a hash of the path of the source: a fingerprint and numbers, no text. Both off, everything opens as before.

## Green run

```
Command: node integrations/safari/quick-look/test-opening.js
Exit: 0
Output: 34 lines "ok", opening: PASS
Verdict: PASS
```

The page of the CLI in a headless browser, and the preview page at the height the core asks for:

```
Command: node docs/verification/opening/browser-check.js
Exit: 0
Output:
ok: the first open is at the top
  ok: the page opens where the reader stopped (Passage 20 of  -45)
  ok: a reload stays there
  ok: the browser gets its own way of going back
  ok: in a narrower window it is the same passage
  ok: a link to a heading wins
  ok: another document at the same page address opens at the top
  ok: the same document at another page address keeps its place
  ok: and each document has its own (Passage 28 of  0)
  ok: a word Spacedown adds does not hide the passage
  ok: new text above it: still the same passage
  ok: less than one window: opens at the top
  ok: a private window knows no place
  ok: a blocked store changes nothing
  ok: turned off: opens at the top, and all places are deleted
  ok: and nothing new is kept
  ok: note, ia: window 320, space left 150
  ok: letter, ia: window 683, space left 1
  ok: letter, ia: window 683, space left 1
  ok: letter, tm: window 670, space left 1
  ok: letter, paper: window 672, space left 0
  ok: letter, read: window 664, space left 1
  ok: letter, mono: window 664, space left 1
  ok: math, ia: window 533, space left 39
browser: PASS
Verdict: PASS
```

```
Command: node integrations/safari/quick-look/test-contract.js
Exit: 0
Output: contract: PASS
Command: node integrations/safari/quick-look/test-render.js
Exit: 0
Command: node integrations/safari/quick-look/test-reading-off.js
Exit: 0
Verdict: PASS
Command: bash scripts/check.sh
Exit: 1
Output: smoke: 194 passed, 1 FAILED (preview host suite: "no wish: height 0. A wish comes through")
Verdict: RED, and not from this change alone: test-host.sh expects that no plug-in of the app wishes for a height yet
Command: bash integrations/safari/quick-look/test-host.sh, with the plug-ins of the app emptied in its probe.js (tried, not committed: the file belongs to the contract)
Exit: 0
Output: host: PASS
```

## The guess against the real height

Every document of the repo (124), laid out in a headless browser at 820 points. The rule is 15 percent. No window is over it, in any theme:

```
Command: node docs/verification/opening/heights.js [theme]
Exit: 0
Output:
ia 18: 124 documents. Window: 0 over 15%, worst +9.2%. Page, 101 documents under 4500 points: 2 over 15%, mean +1.9%.
tm 18: 124 documents. Window: 0 over 15%, worst -7.4%. Page, 105 documents under 4500 points: 1 over 15%, mean +1.6%.
paper 18: 124 documents. Window: 0 over 15%, worst +14.4%. Page, 102 documents under 4500 points: 1 over 15%, mean +2.4%.
read 18: 124 documents. Window: 0 over 15%, worst -7.4%. Page, 105 documents under 4500 points: 1 over 15%, mean +1.6%.
mono 18: 124 documents. Window: 0 over 15%, worst +9.2%. Page, 102 documents under 4500 points: 1 over 15%, mean +1.5%.
Verdict: PASS
```

"Window" compares after both numbers are kept in 320 to 1040. "Page" compares the numbers as they are, which is the harder test. The 45 documents up to 1500 points:

| Document | Real height | Guess | Error of the page | Error of the window |
|---|---|---|---|---|
| CLAUDE.md | 170 | 170 | -0.0% | 0.0% |
| tests/fixture/reading-tiny.md | 258 | 258 | -0.1% | 0.0% |
| tests/fixture/mcp-shot.md | 343 | 343 | -0.0% | 0.0% |
| WORKFLOW.md | 347 | 346 | -0.2% | -0.3% |
| tests/fixture/math-fonts.md | 478 | 522 | +9.3% | +9.2% |
| tests/fixture/reading-math.md | 495 | 533 | +7.7% | +7.7% |
| docs/verification/smoke-font-format.md | 500 | 498 | -0.4% | -0.4% |
| .github/pull_request_template.md | 553 | 553 | -0.1% | 0.0% |
| docs/verification/site-html-tracked.md | 617 | 615 | -0.3% | -0.3% |
| tests/fixture/mcp-lint.md | 631 | 630 | -0.1% | -0.2% |
| .claude/memory/bash-32-heredoc-in-subshell.md | 651 | 652 | +0.1% | +0.2% |
| .claude/memory/MEMORY.md | 673 | 673 | -0.1% | 0.0% |
| .claude/memory/build-safari-installs-by-default.md | 681 | 681 | +0.1% | 0.0% |
| docs/verification/opening/letter.md | 683 | 683 | -0.0% | 0.0% |
| docs/implementation-notes/community-files.md | 703 | 702 | -0.1% | -0.1% |
| .claude/memory/guards-match-command-text.md | 710 | 711 | +0.1% | +0.1% |
| .claude/memory/panel-runs-no-scripts.md | 710 | 711 | +0.1% | +0.1% |
| docs/PRIVACY.md | 789 | 818 | +3.7% | +3.7% |
| tests/fixture/math-offline.md | 811 | 804 | -0.9% | -0.9% |
| tests/fixture/reading-vi.md | 846 | 845 | -0.1% | -0.1% |
| docs/verification/r1-pandoc-drift.md | 874 | 873 | -0.2% | -0.1% |
| scripts/showcase.md | 921 | 938 | +1.8% | +1.8% |
| docs/verification/release-1.1.0.md | 1004 | 1003 | -0.1% | -0.1% |
| integrations/safari/SpacedownDrop/SpacedownDrop/Resources/Sample.md | 1028 | 1054 | +2.5% | +1.2% |
| scripts/launch.md | 1048 | 1074 | +2.5% | 0.0% |
| docs/implementation-notes/release-prep.md | 1067 | 1066 | -0.0% | 0.0% |
| docs/verification/phone-table-scroll.md | 1189 | 1213 | +2.0% | 0.0% |
| docs/verification/ia-table-soft-rules.md | 1206 | 1120 | -7.2% | 0.0% |
| docs/verification/consolelabs-urls.md | 1222 | 1216 | -0.5% | 0.0% |
| docs/verification/release-defaults.md | 1223 | 1218 | -0.4% | 0.0% |
| docs/verification/reading-modes-skip-math.md | 1240 | 1237 | -0.3% | 0.0% |
| docs/verification/details-summary.md | 1256 | 1254 | -0.2% | 0.0% |
| docs/verification/shot-flag.md | 1261 | 1258 | -0.2% | 0.0% |
| docs/verification/shot-katex-warn.md | 1271 | 1270 | -0.1% | 0.0% |
| docs/verification/shot-offline.md | 1310 | 1308 | -0.2% | 0.0% |
| docs/verification/list-without-blank-line.md | 1314 | 1340 | +2.0% | 0.0% |
| docs/verification/svg-natural-width.md | 1329 | 1327 | -0.1% | 0.0% |
| docs/verification/docx-subcommand.md | 1330 | 1328 | -0.2% | 0.0% |
| docs/verification/ia-embed-fonts.md | 1360 | 1357 | -0.3% | 0.0% |
| docs/verification/feat-wide-table-names-row.md | 1368 | 1363 | -0.3% | 0.0% |
| docs/verification/katex-offline.md | 1371 | 1480 | +8.0% | 0.0% |
| tests/fixture/reading-en.md | 1419 | 1419 | +0.0% | 0.0% |
| docs/verification/details-spacing-tsv-tables.md | 1424 | 1422 | -0.1% | 0.0% |
| docs/verification/katex-pin.md | 1444 | 1441 | -0.2% | 0.0% |
| TRADEMARKS.md | 1479 | 1478 | -0.0% | 0.0% |

Of the longer ones, all of which open at 1040, these are off by more than 8 percent. The first two hold pictures or tables whose size the core cannot know:

| Document | Real height | Guess | Error of the page | Error of the window |
|---|---|---|---|---|
| docs/verification/table-under-text.md | 2394 | 2759 | +15.2% | 0.0% |
| docs/verification/phone-gutters-fm-width.md | 2607 | 2070 | -20.6% | 0.0% |
| assets/fonts/ia/LICENSE.md | 3599 | 3982 | +10.7% | 0.0% |

## Pictures

The drawing on the left, the page in its window of 320 points on the right:

![beside the design](opening/beside-the-design.png)

Each page in the window it asks for: a note, a letter in all five themes, light and dark, and a page with formulas:

![windows](opening/windows.png)

## Negative control

```
Command: node integrations/safari/quick-look/test-opening.js
Exit: 0 (green before the mutation)
Mutation 1: one key for every document, KEY + "page" in place of KEY + facts.documentId
Exit: 1 (under the mutation)
Output:
  FAIL: two documents never share a place
  FAIL: the store holds no text and no path
opening: 2 FAILED
Mutation 2: a text column of 26 em in place of 38
Exit: 1 (under the mutation)
Output:
  FAIL: a longer text gets a higher window
  FAIL: math-fonts.md is guessed within 15 percent (552 for 478)
opening: 2 FAILED
Restore: git checkout HEAD -- integrations (after each)
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

## Limits, and what is still to be seen in the live panel

- The core does not know the size of a picture in points, only of its file. Without a width in the document, a picture counts as wide as the column and 0.6 times as high.
- The heights come from a Chromium browser. The panel is WebKit, so line breaks may differ a little.
- In a virtual machine: a short and a long document open at the height asked for, a window the person made larger stays, and a screen lower than 1040 points.
- The place was not tried in Safari.

## Reproduce

```
node integrations/safari/quick-look/test-opening.js
export SPACEDOWN_TEST_BROWSER=<a Chromium-family browser>
node docs/verification/opening/browser-check.js
node docs/verification/opening/heights.js
```
