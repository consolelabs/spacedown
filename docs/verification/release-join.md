# The cleaner and the reading page together

The reading page (line on top, outline, marks, boxes, wide tables, wrapped code) was built on a page that let document HTML through. This change joins it with the cleaner (`SD.sanitize`, [render-sanitize.md](render-sanitize.md)) and closes what the two left open between them.

| What | Before, on the joined page | Now |
|---|---|---|
| Names of our controls | a document could write every id and class of ours | the cleaner drops `sd-*`, the id `TOC` and the classes of KaTeX; three classes the CLI writes itself pass, each on one element |
| Web picture in the preview | its address as small text | the box "This picture is on the web", no picture tag; the text stays as the net under it |
| Spelling of a web address | the core and the provider read `http:` without slashes, backslashes, tabs and spaces differently | one function, as a browser reads it |
| Text that looks like an address (`alt="src="`) | hid the real address from the core | only the real attribute counts |
| Parameters of an address (`&num=10`) | became `#=10` | stay as written |
| Stray quote in the tag of a heading | `SD.headings` lost every heading after it (the cleaner cures it in a page) | reads on, as a browser does |
| Number entities in the address of a picture | cured by the cleaner | has a test |
| Link that looks like a footnote | its words were left out of the marks | only a number is left out |
| Heading "Marked" | stopped every script of the browser page | does nothing |
| Heading "sd-src" | the Copy source button took its words | the button reads the script of the page |
| Tag left open in a heading | took in the page behind the outline | the outline shows the plain words |

![A picture on the web and a picture that is missing, each with its box](release-join/web-picture-box.png)

## Green run

Where: "node" is a Mac without a browser started; "VM" is a macOS 27.2.1 virtual machine with a hidden Chromium browser.

```
Command: node integrations/safari/quick-look/test-<render|contract|sanitize|boxdraw|xray|present|changes|outline|opening|reading|reading-off>.js (node)
Exit: 0 for each of the eleven
Verdict: PASS

Command: bash integrations/safari/quick-look/test-host.sh (node)
Exit: 0
Output: ok: an address on the web as a browser reads it: web
  ok: the same with number entities
  host: PASS
  page host: PASS
Verdict: PASS

Command: node integrations/safari/quick-look/test-panel-network.js (VM, in the smoke suite)
Exit: 0
Output: ok: panel network suite passes
Verdict: PASS

Command: NO_INSTALL=1 integrations/build-safari.sh (node)
Exit: 0
Verdict: PASS
```

## The full suite

```
Command: bash scripts/check.sh (VM)
Exit: 1
Output: smoke: 200 passed, 1 FAILED
  FAIL: --shot --offline: online rc=4 red=unreadable, offline rc=0 red=0
  reading-tab-test: 51 passed, 3 FAILED (a table is 791 wide and fits in three themes, where the test expects it not to)
  agent guard test: 2 FAILED (a new frozen file under a missing directory)
  check: 3 failed
Verdict: the same three are red in this VM on public main without this change, with the same numbers (each run alone there). The cause in the VM is not known.

Command: bash scripts/test-agent-guard.sh (node)
Exit: 0
Output: failures: 0
Verdict: PASS
```

The `--shot` line with a picture from a local server and the three widths of the settings sample still need a green run on a machine where public main is green.

## Hostile and random documents through both pages

The real page of the CLI (its renderer in node, with a stand-in for the macOS bridge) and the real page of the preview (the Swift provider, compiled, its policy line taken out because the panel does not hold to it), opened in a hidden browser in the VM. Each document follows a text the page already knows, so the marks for new passages are on.

| Run | Pages | Scripts that ran |
|---|---|---|
| 117 cases, all seven settings on and all off | 702, all finished | 0 |
| the same on the reading page without the cleaner (control) | 702, 692 finished | 229 |

4,800 random documents, each with a random choice of the seven settings and X-ray, gave 9,600 pages. A parser in the browser looked for scripts, handlers, script addresses, addresses that leave the preview, and any control, box, mark or line that is not ours. It found none of these. It flagged 24 previews for one harmless shape: with no known place of the document, which the panel never has, the address of a web picture stands as text inside the label of the picture. The control, 300 documents without the cleaner, was flagged 188 times in 600 pages.

The outline of the browser page is the same to the byte for all 138 documents of this repository, before and after.

## Size

```
Command: scripts/size-budget on the notarized release app, old budget
Exit: 1
Output: size-budget: app 3187797 bytes (budget 2800000)
  size-budget: FAIL app is 387797 bytes over budget
Verdict: over; the maintainer raised the budget to 3.2 MB for the app and 1.7 MB for the dmg (a trial dmg had 1,623,367 bytes)
```

## Negative controls

```
Command: node integrations/safari/quick-look/test-sanitize.js, with the line that drops our ids taken out
Exit: 1
Output: FAIL: <p> takes none of our 237 names as id or class
Verdict: RED as expected, restored

Command: node integrations/safari/quick-look/test-panel-network.js, with a web picture called "ok" and withoutWebPictures taken out (VM)
Exit: 1
Output: FAIL: the browser asks nobody for any of the 57 rows
  FAIL: a web picture leaves the box of a picture that cannot be shown, its address escaped
Verdict: RED as expected, restored
```

## Not shown here

- The live Quick Look panel: the box of a web picture with a listener on another machine, and the reading page after the cleaner.
- A document with a stray end tag of a section can put passages of the browser page outside the part that is marked. They show, without a bar. The preview marks them.
- A named entity the cleaner does not know (`&eacute;`) in the address of a picture is read as written, so the picture is reported as missing.
