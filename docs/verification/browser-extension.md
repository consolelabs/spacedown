# Browser extension: one press, and the tab is a page

A new folder `web/extension/` with an extension for Chromium browsers. One press turns a raw Markdown file or an article into the page of `web/`, a second press goes back. `node web/extension/build.js` writes the folder; nothing is published by this change. Three notes of the last review of the web page are mended with it. The page also gets an icon and a line for search, its header block keeps the statistics script of Cloudflare out, its browser test no longer fails on a slow machine, and the Intel job of CI gets 25 minutes.

The browser parts ran in a macOS 27.3.1 test machine, in Chrome for Testing with an empty profile. Looked at there: both looks, light and dark, 1100 and 390 points wide, the row of the three dots open, an article in English and in Vietnamese, a raw file, the sentence for a page without an article, and 23 public pages. By a decision of the owner the pictures are not in the repo.

## Green run

```
Command: node web/extension/test/build-test.js
Exit: 0
Output: extension build: 7 passed
Verdict: PASS
```

```
Command: node web/extension/test/browser-test.js     (in the test machine, its 17 tests in seven browsers at the same time)
Exit: 0
Output: ran in 4 pages, 28 requests to another host     (the control: no walls, the attacks work)
        17 passed, 0 failed
Verdict: PASS
```

```
Command: node web/test/build-test.js; node web/test/browser-test.js     (the second one in the test machine)
Exit: 0
Output: web build: all 49 passed
        web page: all 73 passed
Verdict: PASS
```

The processor of every page six times slower:

```
Command: SPACEDOWN_TEST_SLOW=6 node web/test/browser-test.js; SPACEDOWN_TEST_SLOW=6 node web/extension/test/browser-test.js     (in the test machine)
Exit: 0
Output: web page: all 73 passed
        17 passed, 0 failed (seven browsers at the same time)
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
        web page: 1 of 71 FAILED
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
        web page: 2 of 73 FAILED
Restore: a fresh copy of the repo
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

## Not tested

Edge and Helium. A real store install. A person at a window: every press here came from the test.
