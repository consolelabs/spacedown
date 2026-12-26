# Proof of Done, reading-app

The two parts of the app come together: the group "Space bar" on General, which says who opens your documents, and the tab "Reading" with its seven rows and a sample page. Their own proofs are [space-bar-status.md](space-bar-status.md) and [reading-tab.md](reading-tab.md). This file is about what showed when the tab met the real reading page of its own pull request.

| Point | Before | Now |
|---|---|---|
| "Wide tables use the whole window" | the table of the sample fitted the text column, so the row changed nothing | the table needs more than the text column and fits the window, in each of the five themes |
| The lower edge of the sample | the heading "Olmeda" was cut in half | the next heading starts below the edge, also with single rows off |
| Settings on a small screen | up to 712 points high, no scroll: "Restore defaults" could lie below the edge | never taller than the visible screen, and it scrolls |
| Quit during a check | the sample file stayed in the temporary folder | the next check takes away samples older than a minute |
| Clock set back during a check | the check waited until the next start | it ends at once with "Cannot tell yet" |
| Window back from the Dock | no new check when the app was in front already | a check runs |
| VoiceOver on a row of Reading | the small line was the next item | it is the hint of the switch |

`tests/reading-tab-test.sh` measures the first two in a web view that is never on the screen, with the page style and the fonts the build adds. It also puts the real Settings window, never shown, on a screen of 500 and of 2000 points. `tests/space-bar-test.sh` now drives the real model with its hidden sample too: windows that say they are visible, and the notification of the extension posted by the test. The name of a sample starts with `spacedown-check-`, kept in `SpaceBarCheck.samplePrefix`, so that the extension can know it.

## Green run

```
Command: bash scripts/check.sh
Exit: 0
Output: smoke: all 194 passed; space-bar-test: all 62 passed; reading-tab-test: all 54 passed; check: 0 failed
Verdict: PASS
```

```
Command: for t in integrations/safari/quick-look/test-*.js; do node $t; done
Exit: 0 for each of the six
Verdict: PASS
```

```
Command: NO_INSTALL=1 bash integrations/build-safari.sh
Exit: 0
Verdict: PASS (built and signed ad hoc, nothing installed)
```

Before the points from the review were added, the same three commands on a trial merge with the contract corrections (#120) and the reading page (#121):

```
Command: bash scripts/check.sh; NO_INSTALL=1 bash integrations/build-safari.sh; each test-*.js
Exit: 0 for each
Output: smoke: all 198 passed; space-bar-test: all 45 passed; reading-tab-test: all 40 passed; check: 0 failed; ten test files, each exit 0
Verdict: PASS
```

## Negative control

```
Command: bash tests/reading-tab-test.sh
Exit: 0 (green before the mutation)
Mutation: the sample gets its old text back: the last cell without " in the harbor", no empty paragraphs before "Olmeda"
Exit: 1 (under the mutation)
Output:
FAIL: iA: the table needs more than the text column and fits the window (628, text 684)
FAIL: iA: no heading is cut at the lower edge ([410, 410, 410], edge 448)
(the same two for the other four themes)
reading-tab-test: 30 passed, 10 FAILED
Restore: git checkout HEAD -- integrations/safari/SpacedownDrop/SpacedownDrop/SettingsWindow.swift
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

Six more breaks, each in its own copy of the branch, each command exit 1:

| Break | Command | Red |
|---|---|---|
| a closing window does not end the check | `bash tests/space-bar-test.sh` | 4 |
| coming to the front never asks again | the same | 7 |
| the sample file is not deleted | the same | 3 |
| old samples stay | the same | 1 |
| scripts may run in the sample page | `bash tests/reading-tab-test.sh` | 1 |
| no height cap for Settings | the same | 2 |

## Pictures

Drawn off screen by `docs/verification/reading-tab/shots.sh` on the trial merge, with the resources of its built extension. The pictures in `reading-tab/` show the tab before the reading page was there.

| | Light | Dark |
|---|---|---|
| All seven on | ![](reading-app/reading-on-light.png) | ![](reading-app/reading-on-dark.png) |
| All seven off | ![](reading-app/reading-off-light.png) | ![](reading-app/reading-off-dark.png) |

The sample in the five themes, left with all on, right with "Wide tables" off:

![Five themes](reading-app/themes.png)

Settings on a screen of 500 points, drawn from the real window (the web page is left out of such a drawing):

![General and Reading, small screen](reading-app/small-screen.png)

"Fit the window to the document" and "Continue where you stopped" act when a document opens, so the sample does not change with them.

## Still to be seen live, in a virtual machine

- The lists in the two proofs above: the signed app hears its own extension, the sample draws in the sandbox.
- Settings on a small screen: it scrolls, and a change of tab keeps the window on the screen.
- VoiceOver reads the small line of a Reading row as the hint of its switch. No test covers this.
- A row switched in Settings shows on the next press of the space bar.

## Reproduce

```
bash tests/space-bar-test.sh
bash tests/reading-tab-test.sh
NO_INSTALL=1 bash integrations/build-safari.sh
bash docs/verification/reading-tab/shots.sh /tmp/reading-shots integrations/safari/SpacedownDrop/build/Build/Products/Release/Spacedown.app/Contents/PlugIns/SpacedownQL.appex/Contents/Resources
```
