# Contract for the Reading settings

One contract change, so that the features of the Reading settings never touch a frozen file. It adds seven settings keys, four empty plug-ins (`outline.js`, `changes.js`, `reading.js`, `opening.js`), a place above the title, facts from the host, a wished window height, a memory per document and a notification after each preview. A reader sees no difference.

## Green run

The core of `main` and of this branch side by side, on the nine Markdown fixtures, `scripts/showcase.md`, `README.md` and `docs/contract-r1.md`, once with the seven keys on and once with all seven off. Compared: `body`, `css`, `chrome`, `attrs`; also `top`, `height` and `memory` are empty.

```
Command: node base.js (loads load-core.js of both trees, compares the strings)
Exit: 0
Output: 12 documents, 24 comparisons, 0 differ; core errors: 0
Verdict: PASS
```

The whole page of the preview, built by the Swift provider of `main` and of this branch (both compiled with `swiftc`, same resources folder), ten documents, seven keys on and off, pictures included.

```
Command: diff -rq pages-main pages-branch
Exit: 0
Output: preview pages identical (20 files)
Verdict: PASS
```

The page of the `spacedown` command, ten documents, with and without `--no-standalone`: the same bytes outside `<script>`. Inside, the four new files and the facts are added.

```
Command: node integrations/safari/quick-look/test-contract.js
Exit: 0
Output: contract: PASS
Verdict: PASS

Command: node integrations/safari/quick-look/test-render.js
Exit: 0
Output: ql-render: PASS
Verdict: PASS

Command: node integrations/safari/quick-look/test-reading-off.js
Exit: 0
Output: reading-off: PASS
Verdict: PASS

Command: bash integrations/safari/quick-look/test-host.sh
Exit: 0
Output:   ok: a renamed document keeps its memory
  ok: previews at the same time do not lose each other's memory
  ok: 500 documents are kept, the ones opened last
  ok: over 24 MB in one document: the states name the pictures that are left out
  ok: the core never gets the path
  ok: no memory returned: nothing is written
  ok: a broken memory is a first open
  ok: markChanges off: the memory is deleted
  ok: two previews at once do not mix their documents
  host: PASS (31 checks)
Verdict: PASS

Command: NO_INSTALL=1 bash integrations/build-safari.sh
Exit: 0
Output: .../Build/Products/Release/Spacedown.app
Verdict: PASS

Command: bash scripts/check.sh
Exit: 0
Output: smoke: all 194 passed ... check: 0 failed
Verdict: PASS
```

A trial with a rough version of the later features (a line on top, one element per line of code, a box around each table, a label around each picture) ran against the smoke suite, to find frozen tests that would stop them. It found one thing: the RSVP reading mode began with the line on top. The reading modes now skip `.sd-aside`, and the same trial passes that section.

## Negative control

```
Command: node integrations/safari/quick-look/test-reading-off.js
Exit: 0 (green before the mutation)
Mutation: in mdToHtml, always put ids on the headings: html = headings(runTransforms(...)).html
Exit: 1 (under the mutation)
Output: FAIL: showcase.md: a heading has an id
  reading-off: 11 FAILED
Restore: git checkout HEAD -- integrations/safari/quick-look/Resources/ql-render.js
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

## Reproduce

Run the commands above from the repo root. For the comparison with `main`, unpack `git archive origin/main` beside this tree and compare `SD.render(source, settings)` of both `load-core.js`.

## Still to be seen in a live panel

Nothing was installed for this proof. In a macOS virtual machine: a preview looks as before; an app that listens for `<App Group id>.previewDrawn` hears it once per preview from a signed build; the folder `document-memory` appears in the caches of the extension once a plug-in returns a memory; the state `denied` for a picture outside the home folder, which the App Sandbox decides.
