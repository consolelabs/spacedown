# What changed since the last read

A blue bar now stands beside each passage that is new since the reader last opened the document (setting `markChanges`). `changes.js` finds the passages, compares their fingerprints with the memory of the document, marks the new ones and says what to remember. The preview is marked at render time with HTML and CSS alone. The page of the `spacedown` command keeps its own memory in the browser and is marked when it opens.

## The states of one document

| What happens | What the reader sees | What is kept |
|---|---|---|
| First open, or memory lost | no marks, no number | every passage as seen |
| Same text | no marks | the same |
| Changed text | bars, their number | the new ones as shown now |
| Opened again inside ten minutes | the same marks | the same dates |
| Opened again after ten minutes | no marks | shown becomes seen |
| Mostly new (over 60 percent) | no bars, "mostly new" | like changed text |
| Moved | as if nothing happened | the host brings the memory along |
| Copied | no marks | a first open |
| Setting off, then on again | no marks | deleted, then a first open |

The ten minutes count for each passage, from the moment it was first shown. A document that changes at every open keeps each mark for its own ten minutes.

The test goes through every row and the steps between the rows with a clock it sets, both in the core and (first, same, changed, again, read, mostly new, copy, off, on) in a real browser.

## Green run

```
Command: node integrations/safari/quick-look/test-changes.js
Exit: 0
Output: passages (G1, G2, G8) ... marks (G3, G4, G6, G12) ... states ... memory (G10)
          ok: 840 opens agree with the reference (409 with bars, 42 mostly new, 389 without)
        the page of the preview
          ok: ia: every bar is 3 wide, 18 out from the text column at any depth, as high as its passage, not cut off
          ok: ia: the marks move nothing, no edge and no height      (the same for tm, paper, read, mono)
        the page of the CLI
          ok: the browser went through 11 pages
          ok: off: no marks, and every memory is deleted
          ok: a store that takes nothing: marks still show, no error
          ok: no error on any page
        changes: PASS
Verdict: PASS

Command: node integrations/safari/quick-look/test-contract.js
Exit: 0
Output: contract: PASS
Verdict: PASS

Command: node integrations/safari/quick-look/test-render.js
Exit: 0
Output: ql-render: PASS
Verdict: PASS

Command: node integrations/safari/quick-look/test-reading-off.js
Exit: 0
Output: reading-off: PASS
Verdict: PASS

Command: bash scripts/check.sh
Exit: 1
Output: smoke: 194 passed, 1 FAILED
          FAIL: preview host suite failed (test-host.sh)
Verdict: one check red. test-host.sh puts a memory of its own into the core and expects no other;
now changes.js returns a real one. With the four Reading plug-ins switched off inside that test
(one line, in the contract branch) it ends with host: PASS.
```

The reference of the random test reads the passages from marked's tokens, not from the HTML, and works out what is new from the plain list of all opens so far.

## Cost

A document of 0.5 MB, best of several runs on a busy Mac with Apple silicon: the time `changes.js` adds, marks and memory included. The limit is 40 ms. Without its compiler is the slow case: a sandboxed, hardened app without the JIT entitlement is expected to run JavaScriptCore that way.

| Document | JavaScriptCore | without its compiler | Render without marks (without compiler) |
|---|---|---|---|
| Prose, a list and a table (0.7 MB of HTML) | 4 to 5 ms | 34 to 37 ms | 414 ms |
| Many formulas and tables (2.6 MB of HTML) | 8 to 10 ms | 52 to 56 ms | 715 ms |

The second document is over the limit in the slow case, by about 15 ms. Not measured in the live panel.

## Pictures

The board and the build, 820 points wide, light and dark:

![Board and build side by side](changed-passages/beside-the-board.png)

The preview in the other four themes, light and dark:

![Preview in tm, paper, read and mono](changed-passages/preview-themes.png)

The page of the command in ia, tm, paper, read and mono (missing pictures: the sample was rendered away from its folder):

![Page, light](changed-passages/page-light.png)
![Page, dark](changed-passages/page-dark.png)

The line on top with the number is not part of this change.

## Negative control

```
Command: node integrations/safari/quick-look/test-changes.js
Exit: 0 (green before the mutation)
Mutation: changes.js, compare(): `shown: now - at < TEN_MINUTES ? at : null` becomes `shown: at` (a mark never ends)
Exit: 1 (under the mutation)
Output: FAIL: changed -> after ten minutes: read
        FAIL: changed -> changed again: both bars, each for its own ten minutes
        FAIL: 840 opens agree with the reference
        FAIL: before ten minutes the same, after them read      (the page of the CLI)
        changes: 9 FAILED
Restore: git checkout HEAD -- integrations/safari/quick-look/Resources/changes.js
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

## Still to be seen in the live panel

In a virtual machine or a clean macOS user:

- Open, change, open: bars. Again within ten minutes: the same bars. After ten minutes: none.
- Rename the file, move it to another folder: the bars stay. Duplicate it: a first open.
- An editor that writes a new file at the same place keeps the memory (the place is asked first).
- The 501st document pushes out the one opened longest ago.
- Setting off: no bars at once, and the folder with the memories is gone after the next preview.
- The bar beside a row of a wide table, and VoiceOver saying "New" before a marked passage.
- The time a 0.5 MB document takes to open, with the setting on and off.

## Reproduce

```
node integrations/safari/quick-look/test-changes.js
```

The browser part needs Helium, Chrome or Chromium (`SPACEDOWN_TEST_BROWSER` names another one) and is skipped without it. `SD_KEEP=1` keeps the pages it made.
