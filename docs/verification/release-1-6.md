# Release 1.6.0

What is still open stands under "Not shown yet".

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

Verdict: PASS.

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
size-budget: app 3453975 bytes (budget 3528000)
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

Verdict: PASS. The app is smaller and the time is the same.

## Not shown yet

macOS 27.3.1, with the explained words at the corners of a small window.
