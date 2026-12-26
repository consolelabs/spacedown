# 1.4.0: Copy with place, 2026-12-26

Selected words go to the clipboard with the name of the file and the line, ready for a chat. In the preview it is an entry in the Services menu of macOS, in the browser page a button under the selection. Both use `SD.placeText` in `Resources/place.js`. The line comes from the marks the core puts around each line. Mermaid diagrams and `.mdx` files are the other half of this version: [mdx-mermaid.md](mdx-mermaid.md).

| Browser page | Dark |
|---|---|
| ![The button stands under the selected words](release-1-4-0/page-button.jpg) | ![The same in dark](release-1-4-0/page-dark.jpg) |

| Beside the Copy button of a block of code | Services menu in the preview, macOS 27.3.1 |
|---|---|
| ![It does not cover the Copy button](release-1-4-0/page-code.jpg) | ![Copy with place in the submenu Services](release-1-4-0/preview-menu.jpg) |

| A selection over a diagram, in the preview | Settings, General |
|---|---|
| ![First words, a flow chart and the last words are selected](release-1-4-0/preview-diagram.jpg) | ![The group Copy with place under Space bar](release-1-4-0/settings.jpg) |

## Seen in virtual machines

On macOS 27.3.1 and 27.2.1, the last round with a test build of this version:

- The entry is in the menu, also when the app was never opened. A line, code, table rows and several passages arrive as they should, and so does a selection over a diagram or over an `.mdx` box, from the preview and from the page.
- The Service starts the app without a window: the only one it has is fully clear, and the app quits after the copy. The next normal start shows the welcome. In 4 of 10 starts one look at the system, each about 0.08 s apart, found our app in front; then Finder was back by itself. The preview stays open with its selection.
- Words from TextEdit and from an ordinary page in Safari come as a plain quote without a file name.
- In Safari: mouse, keyboard, Tab and Return, Esc, scrolling, the lower edge of the window, a table, Command A, a refused clipboard, dark and print. Skim, Bionic and BeeLine are the same pixels as in 1.3.1.
- Settings in light and dark. "Open Keyboard Settings" opens the sheet Keyboard Shortcuts.
- A file of random bytes that ends in `.mdx` gets the icon view of macOS.

```
Command: pbpaste (after Services, Copy with place, over a diagram in the preview of draw.md)
Exit: 0
Output: draw.md, lines 3 to 10
        > First words here.
        >
        > Flow chart: Pick a day, Dry?, Illa Nau
        >
        > Last words her
Verdict: PASS
```

## Time from the key to the finished page

Middle of 5 presses, the signed 1.3.1 and this build in turns on the same machine. This build is the test build with the optimization of a release.

| System | Document | 1.3.1 | 1.4.0 |
|---|---|---|---|
| macOS 27.3.1, round 1 | 0.2 MB | 1,202 ms | 1,201 ms |
| macOS 27.3.1, round 2 | 0.2 MB | 1,205 ms | 1,081 ms |
| macOS 27.3.1 | 0.5 MB | 1,285 ms | 1,238 ms |
| macOS 27.2.1, round 1 | 0.2 MB | 2,298 ms | 2,447 ms |
| macOS 27.2.1, round 2, 7 presses | 0.2 MB | 2,348 ms | 2,287 ms |
| macOS 27.2.1, round 3, 7 presses | 0.2 MB | 2,208 ms | 2,129 ms |
| macOS 27.2.1 | 0.5 MB | 5,323 ms | 5,209 ms |

Single presses on 27.2.1 lie up to 500 ms apart in both builds. Above 200,000 characters there are no marks, so 0.5 MB shows the rest of the work alone.

## What another app hands over

The Service reads the web archive of the app the words come from. Crafted markup held it for seconds to minutes. Now each kind that was found is read once: 1 MB takes at most 0.25 s without a compiler. An archive over 10 MB is not read, the plain words are quoted. All of a document at the limit of the marks came to 2 to 3 MB, to 8 MB when it is nothing but tables, and takes 0.2 s. A mark in a page of someone else can no longer put a folder or a second line into the first line.

## Not seen

- Chrome, macOS 13 to 26, and a build signed with a Developer ID.
- When a window of Spacedown is already open, macOS brings it to the front on the click. The copy is right.

## Green run

```
Command: bash tests/place-service-test.sh
Exit: 0
Output: ok: a part of a line
        ok: a diagram between words
        ok: words of a web page that is not ours
        ok: no type of the result does
        ok: an archive over the limit: the plain quote
        place-service: PASS (15 checks)
Verdict: PASS

Command: node tests/place-lines-test.js <folder of 1.3.1>
Exit: 0
Output: ok   158 documents, 9977 marks: without them the page of before
        place-lines: PASS
Verdict: PASS

Command: bash scripts/tests.sh --part app
Exit: 0
Output: size-budget: app 3458036 bytes (budget 3528000)
        size-budget: dmg 1880493 bytes (budget 1966000)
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

Command: node integrations/safari/quick-look/test-place.js
Exit: 0 (green before the mutation)
Mutation: place.js of before the repair (in a copy, with texts of 40 KB and a limit of 0.5 s instead of 300 KB and 2 s, so that it ends)
Exit: 1 (under the mutation)
Output: FAIL broken markup is read once
             "<a, <style , spaces in code"
        FAIL a mark in the page of someone else: no folder, one line
Restore: the copy is thrown away
Exit: 0 (green in the tree)
Verdict: RED, as expected

Command: node integrations/safari/quick-look/test-mdx.js; node integrations/safari/quick-look/test-speed.js
Exit: 0 (green before the mutation)
Mutation: mdx.js and ql-render.js of before the repairs of #131 (5705c41)
Exit: 1 (under the mutation)
Output: FAIL: 0.1 MB of no-break spaces between imports: 35 times ordinary text
        FAIL: 0.1 MB of comments never closed: 45.1 times ordinary text
        FAIL 0.1 MB of signs of a comment ends in time
Restore: the copy is thrown away
Exit: 0 (green in the tree)
Verdict: RED, as expected
```

The last control is new in this version: these texts ran in node, where a compiler hid what is slow in the preview. They now run in the script engine of macOS with its compiler off (`time-core.js`), and the time counts against ordinary text of the same length: at most 10 times. On macOS 27.2 this found two old patterns with `^` in `ql-render.js` that still walked through the whole text, one of them for `[[wiki links]]`: 0.1 MB of `{/*` took 11.4 s, 12.0 s in 1.3.1, or 117 times ordinary text. Now it is 4 times. 180,000 random texts give the same page before and after. Three of the nine texts in `test-mdx.js` are quick with the old code there as well, so they guard nothing yet: the open braces before attributes, the comment in an import and the slashes.

## Reproduce

```sh
node integrations/safari/quick-look/test-place.js
bash tests/place-service-test.sh
mkdir /tmp/v131 && git archive 89a156b assets integrations scripts bin | tar xf - -C /tmp/v131
node tests/place-lines-test.js /tmp/v131
```
