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
Output: size-budget: app 3513731 bytes (budget 3528000)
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
| 20 KB, many hits | 25 | 31 |
| 0.5 MB, many hits | 442 | 575 |
| 0.5 MB, no hits | 330 | 328 |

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

## Reproduce

Run the commands above from the repo root. For the look: a document with "Network attached storage (NAS)", a later "NAS" and a table with a column of amounts, in a macOS VM or a clean macOS user.
