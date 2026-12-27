# Release 1.6.0

What is open stands under "Not shown".

## Part 1: one style sheet for the preview and the browser page, and the theme `magazine`

Command: `node integrations/safari/quick-look/test-<name>.js`, one by one, the files that open no browser; then `bin/spacedown tests/fixture/fixture.md --font-mode magazine`
Exit: 0 for the page and for each file marked "pass"
Output:
```text
test-abbr.js pass
test-boxdraw.js pass
test-contract.js pass
test-marks.js pass
test-mdx.js pass
test-outline.js pass
test-place.js pass
test-reading-off.js pass
test-render.js pass
test-sanitize.js pass
test-speed.js pass
test-xray.js pass
test-bars.js RED
test-diagrams.js RED
test-opening.js RED
test-present.js RED
test-reading.js RED
magazine page: exit 0, "magazine"
```

Verdict: PASS for the theme id in the core and the command line. The five red files hold rules of the 1.5 look and are open work.

### Negative control: the theme is not in the list

`"magazine"` taken out of the list of themes in `ql-render.js`, put back afterwards.

Command: `bin/spacedown tests/fixture/fixture.md --font-mode magazine`, then the theme named on `<html>`
Exit: 0
Output:
```text
control exit 0: "ia"
```

Verdict: RED, as expected: the page falls back to Quattro.

## Part 2: the pages looked at, the quiet tools, the height of the window

Both looks were looked at in a test machine (macOS 27.2.1, WebKit without scripts): 820 and 390 points wide, light, dark, paper, a long document with front matter and a wide table, change bars, X-ray, Present and Outline on, the four older themes, and the page in the browser with its outline open. Mended on the way: a tint on every second table row, change bars on top of the dashes of a list, X-ray and Present behind the toolbar of the browser page.

Command: `node integrations/safari/quick-look/test-<name>.js`, the 17 files that open no browser, on the Mac; `bash tests/smoke.sh --only <section>`, one section at a time, in the test machine
Exit: 0 for each
Output:
```text
render tests: 17 of 17 pass, among them test-look.js (new, the rules of the look)
smoke: cli chrome quicklook render fonts docx polish skim reading parity bundle notary layout shot katex xray present mcp: 0 FAILED
```

Verdict: PASS for the 17 files and the sections that need no browser. The section `shot` and `test-changes.js` found no browser there and were skipped; with a browser both were red. Part 7 mends them, and part 8 has their runs on the last code.

The guessed height of the window against the real one, every fourth document of the repo (42) in each of the six themes, measured in the same WebKit:
```text
ia        window over 15%: 0  page mean 2.1%
magazine  window over 15%: 0  page mean 2.5%
tm        window over 15%: 0  page mean 1.1%
paper     window over 15%: 0  page mean 1.6%
read      window over 15%: 0  page mean 1.1%
mono      window over 15%: 0  page mean 1.4%
```

### Negative control: five rules broken, one at a time, in a copy

Command: `node integrations/safari/quick-look/test-look.js`
Exit: 1 for each break, 0 for the last
Output:
```text
break: h2 with equal space above and below
  FAIL: 4 the space above an h2 is at least three times the space below
look: 1 FAILED
break: the page without side padding
  FAIL: 1 only the body has side padding: 2rem, and 22 px in a narrow window
look: 1 FAILED
break: Magazine without headings in the margin
  FAIL: 18 from 760 px an h2 stands in the margin, only there
look: 1 FAILED
break: tools always in sight
  FAIL: 25 at rest the row is three dots at half strength
look: 1 FAILED
break: a switch the keyboard cannot reach
  FAIL: 26 the keyboard reaches each switch, and it has a name
look: 1 FAILED
break: nothing (restored)
look: PASS
```

Verdict: RED, as expected, each time in the check of the broken rule only.

## Part 3: the two previews in Settings

General shows a small page for Quattro and one for Magazine, drawn by the render core of the extension. Somebody on an older theme gets it as a third page and keeps it. A click, the space bar and VoiceOver pick a page. The drawn type sample of 1.5.0, its colors and the font loading for it are gone.

The check of the row Wide tables in `tests/reading-tab-test.sh` compares the switch on and off now. The old measure was red in the two Georgia themes with the new style sheet.

Looked at in the test machine (macOS 27.2.1), light and dark: the two pages show no tool dots, Tab reaches a page and shows a ring, space picks it.

## Part 4: the real preview, from Finder

The app of this branch, signed for the test machine, macOS 27.2.1. The space bar on: a short document with a picture, a long one with front matter, a wide table with bars, and one with new passages.

| Looked at | Quattro | Magazine |
|---|---|---|
| light and dark, front matter, wide table with bars, change bars | right | right |
| three dots at rest, the row under the pointer, dots again after a tool is off | right | right |
| dots in the blue of the bars with new passages | right | right |
| X-ray, Outline | right | right |
| Present | right | right, in light |
| picked in Settings, the next preview has it | right | right |

- A preview that is already open keeps its look until it is opened again. The changelog said it follows; corrected.
- The Tab key belongs to Finder while a preview is open: it goes to the next file, also after a click in the page. So the keyboard alone does not reach the tools there. The changelog said it does; corrected.
- VoiceOver reads "Outline, unchecked, checkbox", then X-ray and Present, and the row stands open with a ring round the tool. A press did nothing at first: it fell through the switch onto the title. Mended: the switch in focus lies on top. After that X-ray went on and off and Present on, each read out.

### Negative control: the switch in focus lets the press through again

Command: `node integrations/safari/quick-look/test-look.js`, the rule for `.sd-switch:focus` taken out in a copy
Exit: 1, and 0 with the rule back
Output:
```text
  FAIL: 26 a press of VoiceOver lands on the switch in focus, not on the page behind
look: 1 FAILED
look: PASS
```

Verdict: RED, as expected.

## Part 5: size and time against 1.5.0

Command: `NO_INSTALL=1 integrations/build-safari.sh`, then `scripts/size-budget --unsigned <app>`
Exit: 0
Output:
```text
size-budget: app 3455921 bytes (budget 3528000)
size-budget: ok
1.5.0: 3515563 bytes
```

Command: `jsc --useJIT=false`, the scripts of `load-order.txt`, then `SD.render`, the median, two rounds for each version
Exit: 0
Output:
```text
          2 KB document     0.5 MB document
1.5.0     5.1 and 4.9 ms    745 and 738 ms
1.6.0     4.6 and 4.9 ms    750 and 701 ms
```

Verdict: PASS. The app is smaller and the time is the same. The size is that of the last code, with part 8 in it.

## Part 6: macOS 27.3.1

The app of this branch in a second test machine with macOS 27.3.1, dark. A window made so small that the explained word stands at its lower right corner, the place that hung an early version of 1.5 for good.

Command: the pointer onto two such words and away again, 14 times each, then `ps axo %cpu,comm`
Exit: 0
Output:
```text
28 times on a word: the box with the meaning shows, also after the last one
com.apple.WebKit.WebContent  0.0 %
SpacedownQL                  0.0 %
```

Verdict: PASS. The three dots stand in the corner there too.

## Part 7: what the check of the pull request found, and a hole in the cleaning

The runs of `test-changes.js` and of the smoke section `shot` in part 2 had found no browser and were skipped. With a browser they were red:

- The bar beside a new passage in a numbered list stood 2.7 points too far in, and in a narrow window every list moved it. The indent of a list is one measure now, `--ql-list`, and the bar counts with it. The test looks at a narrow window too.
- The table that is too wide for a narrow window fits now, so the test of the warning has a longer word that cannot break.

And from a review: `class="x&amp;Tab;sd-w-file"` passed the cleaning as one harmless name, and the browser read two, the second one ours. A class and an id are written now so that the browser reads what was judged.

Command: `node integrations/safari/quick-look/test-changes.js` and `bash tests/smoke.sh --only shot` with a browser in the test machine, `node integrations/safari/quick-look/test-sanitize.js`
Exit: 0 for each
Output:
```text
changes: PASS
smoke: all 9 passed
sanitize: PASS
```

Verdict: PASS.

### Negative control: each repair taken out, in a copy

Command: `node integrations/safari/quick-look/test-changes.js` with the old indents, then `node integrations/safari/quick-look/test-sanitize.js` with named entities kept in a class and an id
Exit: 1 for each
Output:
```text
exit 1
  FAIL: depth: lists and quotes around a passage are counted
  FAIL: in a narrow window each bar is 18 out too
  FAIL: ia: every bar is 3 wide, 18 out from the text column or a full table at any depth, as high as its passage, not cut off
  FAIL: tm: every bar is 3 wide, 18 out from the text column or a full table at any depth, as high as its passage, not cut off
  FAIL: paper: every bar is 3 wide, 18 out from the text column or a full table at any depth, as high as its passage, not cut off
  FAIL: read: every bar is 3 wide, 18 out from the text column or a full table at any depth, as high as its passage, not cut off
  FAIL: mono: every bar is 3 wide, 18 out from the text column or a full table at any depth, as high as its passage, not cut off
changes: 7 FAILED
  FAIL: no space of any spelling brings one of our names into a class
  FAIL: an id reads in the browser as it was judged
sanitize: FAIL (2)
```

Verdict: RED, as expected.

## Part 8: after the review

- Code and drawings keep the full width of a space. Quattro sets words closer, and code took that over. Looked at in the test machine: a box drawing and three comments below each other stand straight, in the preview and in the browser.
- After a click on Present or X-ray the keys work. Chrome puts the focus on the switch, and the keys were taken for typing.
- The empty line break after the label of a callout is taken out of the page. A rule hid it before, and it hid a real one too.
- An engine without `color-mix` (Safari before 16.2, so macOS 13.0) gets plain colours. Looked at with the function made unknown, light and dark: lines, quote, dots and the line under a table head are there. macOS 13.0 itself was not at hand.
- A marked word in the dark has 5.3 to 1 or more. Ink, soft ink and marked words are checked in each theme, light and dark.
- At rest the reading line and its link to the new passages stay in the page for VoiceOver. Not heard with VoiceOver yet.
- `test-changes.js` measures Magazine too. That found a fault: on the browser page its bars stood 198 points left of the text.
- On the browser page there is space again below a coloured block of code.
- The smoke test puts the iA fonts into the staged app as the build does, and looks for all four in the page.

Command: `node integrations/safari/quick-look/test-<name>.js` for the 18 files that open no browser; in the test machine, with a browser, `node integrations/safari/quick-look/test-changes.js` and `bash tests/smoke.sh --only <section>`
Exit: 0 for each
Output:
```text
18 of 18 files exit 0
changes: PASS
smoke shot: all 9 passed
smoke bundle: all 7 passed
smoke parity: all 2 passed
smoke chrome: all 24 passed
```

Verdict: PASS.

Command: in the test machine, headless Chrome, a mouse press through its input on the label Present, then keys
Exit: 0
Output:
```text
start       present false  focus BODY
click       present true   focus sd-present
right       present true   focus sd-present  2 / 4
right       present true   focus sd-present  3 / 4
left        present true   focus sd-present  2 / 4
Esc         present false  focus sd-present
p           present true   focus sd-present  1 / 4
p           present false  focus sd-present
click X-ray xray true      focus sd-xray
p           present true   focus sd-xray     1 / 4
```

Verdict: PASS.

Command: 115,344 classes and ids with every entity name of HTML and 11 number forms, 9 spellings of `&`, read back with an HTML parser; the same on the code before the repair
Exit: 0
Output:
```text
repaired: 0 get through
before:   218 get through
```

Verdict: PASS, and the check sees the hole.

Command: the time until a page is laid out and drawn, WebKit without scripts in the test machine, 820 points wide, the median
Exit: 0
Output:
```text
                       1.5.0     1.6.0     1.6.0 without text-wrap: pretty
100,000 cells          788 ms    1117 ms   1075 ms (cells only)
0.5 MB long document   910 ms    1215 ms   1030 ms
0.5 MB of paragraphs   262 ms     533 ms    414 ms
```

Verdict: PASS. A very large document stands 0.3 s later than in 1.5.0. `text-wrap: pretty` is a third to two thirds of that in text and an eighth in a table, so it stays; most of the rest is the closer word spacing of Quattro.

### Negative control: one repair at a time taken out, in a copy

Command: `node integrations/safari/quick-look/test-look.js` or `test-present.js`
Exit: 1 for each
Output:
```text
break: code takes over the word spacing of the text
exit 1
look: 1 FAILED
  FAIL: code and drawings keep the full width of a space
break: a switch in focus counts as typing
exit 1
  FAIL: after a click on a tool P and the arrows work
  FAIL: the space bar stays with the switch
  FAIL: after a click on a tool Esc leaves Present
present: 3 FAILED
break: the same in the keys of the browser page
exit 1
  FAIL: the keys of the browser page let a tool through too
present: 1 FAILED
break: soft ink at 6 percent
exit 1
look: 6 FAILED
  FAIL: ia: ink at least 7 to 1, soft ink and a marked word 4.5, light and dark
  FAIL: magazine: ink at least 7 to 1, soft ink and a marked word 4.5, light and dark
  FAIL: tm: ink at least 7 to 1, soft ink and a marked word 4.5, light and dark
  FAIL: paper: ink at least 7 to 1, soft ink and a marked word 4.5, light and dark
  FAIL: read: ink at least 7 to 1, soft ink and a marked word 4.5, light and dark
  FAIL: mono: ink at least 7 to 1, soft ink and a marked word 4.5, light and dark
break: dark ink of Quattro as in light
exit 1
look: 2 FAILED
  FAIL: 23 every theme has a light and a dark value for each colour
  FAIL: ia: ink at least 7 to 1, soft ink and a marked word 4.5, light and dark
break: the mark of the light page in the dark
exit 1
look: 6 FAILED
  FAIL: ia: ink at least 7 to 1, soft ink and a marked word 4.5, light and dark
  FAIL: magazine: ink at least 7 to 1, soft ink and a marked word 4.5, light and dark
  FAIL: tm: ink at least 7 to 1, soft ink and a marked word 4.5, light and dark
  FAIL: paper: ink at least 7 to 1, soft ink and a marked word 4.5, light and dark
  FAIL: read: ink at least 7 to 1, soft ink and a marked word 4.5, light and dark
  FAIL: mono: ink at least 7 to 1, soft ink and a marked word 4.5, light and dark
break: the empty break of a callout stays
exit 1
look: 1 FAILED
  FAIL: 8 no empty line after the label of a callout
break: no plain colours in the page sheet
exit 1
look: 1 FAILED
  FAIL: a Mac without color-mix gets plain colours
break: reading line hidden from VoiceOver
exit 1
look: 1 FAILED
  FAIL: at rest VoiceOver still finds the reading line, and the pointer does not
```

Verdict: RED, as expected, each time in the check of that repair.

## Not shown

- In a window under 600 points a new row of a table has no bar: the table scrolls in its own box there and hides it. It was so in 1.5.0.
- The reading line at rest with VoiceOver.
- macOS 13 to 26 and an Intel Mac.
