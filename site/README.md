# The website

The pages of [spacedown.console.so](https://spacedown.console.so): home, `/support/`, `/contribute/`, `/privacy/`, the page for a wrong address, and `/read/`.

**The live site is built and deployed from here, and only from here.** A merge that changes `site/` or `web/` goes live by itself some minutes later.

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

A merge to `main` that changes `site/`, `web/` or the workflow starts it. So the last look is the one at the pull request.

`/read/` also has parts from elsewhere: the render core and the fonts of its formulas (`web/README.md`). A change of only those does not start a deploy. It goes live with the next one, or when a maintainer starts it by hand:

```bash
gh workflow run site-deploy.yml --ref main
```

`.github/workflows/site-deploy.yml` tests and builds the site, uploads it to the Cloudflare Pages project `spacedown`, makes sure that this version went live, then runs `site/check.js`: every address and its headers have to be what this build says. Cloudflare switches to a new version in one step when the upload is complete, so a failed upload leaves the live pages as they are. The key is in the GitHub environment `production`, which only `main` can use, and it can edit Pages and nothing else.

To look at a build before the merge, a maintainer uploads it by hand with `--branch <any name but main>`. That makes a preview at `https://<name>.spacedown.pages.dev`, which tells search engines to stay away. `node site/check.js <its address>` checks it the same way.

`site/deploy/` holds the version of Wrangler and a lockfile for all it brings: that code runs next to the key. For a newer one, change the version in `package.json`, run `npm install --prefix site/deploy --package-lock-only --ignore-scripts`, read what changed, and upload a preview with it first. A pull request that changes this folder also gets a check that installs and starts it without the key (`site-deploy-check.yml`).

### The way back

Read the summary of the run first. It says what is live.

| The run says | What to do |
|---|---|
| "nothing went live" | Nothing to take back. The live pages are the ones from before |
| "Live now", and "Check every live address" or "Upload" is red | The new version is live. Read what is wrong with it, and go back if visitors suffer from it |
| "something else deployed too" | Find out who, before you do more |
| "Cloudflare did not say what is live", or none of these | Look in Cloudflare whether the newest production deployment has the commit this run built, the newest on `main` at its start. If not, nothing went live |

Going back takes seconds and needs no build:

1. Take the version from "Live before this run". After several bad runs in a row, take it from the first of them: the later ones name a bad version.
2. Cloudflare dashboard, Workers & Pages, `spacedown`, Deployments. Find that version in the list of production deployments: its name is the first part of the address. Do not go by the place in the list.
3. Open its menu and choose "Rollback to this deployment".
4. Look at `/`, `/support/`, `/privacy/` and `/read/`.

**Then take the bad change out of `main` first, before any other merge:** every deploy builds the newest `main`, so the next merge in `site/` or `web/` puts the bad version live again.

Cloudflare keeps the last 100 deployments, and a preview cannot be a target. A browser that has `/read/` offline gets the older version at its next visit with internet.

## What to know before a change

- The addresses are held by links in the app, the App Store listing and other sites. `test/build-test.js` lists them and fails when one is missing. `/support/` is the support address and `/privacy/` the privacy address of the App Store listing.
- `/read/` is built from [`web/`](../web/README.md). Change it there. The build adds only its share picture, which needs the full address of the site.
- The pages have no script, no inline style and load nothing from another host. The policy in `build.js` enforces it, and `/read/` has its own.
- Write a mail address with `mail()`: Cloudflare turns a bare one into a script, and the policy blocks it.
- The mail field at the end of the home page posts to our mail list, which knows this site by its host name. Keep the names of its fields.
- The pages describe the version people can download, and a merge puts new words live. So merge them after the release, not before.
- `site.css` is the sheet of all websites of our small Mac apps, taken over on 2026-12-30. Some rules in it draw pictures of the other apps.
