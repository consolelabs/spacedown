# Browser extension: one press, and the tab is a page

A new folder `web/extension/` with an extension for Chromium browsers. One press turns a raw Markdown file or an article into the page of `web/`, a second press goes back. `node web/extension/build.js` writes the folder; nothing is published by this change. Three notes of the last review of the web page are mended with it. The page also gets an icon and a line for search, its header block keeps the statistics script of Cloudflare out, its browser test no longer fails on a slow machine, and the Intel job of CI gets 25 minutes.

The browser parts ran in a macOS 27.3.1 test machine, in Chrome for Testing with an empty profile. Looked at there: both looks, light and dark, 1100 and 390 points wide, the row of the three dots open, an article in English and in Vietnamese, a raw file, the sentence for a page without an article, and 23 public pages. By a decision of the owner the pictures are not in the repo.

## Green run

```
Command: node web/extension/test/build-test.js
Exit: 0
Output: extension build: 9 passed
Verdict: PASS
```

```
Command: node web/extension/test/browser-test.js     (in the test machine, its 21 tests in ten browsers at the same time)
Exit: 0
Output: ran in 4 pages, 28 requests to another host     (the control: no walls, the attacks work)
        21 passed, 0 failed
Verdict: PASS
```

```
Command: node web/test/build-test.js; node web/test/browser-test.js     (the second one in the test machine)
Exit: 0
Output: web build: all 49 passed
        web page: all 75 passed
Verdict: PASS
```

The processor of every page six times slower:

```
Command: SPACEDOWN_TEST_SLOW=6 node web/test/browser-test.js; SPACEDOWN_TEST_SLOW=6 node web/extension/test/browser-test.js     (in the test machine)
Exit: 0
Output: web page: all 75 passed
        21 passed, 0 failed (ten browsers at the same time)
Verdict: PASS
```

On `main` the first of them stopped after 31 checks on a slow hosted Mac: "Cannot read properties of undefined (reading 'getBoundingClientRect')". The test took the sentence "Opening.", which comes after 0.4 s, for the end, and read a page that was not there yet. A person sees "Opening." and then the page. Both tests now wait for what they read.

## A press that was lost

Twice in about seven full runs a press found no page. A copy of the two tests in a loop, with six other browsers at work, showed it 4 times in 37 presses, each 5 to 10 seconds late, and never in 39 presses when the tab of the test before was closed. That tab left its window over the next one, macOS called the page hidden, and Chrome held its timers back. Ours waited for one of them, because a picture had failed. Now: 96 presses, none lost, 70 ms from the press to the page in place of 330 ms for a file with a picture that fails.

## Negative control

Two presses are two again:

```
Command: node web/extension/test/browser-test.js no.press     (in the test machine)
Exit: 0 (green before the mutation)
Mutation: page.js without its rule for a double click, background.js without onTheWay.has(tab.id)
Exit: 1 (under the mutation)
Output: FAIL no press is lost: /docs/plain.md: two presses with 0 ms between them
Restore: a fresh copy of the repo
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

A message after an update of the extension throws again:

```
Command: node web/extension/test/browser-test.js no.press     (in the test machine)
Exit: 0 (green before the mutation)
Mutation: page.js: ask() is "return chrome.runtime.sendMessage(message);"
Exit: 1 (under the mutation)
Output: FAIL no press is lost: after an update Original did nothing
Restore: a fresh copy of the repo
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

The two walls against hostile files and articles have their controls in the test itself: each wall down alone (the other holds), and both down (scripts run in 4 pages, 28 requests leave).

The web page takes no names off a document:

```
Command: node web/test/browser-test.js     (in the test machine)
Exit: 0 (green before the mutation)
Mutation: web/src/document.js without its two lines that take our class names and ids away
Exit: 1 (under the mutation)
Output: FAIL  32: the page alone takes our names off a document: ["11-names.md <a class=\"x\tsd-w-file\" ...
        web page: 1 of 75 FAILED
Restore: a fresh copy of the repo
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

A picture that comes while its file is read, and the look changed while a file opens:

```
Command: node web/test/browser-test.js     (in the test machine)
Exit: 0 (green before the mutation)
Mutation: web/src/app.js without the line of "reading", web/src/document.js without "doc === standing"
Exit: 1 (under the mutation)
Output: FAIL  19: a picture that comes while its file is read joins it: "Later,"
        FAIL  12: the look changes while a file opens: its title comes along: "Two,One"
        web page: 3 of 75 FAILED (the third: "12: the late error ...")
Restore: a fresh copy of the repo
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

## The review: a late error, a stranger's text, a closed tree

Seen in Chrome for Testing 159 before the mends, with pages made for it:

| Attack | Before | Now |
|---|---|---|
| The error of a stopped engine comes late, while the next one works | "cannot be opened now", the old file stays | the new file opens |
| `<img src=x onerror=...>` as words in the data of a shop page (`#application_config`) | the script runs in the site | nothing runs |
| The site has a `spacedown-page` element of its own | `attachInternals().shadowRoot` is our closed tree | `null` |
| "Select all" in our page | `getSelection().anchorNode` and its range are our elements | elements of the site only |
| `<p is="x-p">`, with the cleaning off | an element of the site inside our tree | dropped |
| `<div id="spacedown">` in the site | a press does nothing | our page opens |
| A script clicks "Save as .md" | the file is saved | nothing |
| The site takes our element out at once | its page can no longer scroll | its page is whole, the next press works |

Not seen: the first attack from a real stopped engine on demand; the late error is made up in the test. Steam itself was not tried. Text of a JSON-LD block was tried and never ran.

Defuddle now reads a copy. The article text of 15 public pages, old and new code on the same page, is the same line by line, and took 2 to 102 ms in place of 5 to 112.

Each mend taken out, in a copy of its own:

```
Command: node web/extension/test/browser-test.js <name>     (in the test machine; the last line: build-test.js)
Exit: 0 (green before the mutations)
Mutation: one mend taken out at a time
Exit: 1 (under each of the 13 mutations)
Output: Defuddle gets the page itself        FAIL hostile: all walls: ran, leaks "/leak-s1"
        our element is made in the page      FAIL a trap: got "internals"
        select all of the window             FAIL a trap: got "anchor", "focus", "range"
        taken out at once: no look           FAIL a trap: overflow stays "hidden"
        an id of the site is the press       FAIL a trap: it did not open
        clicks by script count               FAIL in the sandbox of GitHub: a click by script did something
        small pictures are not read          FAIL an article keeps ...: "A small face,The bay"
        shadow trees are not read            FAIL an article keeps ...: false
        a picture without an address         FAIL a picture without an address: asked for "/docs/empty.md"
        signs stay in the title              FAIL a title with hidden signs: "One\u001b[31mtwo..."
        no button while it opens             FAIL an engine that hangs: no way back
        every https address fits             FAIL a raw file on https: "open1,shy1,home1,name1"
        is= passes the second wall           FAIL the second wall: what is not on its lists goes
Restore: a fresh copy of the repo
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

```
Command: node web/test/browser-test.js     (in the test machine)
Exit: 0 (green before the mutation)
Mutation: web/src/document.js without "if (this !== worker)"
Exit: 1 (under the mutation)
Output: FAIL  12: the late error of a stopped engine leaves the new one alone: "say,One,3,4"
        web page: 2 of 75 FAILED
Restore: the line is back
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

## Not tested

Edge and Helium. A real store install. A person at a window: every press here came from the test.
