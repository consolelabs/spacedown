# Release 1.6.0

Work in progress. The parts still open are named under "Not shown yet".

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

## Not shown yet

No page of this branch has been looked at, in the preview or in a browser. The settings window, the quiet tools, the smoke suite, the size of the app and the times are open.
