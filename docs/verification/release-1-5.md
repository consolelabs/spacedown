# Explained abbreviations, bars in tables, version 1.5.0

Two new plug-ins. `abbr.js` marks a later use of an abbreviation that the document itself explains, and a small box shows the meaning. `bars.js` draws a grey bar behind the numbers of a column. Each has a switch in Settings, Reading. Two repairs: Present no longer breaks words and numbers apart in a table, and a diagram right below a picture is no longer pale like a caption.

The pictures of this change are kept outside the repo, by a decision of the owner.

## Green run

```
Command: for t in render contract sanitize boxdraw xray present reading-off outline reading opening speed marks mdx diagrams place abbr bars; do node integrations/safari/quick-look/test-$t.js; done
Exit: 0 for each of the 17
Output: abbr: PASS ... bars: PASS ... contract: PASS ... reading-off: PASS
Verdict: PASS
```

```
Command: bash tests/reading-tab-test.sh
Exit: 0
Output: reading-tab-test: all 61 passed
Verdict: PASS
```

```
Command: NO_INSTALL=1 bash integrations/build-safari.sh; bash scripts/size-budget --unsigned <the app>
Exit: 0
Output: size-budget: app 3515563 bytes (budget 3528000)
Verdict: PASS
```

Not run on the working Mac: `test-changes.js`, `test-panel-network.js` and the smoke suite, because they open a browser. `scripts/mac-check.sh` runs them in a test machine.

## How often it is right

A trial over 7,960 Markdown files from 41 public repos and this one. With the final rules 70 marks and 70 columns with bars were read by hand, picked at random: no wrong meaning, no wrong bar, three bars that are true but help nobody.

## Seen in test machines

| | macOS 27.2.1 | macOS 27.3.1 |
|---|---|---|
| Preview: light, dark, X-ray, Present, a wide table | as meant | as meant |
| The box near the lower right corner of a small window, 28 times | not repeated | shows each time, no load after it |
| The box for a word on the first visible line of a scrolled page | below the line | below the line, 14 times, no load after it |
| Settings, Reading: both switches, off, Restore defaults | as meant | not looked at |
| Preview with both defaults set to off in the build | no line, no bar | not looked at |
| Page in Safari: the bars in `tm`, `paper`, `read`, `mono`; Tab and the box in the last three | as meant | not looked at |
| Page in Safari with Present, `ia` | a wide table lay over the line above it; repaired, then measured in a web view in `ia`, `tm`, `paper` and `read`, not looked at again | not looked at |

The corner test has a reason: a first version placed the box with CSS anchors, and on 27.3.1 the page process then ran at 100 % for good. `test-abbr.js` refuses those words now, and a lesson says why.

A build without a Developer ID cannot read the stored settings in the preview (docs/contract-r1.md), so "off" in the preview was seen with changed defaults. That the switch reaches the store is in `reading-tab-test.sh`.

## Time

The script engine of macOS with its compiler off, best of three, in milliseconds.

| Document | 1.4.1 | 1.5.0 |
|---|---|---|
| 20 KB, many hits | 25 | 29 |
| 0.5 MB, many hits | 442 | 553 |
| 0.5 MB, no hits | 330 | 321 |

## Repairs after the review

The review of the first head found two texts that hang the preview, and wrong bars beside a footnote mark. Both were true. Times in milliseconds, one run.

| Text | 1.4.1 | First head | Now |
|---|---|---|---|
| A table heading with 50,000 `(` | 19 | 5,240 | 21 |
| The same with 100,000 | 36 | 20,910 | 36 |
| The same with 500,000 | 128 | not run | 136 |
| A table heading with 50,000 `:` | 22 | 6,160 | 22 |
| 40,000 headings over 1,990 rows of one cell | 635 | 9,865 | 687 |
| 0.5 MB of `(` and one `)` | 131 | 2,169 | 144 |
| 0.5 MB of words beside one entity | 248 | 1,247 | 292 |
| 0.5 MB of small brackets | 216 | 1,248 | 411 |

- 59 repeated texts in 7 places (paragraph, title, one table heading, many headings, one cell, many cells, many paragraphs), 0.5 MB each, the two plug-ins alone: 51 of 413 took over 0.7 s or did not end in 6 s, now none takes over 0.4 s.
- A cell with a raised or lowered number, a line break, a struck number or a formula counts as a word, so its column has no bars. "Total" with a footnote mark is a total.
- An entity is never cut. "W&B;" is still a word.
- 7,797 public documents, first head against now: the same page but for two, where a column with formulas had wrong bars and has none now.
- Slow in 1.4.1 already and not touched here: a table heading with 15,000 dots takes 2.1 s, one with 60,000 `*` 3.1 s. The two plug-ins take 1 ms of it.

## Negative control

Each in a copy of the tree, one change at a time, then the file of the commit put back.

```
Command: node test-abbr.js
Mutation: abbr.js takes a meaning without counting its letters
Exit: 1
Output: FAIL: letters from the middle of words
Restore: exit 0
Verdict: RED, as expected
```

```
Command: node test-bars.js
Mutation: bars.js no longer refuses a second unit
Exit: 1
Output: FAIL: mixed units / FAIL: two currencies
Restore: exit 0
Verdict: RED, as expected
```

```
Command: node test-bars.js
Mutation: the switch tableBars is not asked
Exit: 1
Output: FAIL: B3 off, quicklook: the page without this plug-in, byte for byte
Restore: exit 0
Verdict: RED, as expected
```

```
Command: node test-reading-off.js
Mutation: the switch explainWords is not asked
Exit: 1
Output: FAIL: links to headings: body
Restore: exit 0
Verdict: RED, as expected
```

```
Command: node test-present.js
Mutation: a table in Present may break a word anywhere again
Exit: 1
Output: FAIL: Present: a table breaks no number and no word
Restore: exit 0
Verdict: RED, as expected
```

```
Command: node test-diagrams.js
Mutation: the caption rule of ql-reading.css takes a diagram again
Exit: 1
Output: FAIL: a diagram after a picture keeps its ink: ql-reading.css
Restore: exit 0
Verdict: RED, as expected
```

Each repair taken out once, and the four breaks the review found green:

```
Command: node test-bars.js
Mutation: the two patterns back and no limit for a heading / no count of cells / marks allowed in a cell / a mark in a row name / merged and nested cells allowed
Exit: 1 each
Output: FAIL: steady time: a heading of ( (169.3 times ordinary text) / FAIL: steady time: 40,000 headings over 1,990 short rows (30.4 times ordinary text) / FAIL: a formula holds its number three times / FAIL: G6 a total with a mark or a second line is a total / FAIL: merged cells and a table in a table have none
Restore: exit 0
Verdict: RED, as expected
```

```
Command: node test-abbr.js
Mutation: end of a bracket looked up each time / no limit for brackets / the piece read again for each word / entities not masked / no check for two meanings / text in code read / the guard for the box below the line always true
Exit: 1 each
Output: FAIL: steady time, 0.5 MB: brackets with one end / small brackets / many words in a piece with an entity / FAIL: an entity is never cut / FAIL: F11 two meanings / FAIL: code gives no meaning / FAIL: F5 below the line only where the system can do it
Restore: exit 0
Verdict: RED, as expected
```

## Reproduce

Run the commands above from the repo root. For the look: a document with "Network attached storage (NAS)", a later "NAS" and a table with a column of amounts, in a macOS VM or a clean macOS user.
