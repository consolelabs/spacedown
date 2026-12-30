# The website

The pages of [spacedown.console.so](https://spacedown.console.so): home, `/support/`, `/contribute/`, `/privacy/`, the page for a wrong address, and `/read/`.

**Nothing is served from here yet.** Until the move is done, the live site comes from another place, and a change here does not show there. The deploy below is ready and has not run. A maintainer says when that changes.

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

## Deploy

A maintainer starts it, from `main` only. A merge deploys nothing.

```bash
gh workflow run site-deploy.yml --ref main
```

`.github/workflows/site-deploy.yml` tests and builds the site, uploads it to the Cloudflare Pages project `spacedown`, then runs `site/check.js`: every address and its headers have to be what this build says. Cloudflare switches to a new version in one step when the upload is complete, so a failed upload leaves the live pages as they are. The key is in the GitHub environment `production`, which only `main` can use, and it can edit Pages and nothing else.

To look at a build before that, a maintainer uploads it by hand with `--branch <any name but main>`. That makes a preview at `https://<name>.spacedown.pages.dev`, which tells search engines to stay away. `node site/check.js <its address>` checks it the same way.

`site/deploy/` holds the version of Wrangler and a lockfile for all it brings: that code runs next to the key. For a newer one, change the version in `package.json`, run `npm install --prefix site/deploy --package-lock-only --ignore-scripts`, read what changed, and upload a preview with it first.

### The way back

When the new version is live and wrong, go back to the one before. It takes seconds and needs no build:

1. Cloudflare dashboard, Workers & Pages, `spacedown`, Deployments.
2. In the list of production deployments, open the menu of the one before the newest, and choose "Rollback to this deployment".
3. Look at `/`, `/support/`, `/privacy/` and `/read/`.

Cloudflare keeps the last 100 deployments, and a preview cannot be a target. Then fix `main` and deploy again: the next deploy replaces the version you went back to. A browser that has `/read/` offline gets the older version at its next visit with internet.

## What to know before a change

- The addresses are held by links in the app, the App Store listing and other sites. `test/build-test.js` lists them and fails when one is missing. `/support/` is the support address and `/privacy/` the privacy address of the App Store listing.
- `/read/` is built from [`web/`](../web/README.md). Change it there. The build adds only its share picture, which needs the full address of the site.
- The pages have no script, no inline style and load nothing from another host. The policy in `build.js` enforces it, and `/read/` has its own.
- Write a mail address with `mail()`: Cloudflare turns a bare one into a script, and the policy blocks it.
- The mail field at the end of the home page posts to our mail list, which knows this site by its host name. Keep the names of its fields.
- The pages describe the version people can download, so new words go live with the release, not before.
- `site.css` is the sheet of all websites of our small Mac apps, taken over on 2026-12-30. Some rules in it draw pictures of the other apps.
