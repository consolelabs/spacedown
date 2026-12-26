# The box below a picture, and links to headings in the preview

Two faults seen in the live panel of 1.3.0.

- The box for a missing picture right below another picture was pale and small. The rule for a caption takes the paragraph after a picture, and the box stood in that paragraph. The rule now leaves out a paragraph with a box, and also one with a second picture, which was pale for the same reason.
- `[text](#heading)` in a document went nowhere in the preview. Since 1.3 the headings have an id of ours (`sd-h-...`), which no writer knows. Such a link is now pointed at that id. It may use the name GitHub gives the heading or the one our browser page gives it. An id the document wrote itself comes first.

The rule "with all seven Reading settings off the body is the one of 1.2" holds: the links are part of the setting `outlineInPreview`, and with it off no byte changes. The price: with Outline off such a link goes nowhere, as in 1.2.

| Before | After |
|---|---|
| ![pale box](picture-box-heading-links/box-before.png) | ![clear box](picture-box-heading-links/box-after.png) |

After a click on the link: ![the heading below the toolbar](picture-box-heading-links/link-after.png)

## Green run

```
Command: bash scripts/tests.sh --quick
Exit: 0
Output:
ok    render-core (10s) opening: PASS
tests: 6 parts, 0 failed
Verdict: PASS
```

The page in a web view of macOS 27.2.1 (WebKit, as the panel has it), in a virtual machine, before and after:

```
Command: ./snap      (loads the page, reads the styles, clicks the link)
Exit: 0
Output:
before 12.1032px opacity 0.72, caption 14.76px 0.72
before scrolled to 0 heading at 2492
after 14.76px opacity 1, caption 14.76px 0.72
after scrolled to 2448 heading at 44
Verdict: PASS
```

## Negative control

The caption rule without the exception:

```
Command: node integrations/safari/quick-look/test-reading.js 2>&1 | grep -E 'FAIL|PASS'; exit ${PIPESTATUS[0]}
Exit: 1
Output:
  FAIL: the caption style leaves a picture and a box alone
reading: 1 FAILED
Verdict: RED, as expected
```

The outline without the step for the links:

```
Command: node integrations/safari/quick-look/test-outline.js 2>&1 | grep -E 'FAIL|PASS'; exit ${PIPESTATUS[0]}
Exit: 1
Output:
  FAIL: a link to a heading finds it: the name GitHub gives
  FAIL: a link to a heading finds it: the name our browser page gives
  FAIL: the second heading with the same words is -1
  FAIL: a short document has no outline, but its links work
outline: 4 FAILED
Verdict: RED, as expected
```

## Not proven

- The live Quick Look panel. The page and the engine are the same, but the panel itself was not opened. The links of the outline, which use the same ids, work there since 1.3.0.

## Reproduce

```bash
node integrations/safari/quick-look/test-reading.js
node integrations/safari/quick-look/test-outline.js
node integrations/safari/quick-look/test-reading-off.js
```
