# Web page: read a Markdown file in the browser

A new folder `web/` with one static page. A file dropped, chosen or pasted opens as a page with the engine and the look of the Mac preview, and never leaves the device. `node web/build.js` writes the folder; nothing is deployed by this change.

The browser parts ran in a macOS 27.3.1 test machine, in Chrome for Testing with an empty profile. The page was looked at there in WebKit and in Chrome: 1080 and 390 points wide, light and dark, both looks, every state, and A4 paper from Chrome. By a decision of the owner the pictures are not in the repo.

## Green run

```
Command: node web/test/build-test.js
Exit: 0
Output: web build: all 43 passed (first visit 221 KB, 45 dangers with the cleaning off, 0 with it)
Verdict: PASS
```

```
Command: node web/test/browser-test.js     (in the test machine)
Exit: 0
Output: with both walls down: scripts of 1 files ran, 11 requests left
        web page: all 65 passed
Verdict: PASS, with the temporary styles of this branch and with the stylesheets of contract/release-1-6 at 0535185
```

The header block, asked with curl from both local servers of Cloudflare, behind a `/*` block like the one of the live site:

```
Command: wrangler dev; wrangler pages dev; curl -sI /read/ and /read/worker.js
Exit: 0
Output: /read/           one content-security-policy, the one of web/build.js; referrer-policy: no-referrer
        /read/worker.js  content-security-policy: default-src 'none'; script-src 'self'
        /                the policy of the site, unchanged
Verdict: PASS
```

Time from the bytes to the laid out page, WebKit in the test machine: 20 KB 0.05 s, 0.5 MB 0.33 s, 3 MB 2.6 s.

## Negative control

The cleaning of the engine is off:

```
Command: node web/test/build-test.js
Exit: 0 (green before the mutation)
Mutation: web/build.js, engine(): "function sanitize(html, keepToc) {" becomes "function sanitize(html, keepToc) { return html;"
Exit: 1 (under the mutation)
Output: FAIL  hostile 01-scripts.md: nothing dangerous is left: <script> onerror= onload= <animate> onbegin=
        (and 02 to 07, 09, and "engine.js is every file of load-order.txt, unchanged")
        web build: 9 of 43 FAILED
Restore: git checkout HEAD -- web/build.js
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

The policy allows everything:

```
Command: node web/test/browser-test.js     (in the test machine)
Exit: 0 (green before the mutation)
Mutation: web/build.js: PAGE_POLICY starts with "default-src * data: blob: 'unsafe-inline'"
Exit: 1 (under the mutation)
Output: FAIL  32: the policy and the page alone: nothing runs, nothing leaves: {"ran":["01-scripts.md 1e 1d 1e "], ...
Restore: git checkout HEAD -- web/build.js
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

The sign stays in the corner on a narrow window too:

```
Command: node web/test/browser-test.js     (in the test machine)
Exit: 0 (green before the mutation)
Mutation: web/src/shell.css: "max-width: 860px" becomes "max-width: 0px"
Exit: 1 (under the mutation)
Output: FAIL  6: the sign lies over no text, 320 to 1280 points, ia: [[320,3,467],[390,3,467],[600,2,467]]
        web page: 4 of 65 FAILED
Restore: git checkout HEAD -- web/src/shell.css
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

The test keeps a control of its own: with the cleaning and the policy both off, the attacks run and requests leave.

## After the review

The review found two holes. A class such as `x&amp;Tab;sd-w-file` passed the cleaning and became the name of our file input, so "Open another file" clicked a link of the document. And `</section>` put loose words of a document into the page, where they stayed after the next file and after Back. The page now takes our names off every part of a document, holds its file input from the start, puts loose words into an element, and removes everything of a document when the next one opens or on Back. Also: the newest of two files wins, and a page over 30 million letters of HTML is not laid out. Both attacks and their relatives are `web/test/hostile/11-names.md` and `12-loose-words.md`.

```
Command: node web/test/browser-test.js     (in the test machine, with the cleaning of the engine not mended yet)
Exit: 0
Output: web page: all 68 passed
Verdict: PASS
```

```
Command: node web/test/browser-test.js     (in the test machine, the attacks only)
Exit: 0 (green before the mutation)
Mutation: app.js, document.js and worker.js as they were before the mend
Exit: 1 (under the mutation)
Output: FAIL  32: all walls: ... 11-names.md: clicked <a class="x sd-w-file" href="https://evil.example/read/" target="_blank" ...
        01 to 12: words of the document are still in the page after Back
        web page: 2 of 6 FAILED
Restore: the files of this branch
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

## With main at 1.6.0

Main is in, `web/look-temporary/` is gone, and both looks come from the stylesheets of the preview. The cleaning of the engine now refuses the names of hostile files 11 and 12 by itself, so the page and the engine each hold alone.

```
Command: node web/test/build-test.js
Exit: 0
Output: web build: all 47 passed (first visit 218 KB, 47 dangers with the cleaning off, 0 with it)
Verdict: PASS
```

```
Command: node web/test/browser-test.js     (in the test machine)
Exit: 0
Output: web page: all 68 passed
Verdict: PASS
```

Both looks were looked at again in WebKit and Chrome: wide and phone, light and dark.

## Reproduce

```bash
node web/build.js && node web/test/serve.js     # look at it: http://127.0.0.1:8000/read/
node web/test/build-test.js
bash scripts/tests.sh --part web                # with SPACEDOWN_TEST_BROWSER, on a test machine or in CI
```

## Not tested

A real phone or a simulator, Windows, Android, Firefox, a drag by hand, the file dialog, paper from Safari, VoiceOver, and the live address.
