# The web page

One page that opens a Markdown file in the browser, with the engine and the look of the Mac preview. The file never leaves the device: the page is static, and its policy allows no request to another host.

```
 a file, dropped or chosen
        |
   src/app.js ........ files in, Option C controls (4 looks, A-/A+, appearance, TOC), PWA registration, Back and Forward
        |
   src/document.js ... the open document: { name, text, pictures, base } in, a page out
        |        ^
        v        |  HTML
   src/worker.js ..... the engine of integrations/safari/quick-look/Resources, in a worker
```

## Build and look

```bash
node web/build.js              # writes web/dist/read/ and web/dist/_headers
node web/test/serve.js         # http://127.0.0.1:8000/read/, with the headers of the live site
bash scripts/tests.sh --part web
```

The build needs node and nothing else. Every address in the folder is relative, so it works at any place. `_headers` is the block for Cloudflare at `/read/`: `site/build.js` puts it after the `/*` block of the site. Its `!` lines take off the policy of the site first, because two policies would both count. The page itself is sent with `no-transform`, so that Cloudflare writes no script of its own into it; the engine is not, because the same word turns compression off.

The live site lets browsers keep scripts and styles for 4 hours, whatever `_headers` says: Pages sends `max-age=0`, and the setting "Browser Cache TTL" of the zone lifts it. So the build puts a mark of their content behind their addresses (`app.js?v=0a1b2c3d4e`). The page itself is asked for each time, and brings the parts of its own build.

## Parts

| Path | What it is |
|---|---|
| `src/document.js` | The open document by itself. It knows nothing of the page around it, so another host can use it |
| `src/index.html` | The empty page. It is complete without a script |
| `src/shell.css` | The few things around the page. The page itself has the stylesheets of the Mac preview |
| `src/manifest.webmanifest` | Standalone PWA manifest so `/read/` installs and opens local files offline |
| `src/touch-icon.png` | The icon of a phone. The small one is `extension/icons/icon_32.png` |
| `src/sw.js` | Service Worker precaching the fingerprinted assets of this build for offline reading |
| `fonts/` | The two fonts in parts, so a visitor loads 18 KB for Latin text and 6 KB more for Vietnamese. `make.py` cuts them |
| `licenses/` | License texts that are nowhere else in the repo. The build writes them all into `licenses.txt` |
| `test/hostile/` | Files that try to break out. Do not open them in a page you care about |

## How a stranger's file stays harmless

1. `SD.sanitize`, the cleaning of the Mac preview, runs first, in a worker that sees no page.
2. The policy lets only our own script files run, with no `unsafe-inline` and no `unsafe-eval`, and allows no other host.
3. The page drops frames, forms, `meta` and `base` once more, because a policy cannot stop a page that sends the reader away.
4. The controls have names that start with `sd-`. The cleaning takes such names out of a document, so a file cannot dress up as a control. The page takes them off once more, and everything of a document goes when the next one opens or on Back.
5. There is nothing to steal: no account, no cookie, no stored document. An engine that hangs is stopped after 20 seconds.

`test/browser-test.js` takes one wall down after the other and shows that the other still holds, and that the attacks work with both down.
