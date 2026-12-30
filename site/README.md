# The website

The pages of [spacedown.console.so](https://spacedown.console.so): home, `/support/`, `/contribute/`, `/privacy/`, the page for a wrong address, and `/read/`.

**Nothing is served from here yet.** Until the move is done, the live site comes from another place, and a change here does not show there. A maintainer says when that changes.

```
 pages.js   the words ─────────┐
 site.css   the look           ├──► build.js ──► site/dist/   the whole site, ready to serve
 img/       the pictures       │                   _headers   the headers, for Cloudflare Pages
 web/       the page /read/ ───┘
```

## Build and look

```bash
node site/build.js                       # writes site/dist, which git ignores
node web/test/serve.js site/dist 8000    # http://127.0.0.1:8000/, with the headers of the live site
bash scripts/tests.sh --part site
```

The build needs node and nothing else.

## What to know before a change

- The addresses are held by links in the app, the App Store listing and other sites. `test/build-test.js` lists them and fails when one is missing. `/support/` is the support address and `/privacy/` the privacy address of the App Store listing.
- `/read/` is built from [`web/`](../web/README.md). Change it there. The build adds only its share picture, which needs the full address of the site.
- The pages have no script, no inline style and load nothing from another host. The policy in `build.js` enforces it, and `/read/` has its own.
- Write a mail address with `mail()`: Cloudflare turns a bare one into a script, and the policy blocks it.
- The mail field at the end of the home page posts to our mail list, which knows this site by its host name. Keep the names of its fields.
- The pages describe the version people can download, so new words go live with the release, not before.
- `site.css` is the sheet of all websites of our small Mac apps, taken over on 2026-12-30. Some rules in it draw pictures of the other apps.
