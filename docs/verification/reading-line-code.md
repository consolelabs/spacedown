# Proof of Done, reading-line-code

The line on top and the code blocks of the reading page, in `Resources/reading.js`. A small grey line above the title says the reading time, the last change, the open tasks and the new passages (setting `topLine`). A long line of code goes on below, three characters in, behind a small arrow (setting `wrapCode`). The browser page has a button that copies a block.

The preview pictures come from the WebKit of macOS, off screen, 820 points wide, page scripts off, on the page that the extension builds. The browser page was measured in a headless Chromium browser.

| Before | After |
|---|---|
| ![Code cut at the edge, no line on top](reading-line-code/before.png) | ![Code goes on below, the line above the frontmatter](reading-line-code/after.png) |

![The line on top](reading-line-code/line.png)

Themes tm (dark), paper, read (dark), mono; ia is above:

![The four other themes](reading-line-code/themes.png)

The browser page, after a click on Copy:

![The copy button says Copied](reading-line-code/copy-browser-page.png)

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
Verdict: PASS. With all seven settings off the body and the place on top have the same bytes.
```

```
Command: bash scripts/check.sh
Exit: 0
Output: check: 0 failed
Verdict: PASS
```

A real selection of each code block, then of the whole page, compared with the source, in WebKit and in Chromium with all five themes:

| Block | Selected text |
|---|---|
| shell, two lines that go on below | same as the source, no arrow, no extra break |
| Python, an empty line and a text over two lines | same as the source |
| Go, starts with tabs | four spaces for each tab: the Markdown parser writes them, with wrapping off too |
| a drawing wider than the page | same as the source, not wrapped |

- Copy: at rest no button shows; with the pointer on a block only its own shows. A click says "Copied", and "Copy" again after 1.5 seconds.
- New passages on the page: with the facts that the change plug-in sets, the line gets "4 new passages", also in a document under 50 words, and a click scrolls there without leaving the page.
- 5,000 long lines (450 KB): render 162 to 193 ms, 149 to 153 ms with wrapping off. A new layout after a change of width takes 88 ms in WebKit.

## Negative control

```
Command: node integrations/safari/quick-look/test-reading.js
Exit: 0 (green before the mutation)
Mutation: in wrapCode(), do not open the colours again on the next line
Exit: 1 (under the mutation)
Output: FAIL: colours that run over a line end are closed and opened again
      reading: 1 FAILED
Restore: git checkout HEAD -- integrations/safari/quick-look/Resources/reading.js
Exit: 0 (reading: PASS)
Verdict: RED, as expected
```

## Still to be seen in the live panel

In a virtual machine or a clean macOS user: the line under the toolbar, a click on "new passages" (it needs the change plug-in), wrapped code, and macOS 13.

## Reproduce

1. `node integrations/safari/quick-look/test-reading.js`
2. `spacedown <file.md>` with a long line of code and a task list. Select the code and paste it.
