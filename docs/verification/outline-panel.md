# Proof of done: outline-panel

The preview gets a button "Outline", left of X-ray. A click opens a list of the headings of level 1 to 3 over the page, a click on a line goes there, and a click on the button or on the page closes the list. A document with fewer than three headings gets no button. It works with a hidden checkbox and links, because the panel runs no script. The page of the CLI keeps its own outline. The setting is `outlineInPreview`; off, the page is the same as without the plug-in.

## Green run

```
Command: node integrations/safari/quick-look/test-outline.js
Exit: 0
Output: 21 lines "ok", outline: PASS
Verdict: PASS
```

In a headless browser at 820 points with scripts off, as in the panel, and once on the page of the CLI:

```
Command: node docs/verification/outline-panel/browser-check.js
Exit: 0
Output:
  ok: closed at first
  ok: a click on the button opens the list
  ok: the page does not move
  ok: the list is at the top right, over the page
  ok: a click on "Four days on the Arrel coast"'s fifth line goes to that heading, clear of the toolbar (1196,44,32)
  ok: the list stays open after it
  ok: a click on the page closes the list
  ok: and the page stays where it was
  ok: a second click on the button closes it
  ok: the page still scrolls beside the open list
  ok: print shows neither button nor list
  ok: a list longer than the window ends inside it (628,640,2945,590,true)
  ok: and scrolls in its own box
  ok: 560 links in 122 documents of the repo reach a heading
  ok: light by choice on a dark Mac is light
  ok: the CLI page has its own outline and only that
browser: PASS
Verdict: PASS
```

```
Command: node integrations/safari/quick-look/test-contract.js
Exit: 0
Output: contract: PASS
Command: node integrations/safari/quick-look/test-render.js
Exit: 0
Command: bash scripts/check.sh
Exit: 0
Output: smoke: all 192 passed; check: 0 failed
Verdict: PASS
```

## Pictures

The drawing on the left, the page on the right:

![beside the design](outline-panel/beside-the-design.png)

| | closed | open |
|---|---|---|
| light | ![closed](outline-panel/closed-light.png) | ![open](outline-panel/open-ia-light.png) |
| dark | ![closed](outline-panel/closed-dark.png) | ![open](outline-panel/open-ia-dark.png) |

The other four themes (Thinking Machines, Paper, Read, Mono):

![themes](outline-panel/themes.png)

A long list scrolls in its own box:

![long](outline-panel/long.png)

## Negative control

```
Command: node integrations/safari/quick-look/test-outline.js
Exit: 0 (green before the mutation)
Mutation: delete the line "if (list.length < FEWEST) return html;" in outline.js
Exit: 1 (under the mutation)
Output:
  FAIL: two headings: no button, no list, no ids
  FAIL: a heading with no words does not count
  FAIL: headings inside code are not headings
  FAIL: one render leaves nothing for the next
outline: 4 FAILED
Restore: git checkout HEAD -- integrations
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

## Still to be seen in the live panel

Only headless pictures were made. In a virtual machine: the button opens the list, a line jumps to its heading, a click on the page closes the list, light and dark.

## Reproduce

```
node integrations/safari/quick-look/test-outline.js
SPACEDOWN_TEST_BROWSER=<a Chromium-family browser> node docs/verification/outline-panel/browser-check.js
```
