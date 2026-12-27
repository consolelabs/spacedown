# The web page and its scripts come from one build

On the live site on 27 December, `/read/engine.js`, `app.js`, `worker.js` and `page.css` came with `max-age=14400`, and `/read/` with `max-age=0`. The build sets no rule for the scripts: Pages sends `max-age=0`, the zone lifts it. So a rule in `_headers` would change nothing, and the addresses carry a mark of the build. `no-transform` stays on the page alone.

The extension says one sentence when an element of the site with the id `exports` takes Defuddle away.

```
Command: node web/test/build-test.js; node web/extension/test/build-test.js
Exit: 0
Output: web build: all 50 passed
        extension build: 10 passed
Command: node web/test/browser-test.js; node web/extension/test/browser-test.js     (in a macOS test machine, Chrome for Testing 159; scripts are kept for 4 hours, as on the live site)
Exit: 0
Output: web page: all 76 passed
        extension: 22 passed, 0 failed
Verdict: PASS
```

## Negative control

```
Command: node web/test/browser-test.js; node web/extension/test/browser-test.js keeps.Defuddle     (in the test machine)
Exit: 0 (green before the mutations)
Mutation: web/build.js without marked(dir); a mark that never changes; background.js without its line for "article"
Exit: 1 (under each of the three)
Output: FAIL  after a new build the page and all its parts are the new ones: ["Here,1","Here,1",["app.js","document.js","worker.js", ... (twice)
        FAIL a page that keeps Defuddle to itself: one sentence
Restore: a fresh copy of the repo
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

The first full check of this change failed in three tests of the extension. When the test "an engine that hangs" failed, it left its slow engine to all tests after it; now it always puts a new one in place. Why two tests failed before that is not known: neither came back in 14 runs, also not at a load of 42. A FAIL line now carries its reason. Not tested: the marks on Cloudflare itself. That needs a deploy.
