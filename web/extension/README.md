# The browser extension

One press on the icon, or Alt+Shift+M, turns the tab into a Spacedown page: a raw Markdown file as it is, or the main part of an article. The same press goes back to the original at the same place. For Chromium browsers.

- Build: `node web/extension/build.js` writes `web/extension/dist/`. Load it at `chrome://extensions` with Developer mode and "Load unpacked". Add `--safari` to output a Safari MV3 manifest without `minimum_chrome_version` and without `importScripts` in `background.js` or `worker.js`.
- Tests: `node web/extension/test/build-test.js`, and `node web/extension/test/browser-test.js` with `SPACEDOWN_TEST_BROWSER` set to Chrome for Testing. Run the second one in a test machine.
- Permissions: `activeTab`, `scripting`, `storage` (the look). No site, no warning, nothing runs before a press.

```
 press ──► background.js ──► page.js in the tab ──► article.js: the text, or Defuddle for an article
                ▲                   │
                │ text              ▼
             worker.js ──► HTML ──► document.js ──► wall.js ──► a closed shadow tree in a modal dialog
```

## Why over the tab, and not a frame
1. GitHub sends a raw file with the policy `sandbox`. A frame of the extension inherits it: its scripts do not run.
2. The isolated world of the extension works there. The policy of the site does not stop its pictures, styles and fonts.
3. The shadow tree keeps the styles of the site out, and ours in.
4. The dialog lies above everything of the site. The Tab key and find in page stay in ours.
5. The site is not changed, so going back is taking ours away.
6. Find in page finds our text. With a frame it found the text below.
7. Paper has all pages of ours. A frame is cut at the window.
8. Pictures are asked for by the page they belong to, so a site that checks the sender still sends them.
9. The scripts of the site go on, as in both ways. They cannot reach into the closed tree (below).
10. The price: no policy of ours stands around the page. `wall.js` takes its part.

## The first second
The page stands up in one step, when its letters (at most 0.6 s) and its first four pictures (at most 0.25 s) are there. A picture gets the size the site already knew. So there is no half page and nothing moves.

## No press is lost
- The page waits for no timer in a tab that is not seen, and not for a picture that failed.
- Two presses within 0.35 s are one: a double click does not open and close.
- A page that is still loading: ours opens with it, and after 1.5 s one sentence says so.
- A press before anything of the page is seen (a new tab, a slow server, a slow computer): Chrome does not let the extension in, and does not make up for it later. One sentence says so and asks for a new press.
- A site that opens two dialogs at once does not push ours out.
- When the browser refuses, the press is tried once more after 0.25 s, then one sentence says why.
- After an update of the extension the old page still goes back, by its own button and by the icon.

## What the site can see and do
It sees an empty element `spacedown-page` in its page, and nothing of what stands in it. Four ways into the closed tree are shut, and the browser test tries each of them:

- The site has an element of its own with our name. Ours is made in a document without a window, so it never gets the tree from the browser.
- "Select all" sets the selection of our tree, not that of the window, whose range would name our elements.
- `<p is="x-y">` in a text would be an element of the site inside our tree. `SD.sanitize` drops the name, and `wall.js` the element.
- A click made by a script does nothing on our buttons, and opens no tab through the extension.

Defuddle makes elements out of text. It gets a copy of the page in a document without a window, where no picture loads and no handler runs.

A site can still take our element out of its page. Then its page is whole again, and the next press works.

## Known, and left so
- A link opens in the same tab, as on the site itself. Going back shows the site, without our page.
- Opening our page closes an open menu (popover) of the site. It stays closed after going back.

## Two walls
1. `SD.sanitize`, in the background worker, as in the Mac preview.
2. `wall.js` reads the parsed page and lets known elements, attributes and addresses through, as a copy: in Chrome a handler such as `onerror` outlives its attribute when an extension takes that away. A picture may come from the host of the document; an article may also take the pictures its page showed before. Anything else is a box with its address.

### Pictures in a raw file on the web
A README names badges and screenshots on other hosts. The press is the wish to read this page, so every https picture of a raw https file on a host with a public name is asked for, and that host learns that somebody reads it, as on any page with a picture:

1. The first request goes without a referrer and without cookies.
2. A host that does not allow such a request (it sends no CORS header) refuses it. It is asked **once more, the normal way, and this second request may carry the cookies the browser holds for that host**, still without a referrer. The browser keeps its own rules for cookies of other sites.
3. What fails again leaves its words.

An address in numbers (`192.168.1.1`), `localhost`, a name without a dot and the names of a home or an office (`.local`, `.lan`, `.internal`, `.home.arpa` and the like) keep the box: a file on the web has no business there. A public name that leads to such an address, or a redirect to one, is not noticed.

A file from disk, on http or on localhost asks no other host: it keeps the box.

The browser test takes each wall down alone (the other has to hold), and both (the attacks have to work).

Defuddle 0.19.13 is in `vendor/`, unchanged; `build.js` checks its hash. Its ways to ask a server are shut in `article.js`.
