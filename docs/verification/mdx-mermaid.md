# .mdx files and Mermaid diagrams, 2026-12-26

The preview opens files that end in `.mdx`, `.mdown` and `.mkd`. In an `.mdx` file nothing is run: import and export lines and comments are not shown, and a component is a box with its name. A `mermaid` block is drawn by Pele 1.13.0, in the colours of the theme. The size budget goes up for the engine. The core marks each line with its file and number, which nothing uses yet: "Copy with place" follows in its own pull request.

This brings in the work of #108. The commit of its author is part of the branch; [pele-mermaid.md](pele-mermaid.md) is the proof that came with it.

## Not seen yet

- The browser page of the CLI: the copy button on a diagram, a diagram beside the outline and the box of a component there are checked by tests that read the HTML and the style rules, not by eye.
- A diagram in its larger view that is larger than the window, so that it scrolls.
- macOS 13 was not run. With iA Writer installed these files have its type, which the extension listed before; that was read from its Info.plist, not tried.
- `test-changes.js`, `test-panel-network.js` and the smoke sections that open a browser were not run on this Mac; the check machine runs them.

## Green run

```
Command: for t in render contract sanitize boxdraw xray present reading-off outline reading opening speed marks mdx diagrams; do node integrations/safari/quick-look/test-$t.js; done
Exit: 0 for each
Output: mdx: PASS (73 checks), diagrams: PASS (46 checks)
Verdict: PASS

Command: bash tests/smoke.sh --only <section>, for cli, render, docx, bundle, fonts, polish
Exit: 0 for each
Output: smoke: all 36, 22, 10, 6, 2 and 7 passed
Verdict: PASS

Command: bash scripts/tests.sh --part app
Exit: 0
Output: size-budget: app 3400403 bytes (budget 3528000)
        size-budget: dmg 1854899 bytes (budget 1966000)
Verdict: PASS, with the room for the signature kept

Command: bash tests/size-budget-test.sh
Exit: 0
Output: size-budget-test: 7 passed, 0 failed
Verdict: PASS
```

The line marks change nothing on a page but themselves: `test-marks.js` takes them out again and compares every document of the repo in six settings.

## Who answers for the new file types

macOS 27.3.1 in a VM, an early build of this branch with the two types, four files with the same text. The formula is drawn in all four, so Spacedown answered; the preview of macOS shows it as `$a^2+b^2$`.

![The same text as .mdx, .mdown, .mkd and .md in the preview](mdx-mermaid/file-types-27.3.1.png)

## The live preview

Unsigned builds of this branch in two VMs. The pictures on 27.3.1 are from the commit before the limit of the line marks went down.

macOS 27.3.1: a flow chart with a broken diagram below it, the same chart after a click, a wide diagram and a pie, a sequence and a Gantt chart, an `.mdx` file; then dark.

![Diagrams and an .mdx file on macOS 27.3.1](mdx-mermaid/look-27.3.1.png)

macOS 27.2.1:

![Diagrams and an .mdx file on macOS 27.2.1](mdx-mermaid/look-27.2.1.png)

## Time of the line marks

From the key to the finished page, middle of 6 to 8 presses, with the signed 1.3.1 in the same round. The limit was: at most 100 ms more.

| System, document | 1.3.1 | This branch, with marks |
|---|---|---|
| 27.3.1, 0.5 MB | 1,521 and 1,546 ms | 1,177, 1,388, 1,397 and 1,331 ms |
| 27.2.1, 100 KB | 1,849 ms | 1,815 ms |
| 27.2.1, 200 KB | 2,476 ms | 2,517 ms |
| 27.2.1, 300 KB | 3,301 ms | 3,435 ms: too slow |
| 27.2.1, 0.5 MB | 6,020 ms | 6,540 ms: too slow |

So `MAX_MARKED` went from 1,000,000 to 200,000 characters. With that, 0.5 MB takes 5,866 ms on 27.2.1 (middle of 4). Only 100, 200, 300 and 500 KB were measured, so the true border lies between 200 and 300 KB.

## Time of the new steps

With the compiler of the script engine off, as in the preview, on this Mac.

| Document | Time |
|---|---|
| `.mdx`, 20 KB, the new step alone | 1 ms |
| `.mdx`, 0.5 MB, the new step alone | 23 ms |
| ten diagrams, whole page | 14 ms |
| 400 diagrams, whole page | 449 ms; the 4 MB limit leaves the last 76 as code |

## What the first run on the check machine found

`smoke:quicklook` was red on 6968ef5, for two reasons, both from the line marks:

- A picture whose address starts with a control character, such as `&#1;//example.com/a.png`, lost its address, so its box was missing. Now the characters go at the start of an address and are `%01` to `%05` inside it, as a browser reads them. `test-marks.js` has the case.
- `test-host.sh` said that the core never gets the name of the document. It does now, for the marks. The test asks for the name, and that the folder is nowhere.

## What the review found

Texts of 0.1 MB made to be slow, whole page, compiler off. Nothing can stop the script in the preview, so the first held it for a minute.

| Text | Before | Now |
|---|---|---|
| `.mdx`: `import 'a'`, spaces, `!` | 62 s | 0.05 s |
| `.mdx`: `export function` and spaces, `export class` and empty lines | the same kind: 2.7 s at 20 KB | 0.04 s, 0.14 s |
| `.mdx`: `<a \{` many times, then as many `}` | 7.3 s | 0.63 s |
| `.mdx`: `import 'a'` and a line with a no-break space, many times | 2.9 s | 0.2 s |
| `.mdx`: `{/*` many times | 4.6 s | 0.16 s |
| `.md`: `<A`, spaces, `!` (also in 1.3.1) | 19 s | 0.05 s |

The times before are those of the review, on the same Mac. `test-mdx.js` and `test-speed.js` hold these texts, each with a limit of 2 seconds. For the pages of `.md` files nothing changes: 304,000 random texts gave the same page before and after.

A file ending in `.mdx`, `.mdown` or `.mkd` that is no UTF-8 text, such as an MDict dictionary, now gives an error back instead of an empty page, and a dictionary is not read to its end (`test-host.sh`). That macOS then shows the icon has not been looked at in the live preview.

## Known

- A component in backticks inside a block of small HTML tags loses its name: ``<p>Use the `<Button>` component.</p>`` shows "Use the `` component". Backticks mean nothing in a block of HTML, so the name is a tag there; `.md` files do the same, also in 1.3.1. The review found it in 3.3% of its random texts with such parts.
- 3 of 49,000 other random `.mdx` texts lost a word. All three have a loose `$` or backtick, two of them in a block of HTML.
- The wished height of the window reckons a wide diagram at the width of the column, and leaves out the edge of a component's box, so the window of an `.mdx` file comes out a little short.
- The grey line under a diagram that is shown as code stands close to the block.

## Negative control

```
Command: node integrations/safari/quick-look/test-diagrams.js
Exit: 0 (green before the mutation)
Mutation: address() in diagrams.js writes the light colours into the dark picture too
Exit: 1 (under the mutation)
Output: FAIL: M5 ia: ink and paper of the theme
        diagrams: 11 FAILED
Restore: git checkout HEAD -- integrations/safari/quick-look/Resources/diagrams.js
Exit: 0 (green after the restore)
Verdict: RED, as expected

Command: node integrations/safari/quick-look/test-mdx.js
Exit: 0 (green before the mutation)
Mutation: the source hook in mdx.js no longer asks whether the file is .mdx
Exit: 1 (under the mutation)
Output: FAIL: X1 a .md file has none of it
        mdx: 1 FAILED
Restore: git checkout HEAD -- integrations/safari/quick-look/Resources/mdx.js
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

## Reproduce

```sh
node integrations/safari/quick-look/test-mdx.js
node integrations/safari/quick-look/test-diagrams.js
SEED=5 ROUNDS=9000 node integrations/safari/quick-look/test-mdx.js   # other random documents
bash scripts/tests.sh --part app
```
