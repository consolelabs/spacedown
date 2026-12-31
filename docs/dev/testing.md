# Testing

Every test runs from the repo root on macOS. Setup and prerequisites: [CONTRIBUTING.md](../../CONTRIBUTING.md#prerequisites).

## One command

```bash
bash scripts/check.sh            # Repokit's checks (owners, leak scans, PR shape), then every test; exit 0 is the bar
bash scripts/check.sh --static   # the same without the tests: seconds; the pre-push hook runs it
bash scripts/tests.sh --quick    # the tests without the smoke suite, for the inner loop
bash scripts/tests.sh --app      # the app build and its size budget
```

`scripts/tests.sh` is the one list of tests. It runs the parts at the same time (`--list` names them, `--part <name>` runs one with its output, `TEST_JOBS=<n>` sets how many at once), under `/bin/bash`. A new test file needs a line there: `scripts/test-check.sh` fails without it. Run the full `check.sh` before you open a PR.

## Tiers

| Tier | Command | What it covers | In the pull request check |
|---|---|---|---|
| Smoke suite | `bash tests/smoke.sh` | The CLI contract, the reading chrome, themes, fonts, `spacedown docx`, reading modes, the Skim parity check, the app bundle wiring, `--shot`, KaTeX, the plug-ins and the MCP server. It also runs the Quick Look render tests | yes |
| KaTeX | `bash tests/katex-one-test.sh [<built Spacedown.app>]` | One pinned KaTeX for script, stylesheet and fonts; the panel page and the CLI page both typeset the math fixture with every font loaded | yes (without an app) |
| Diagram engine in the app | `bash tests/packed-engine-test.sh [<built Spacedown.app>]` | The CLI in the app unpacks `pele.lzma` and draws the diagrams of the Mermaid fixture | yes |
| Size budget | `bash tests/size-budget-test.sh` | `scripts/size-budget` passes a small app and fails an oversized one. The real app is measured by `scripts/tests.sh --app`, which keeps room for the signature a release adds | yes |
| Release notes | `bash tests/release-notes-test.sh` | `scripts/release-notes.sh` prints one CHANGELOG section and fails on a missing or empty one; the CHANGELOG has notes for the version in `project.yml` | yes |
| Safari LaunchAgent | `bash tests/safari-agent-test.sh` | `build-safari.sh --with-safari` on a temporary HOME with a fake `launchctl`: fresh install, upgrade from the old label, restore on a load failure, a foreign plist and a custom starter left in place (macOS) | yes |
| Space bar status | `bash tests/space-bar-test.sh` | The decision behind "Spacedown opens your documents" in General: every state, every change, the times. Compiles the two window files, opens no window | yes |
| Window of the app | `bash tests/reading-tab-test.sh` | The four tabs, each as high as what stands in it, on a small and a large screen, and the place of the window when the tab changes. The rows of the Reading tab, what they store, Restore defaults, and the sample page on top. Opens no window | yes |
| Service | `bash tests/place-service-test.sh` | "Copy with place" of the app reads real web archives: file, lines, code, a table, plain text only, no folder. Opens no window, leaves the clipboard alone | yes |
| Menu bar | `bash tests/app-menu-test.sh` | Every menu of the app with its order, shortcuts and actions, no title that says SpacedownDrop, nothing left of the windows before 1.7, which tab each start and menu item opens, and no window without Dock icon and menu bar, also when a person opens the app during the Service. Opens no window, leaves the clipboard alone | yes |
| Web page | `node web/test/build-test.js`, `node web/test/browser-test.js` | The built folder of `web/`: policy, addresses, licenses, size and twelve hostile files; then the page itself in a headless Chrome, rule by rule, with the hostile files under every set of walls. The second one needs a browser and skips without | yes |
| Browser extension | `node web/extension/test/build-test.js`, `node web/extension/test/browser-test.js` | The built folder of `web/extension/`: three permissions and no site, the engine as background script, Defuddle with its hash. Then the extension in a headless browser with an empty profile: raw files, articles, saving, paper, going back, lost presses, and hostile files and articles with each wall down. The second one needs a browser and skips without | yes |
| Website | `node site/test/build-test.js` | The built folder of `site/`: every live address is there, every link of the pages, the app and the App Store listing leads somewhere, headers, mail field, share pictures. No browser | yes |
| highlight.js | `node tests/hljs-bundle-test.js` | The custom highlight.js build knows every language the preview promises and stays small | yes |
| Render core | `node integrations/safari/quick-look/test-render.js` (and `test-contract.js`, `test-boxdraw.js`, `test-xray.js`, `test-present.js`, `test-look.js`, `test-reading-off.js`, `test-speed.js`, `test-marks.js`, `test-mdx.js`, `test-diagrams.js`, `test-abbr.js`, `test-bars.js`) | One part of the render core, fast; the smoke suite runs all of them | through smoke |
| Preview host | `bash integrations/safari/quick-look/test-host.sh` | The two hosts of the core without a panel: the Swift side of the preview (facts, picture states, window height, what it remembers) and the facts of the browser page (needs `swiftc`, skips without) | through smoke |
| App build | `bash scripts/tests.sh --app` | The app, both extensions and the render helper compile and sign ad hoc, and the app and its dmg stay under the size budget of a release. The hosted Macs build only: their Xcode makes another size | yes |
| Intel slice | `NO_INSTALL=1 integrations/build-safari.sh --with-safari`, then `bash tests/intel-slice-test.sh <built Spacedown.app>` | Every Mach-O in the app has arm64 and x86_64, and the bundled CLI renders under `arch -x86_64`; CI runs it, with the smoke suite, on a hosted Intel runner (`REQUIRE_INTEL=1` fails on any other host) | yes, the `Intel Mac (x86_64 slice)` job, on forks and on `main`, not required: its build step took 6 to 12 minutes and hung once in four runs, so `CI summary` does not wait for it |
| Panel network | `node integrations/safari/quick-look/test-panel-network.js` | The Quick Look page, its policy taken out, asks a listener for nothing in a headless browser (needs `swiftc` and a Chromium browser, skips without) | through smoke |
| Workflow lint | `actionlint` | `.github/workflows/` | yes |
| Owners | `bash scripts/check-owners.sh` | Every script, git hook and workflow has a row in [team/OWNERS.md](../team/OWNERS.md) | yes, and `pr-checks` |
| PR shape | `PR_TITLE=... PR_BODY=... BASE_SHA=... HEAD_SHA=... bash scripts/pr-shape.sh` (from Repokit) | The PR title, the proof in the PR text or the `no-proof:` line, the issue link, dashes, `shellcheck` on changed scripts, the changelog rule | yes, and `pr-checks` |
| Agent guards and CI scripts | `bash scripts/tests.sh --static` | `repo-guard.sh` and the frozen list, `ci-summary.sh`, `mac-check.sh` and `release-all.sh` with stand-ins, the kit hook, the lesson index | yes |
| Live panel | `integrations/build-safari.sh`, then press space on a `.md` file in Finder | What the real Quick Look panel shows | no: local only, in a macOS VM or a clean macOS user, never on a daily-use Mac |

`bash tests/smoke.sh` ends with `smoke: all N passed` and exit 0. A failure prints `FAIL:` lines, then `smoke: N passed, M FAILED`, and exit 1.

## Running part of the suite

```bash
bash tests/smoke.sh --list            # the section names: cli, chrome, quicklook, render, docx, reading, mcp, ...
bash tests/smoke.sh --only docx,mcp   # just those sections; an unknown name exits 64
spacedown tests/fixture/fixture.md    # a synthetic document that exercises every feature, to look at by eye
```

## What skips, and why

A section skips (with a `skip:` line, not a failure) when its tool is missing:

| Missing | Skipped |
|---|---|
| node | the render core suites, the Skim parity check and the MCP session (but see below) |
| a Chromium-family browser | the headless checks: reading-mode behavior, `--shot`, the KaTeX font load. `SPACEDOWN_TEST_BROWSER=<binary>` picks one |
| a test machine or CI | the same headless checks. On a real Mac no test opens a browser, hidden or not, because it can show on the desktop: `tests/browser-ok.sh` decides. `scripts/mac-check.sh` runs these checks in a test machine; `SPACEDOWN_TEST_BROWSER=<binary>` runs them on your own Mac |
| entr or python3 | the `--watch` check |

Two tools fail instead of skipping. Without pandoc the `docx` section fails, because the iA-look `.docx` needs pandoc. Without node the box-drawing, X-ray and Present plug-in checks fail. Install both.

The hosted Mac jobs and the check machine have all of them and set `TEST_NO_SKIP=1`: there a skipped check is a red one. On your own Mac look for the `note` lines before you call it green. `scripts/ci-tools.sh <dir> --all` puts every tool, pinned, in one folder.

`--shot --offline` can be red with Helium on a Mac where Helium never ran: it holds back the picture of the page and writes no screenshot. Name another browser in `BROWSER` and `SPACEDOWN_TEST_BROWSER`.

## bash 3.2

macOS ships bash 3.2 as `/bin/bash`, and CI runs the suite with it. Write test and build scripts that run under 3.2: no associative arrays, no `mapfile`, no `${var,,}`, and no heredoc inside `$( )` (3.2 misparses it; write the heredoc to a temp file first). `scripts/tests.sh --static` runs `/bin/bash -n` on every script.

## Merge checks

A ruleset on `main` requires a PR, squash merge only, and two checks; it blocks force pushes and deleting the branch:

| Check | Workflow | Runs | Passes when |
|---|---|---|---|
| `pr-checks` | `.github/workflows/repokit.yml` | every PR that is not a draft, again when the title or body is edited | the PR shape is right, every script has an owner, no secret and no private data. It runs the scripts of `main` and reads the PR as data |
| `CI summary` | `.github/workflows/ci.yml` | every PR and every push to `main` | the workflow lint is green, and the Mac checks this change needs are green |

Who runs the Mac checks (`scripts/ci-summary.sh` decides, `scripts/test-ci-summary.sh` tests each case):

```
 documentation only ───────────────► nobody
 a PR from a branch of this repo ──► a maintainer: bash scripts/mac-check.sh <n>
                                     throwaway macOS machine ──► status "mac-check" on the head ──► CI summary
 a PR from a fork ─────────────────► the hosted Mac jobs of GitHub: a fork never runs on a machine of ours
 main after a merge, by hand ──────► the hosted Mac jobs, with the Intel one
```

Documentation here is `docs/`, `AGENTS.md`, `CLAUDE.md`, `CONTRIBUTING.md`, `LICENSE` and the issue and PR templates. `README.md` is not: the MCP test reads it. Neither is `site/`: it has a build and a test.

The status counts only on the exact head of the PR, only from a person who may write to this repo, and only the newest one. A push needs a new run. The head must contain the newest `main`; the script stops otherwise. `CI summary` is red until it is there; `mac-check.sh` starts it again.

### The check machine

`scripts/mac-check.sh` needs `lume`, `gh`, `jq`, `repokit`, and a base machine: a macOS guest with Xcode, reached with an ssh key. Make it once with `bash scripts/mac-check.sh --setup <lume machine that has Xcode>`; the same after a new Xcode or a new pin in `scripts/ci-tools.sh`. Each run clones it, checks the clean head in the clone, and deletes the clone. macOS runs two guests at once: with both places taken the script tries the next Mac in `MAC_CHECK_HOSTS`, then stops and posts nothing. Start it from a checkout of `main` or of your own branch, never from a fork you checked out: the script itself runs on your Mac. `--help` lists the settings.

## Known failures

`tests/known-failures.txt` lists checks that are red on purpose while release work is in flight, one line each with the reason and until when. An empty list means every check on `main` must pass. Adding a line needs a maintainer's yes ([AGENTS.md](../../AGENTS.md)).

## What stays local

These need a GUI session, an installed app, signing identities or a specific browser, so CI does not run them:

| Check | Command | Needs |
|---|---|---|
| The real Quick Look panel | `integrations/build-safari.sh`, then `qlmanage -r; qlmanage -r cache; qlmanage -p <file.md>` | an installed app, a desktop session, in a macOS VM or a clean macOS user: the script installs and registers the app on the account that runs it |
| The Safari drop extension | `integrations/build-safari.sh --with-safari`, then the steps in [build-app.md](build-app.md#the-safari-drop-extension) | Safari, "Allow unsigned extensions" |
| Layout at 390, 768, 1470 and 1728 px: overflow, edges, side gaps; exits 1 when a width scrolls sideways | `scripts/layout-check <file.md>` | Helium (`BROWSER` overrides) |
| README and store screenshots | `scripts/readme-shots.sh`, `scripts/store-shots.sh` | Brave Browser |
| A signed, notarized build | `scripts/release.sh` | maintainer only ([release.md](../team/release.md)) |

A change to what the panel shows is checked live and gets a screenshot in the text of its PR.
