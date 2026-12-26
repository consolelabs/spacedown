# 1.4.0: Copy with place, 2026-12-26

Selected words go to the clipboard with the name of the file and the line, ready for a chat. In the preview it is an entry in the Services menu of macOS, in the browser page a button under the selection. Both use `SD.placeText` in `Resources/place.js`. The line comes from the marks the core puts around each line. Mermaid diagrams and `.mdx` files are the other half of this version: [mdx-mermaid.md](mdx-mermaid.md).

| Browser page | Dark |
|---|---|
| ![The button stands under the selected words](release-1-4-0/page-button.jpg) | ![The same in dark](release-1-4-0/page-dark.jpg) |

| Beside the Copy button of a block of code | Services menu in the preview, macOS 27.3.1 |
|---|---|
| ![It does not cover the Copy button](release-1-4-0/page-code.jpg) | ![Copy with place in the submenu Services](release-1-4-0/preview-menu.jpg) |

## Seen in virtual machines

With a test build of this branch before it was joined with the diagrams, on macOS 27.3.1 and 27.2.1:

- The entry is in the menu, also when the app was never opened. A line, code, table rows and several passages arrive as they should.
- The Service starts the app without a window: the front app stays Finder in all 30 samples over the click, the only window of the app is fully clear, and the app quits after the copy. The next normal start shows the welcome.
- Words from TextEdit come as a plain quote without a file name (27.2.1).
- In Safari 27.3.1: mouse, keyboard, Tab and Return, Esc, scrolling, the lower edge of the window, a table, Command A, a refused clipboard, dark and print. Skim, Bionic and BeeLine are the same pixels as in 1.3.1.

```
Command: pbpaste (after a click on Services, Copy with place, in the preview of coast.md)
Exit: 0
Output: coast.md, lines 9 to 10
        > one   two
        >   th
Verdict: PASS
```

## Not seen yet

- The joined build in a virtual machine: a selection over a diagram or a component is proved by the tests below, not by eye. The group in Settings was looked at, but its picture is missing.
- The time from the key to the page at 0.5 MB against 1.3.1.
- Chrome, macOS 13 to 26, and a build signed with a Developer ID.
- When a window of Spacedown is already open, macOS brings it to the front on the click. The copy is right.

## Green run

```
Command: bash tests/place-service-test.sh
Exit: 0
Output: ok: a part of a line
        ok: a diagram between words
        ok: the web archive names the folder
        ok: no type of the result does
        place-service: PASS (12 checks)
Verdict: PASS

Command: node tests/place-lines-test.js <folder of 1.3.1>
Exit: 0
Output: ok   156 documents, 9845 marks: without them the page of before
        place-lines: PASS
Verdict: PASS

Command: bash scripts/tests.sh --part app
Exit: 0
Output: size-budget: app 3438301 bytes (budget 3528000)
        size-budget: dmg 1874252 bytes (budget 1966000)
        size-budget: ok
Verdict: PASS
```

The comparison leaves out documents with a Mermaid block: they were code before.

## Negative control

```
Command: bash tests/place-service-test.sh
Exit: 0 (green before the mutation)
Mutation: read() in place.js no longer steps over <!DOCTYPE html>, which each web archive starts with (in a copy of the tree)
Exit: 1 (under the mutation)
Output: FAIL: a part of a line "coast.md\n> !DOCTYPE html>sleep in three\n\n"
        place-service: 6 FAILED
Restore: the copy is thrown away
Exit: 0 (green in the tree)
Verdict: RED, as expected

Command: node integrations/safari/quick-look/test-marks.js
Exit: 0 (green before the mutation)
Mutation: lineOf() in ql-render.js forgets the lines the .mdx rewrite took out (in a copy of the tree)
Exit: 1 (under the mutation)
Output: FAIL told lines in an .mdx file
Restore: the copy is thrown away
Exit: 0 (green in the tree)
Verdict: RED, as expected
```

The copy holds fewer documents, so the counts of documents in `test-marks.js` fail there with and without the mutation. The line above fails only with it.

## Reproduce

```sh
node integrations/safari/quick-look/test-place.js
bash tests/place-service-test.sh
mkdir /tmp/v131 && git archive 89a156b assets integrations scripts bin | tar xf - -C /tmp/v131
node tests/place-lines-test.js /tmp/v131
```
