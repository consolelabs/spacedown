# Two browser tests were red on a slow Mac

Main (e04dac7) was red on the hosted Mac: in the extension "the page came and ours did not", on the web page the sentence of the 20 s stop in place of the one of the size limit. The first one was a fault of the extension, the second one a fault of the test. Everything here ran in a macOS 27.3.1 test machine with 6 processors, in Chrome for Testing with an empty profile.

## What it was

**Extension, the case "a page on its way".** Chrome does not let the extension in when the press comes before the tab shows the new page, and it does not make up for it when the page is there. Both tries of `background.js` failed, and the sentence said "This page is still on its way. Spacedown opens with it." It never did. Now it says "This page is not here yet. Press again when you see it.", and the test does that.

```
Command: node late.js 0 0 close     (main; a press as soon as the tab has the address, 6 browsers at once)
Exit: 0
Output: 5 of 6: said This page is still on its way. Spacedown opens with it. came 0 after 9 s
                ! func Cannot access contents of the page. Extension manifest must request permission to access the respective host.
        1 of 6: came 1 after 133 ms
Verdict: the red of the hosted Mac, sentence and all
```

```
Command: node late4.js     (processor limit 6, beside 8 busy loops)
Exit: 0
Output: press after the first paint of the page: 9 of 9 opened
        press when its text is there, before the paint: 0 of 3 opened
Verdict: "when you see it" is the right moment
```

**Found under load: a site that opens two dialogs in a row took our page away.** One flag stood for two events of closing. They are counted now, and the place in the text is kept by hand.

```
Command: node raise.js     (six ways to open dialogs, six times each)
Exit: 0
Output: main:         two dialogs, next task  0 0 0 1 0 0     in the toggle event  0 0 0 1 0 0     the other four ways 24 of 24
        this branch:  all six ways 36 of 36, at the same place
Verdict: PASS
```

**Web page.** `sums.md` made a page of 30 million letters, which takes a slow machine more than 20 s. Now `serve.js` serves the worker with a limit of 300 000 letters: a small file of sums opens, a larger one gets the sentence.

## Other checks that hung on speed

- The browser of the extension test waited 300 ms for the background script. A press before it listens meets nobody. Now the script is asked.
- "A tab that is not seen" tested nothing: Chrome refused its preparation, and the error was swallowed. Now the preparation has to succeed, and the page has a picture that never comes.
- A sentence about waiting may come before the one a test looks for. The test waits for the one that fits.
- Two presses that took longer than 0.35 s were no double click: the pair is made again.
- Fixed waits before a press, after a dialog and for a late file became waits for the thing itself.
- Hostile pages are opened one after the other. Many windows at once cover each other, and a covered one stands still.

## Green run

```
Command: node web/extension/test/browser-test.js and node web/test/browser-test.js, both at the same time
Exit: 0 and 0
Output:                              extension              web page
        nothing beside them          22 passed,  57 s       77 passed,  23 s
        beside 10 busy loops         22 passed,  57 s       77 passed, 117 s
        every page 4 times slower    22 passed,  65 s       77 passed,  42 s
        ran in 4 pages, 28 requests to another host     (the control without walls, as before)
Verdict: PASS. The web page took 58 s before: one step waited 30 s for a sign that never came.
```

With the limit 8 beside 8 loops the 18 tests of the extension without the hostile files passed in 19 s.

## Negative control

```
Command: node web/extension/test/browser-test.js, node web/test/browser-test.js, each in a copy of its own
Exit: 0 (green before the mutations)
Mutation, exit 1 for each:
        the sentence of before               FAIL no press is lost: "This page is still on its way. Spacedown opens with it."
        a flag, not a count                  FAIL a dialog or popover: two at once took ours away
        a hidden page waits                  FAIL no press is lost: a tab that is not seen
        a second press within 0.35 s counts  FAIL no press is lost: two presses with 60 ms between them 0 !== 1
        no size limit                        FAIL a page too large to lay out is not shown: "page||page|"
        a limit of 90 million                FAIL a page too large to lay out is not shown: "... cannot be opened now ..."
Restore: a fresh copy of the repo
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

## Reproduce

In a test machine: `SPACEDOWN_TEST_BROWSER=<Chrome for Testing> node web/extension/test/browser-test.js`, the same for `web/test/browser-test.js`. `SPACEDOWN_TEST_SLOW=4` makes every page four times slower.

## Not tested

The hosted Mac itself, before the merge. With the processor limit 6 on every page and 6 loops at once the machine reached a load of 100, and an earlier state of the tests was red there: that is slower than any machine we know of.
