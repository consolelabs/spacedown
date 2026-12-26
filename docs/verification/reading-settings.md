# Proof of Done, reading-settings

Settings has a new tab "Reading" between General and X-ray: a small sample page on top, seven rows in three groups (Page, Tables and code, Opening), all on at first, and Restore defaults, which removes these seven stored values and nothing else.

The sample is a real page. The app loads the render core and the styles from the Quick Look extension it carries, draws a short invented trip with the settings of the seven rows and the person's theme, and shows it in a web view with JavaScript off, no address allowed by its content policy, and no click, focus or scroll. The core gets the facts of a document that was opened yesterday without one passage and changed ten minutes ago, so the line on top and the mark have something to say. No part of the page is drawn a second time in Swift: a feature shows in the sample as soon as its plug-in is in the core.

## Not in a release yet

On this branch the plug-ins of the seven rows are still empty, so the rows are stored but the sample does not change. The pull request stays a draft until the features are merged. `tests/reading-tab-test.sh` shows with a small probe plug-in that each row reaches the sample.

Two rows will not change the sample later either: "Fit the window to the document" and "Continue where you stopped" act when a document opens, and one still page has nothing to show for them.

## Green run

```
Command: bash tests/reading-tab-test.sh
Exit: 0
Output: reading-tab-test: all 30 passed
Verdict: PASS
```

```
Command: NO_INSTALL=1 bash integrations/build-safari.sh
Exit: 0
Verdict: PASS (the app and the extension build and sign; nothing was installed)
```

```
Command: bash scripts/check.sh
Exit: 0
Output: smoke: all 192 passed; space-bar-test: all 45 passed; reading-tab-test: all 30 passed; check: 0 failed
Verdict: PASS
```

## Negative control

```
Command: bash tests/reading-tab-test.sh
Exit: 0 (green before the mutation)
Mutation: SettingsModel.restoreDefaults ignores its argument and removes the General and Reading values
Exit: 1 (under the mutation)
Output:
FAIL: Restore defaults removes the seven keys and nothing else
FAIL: Restore defaults on the other tabs leaves Reading alone
reading-tab-test: 28 passed, 2 FAILED
Restore: git checkout HEAD -- integrations/safari/SpacedownDrop/SpacedownDrop/SettingsWindow.swift
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

## Pictures

Drawn off screen by `docs/verification/reading-settings/shots.sh` with the resources of the built extension; no window was opened. There is no picture from before, the tab is new.

| | Light | Dark |
|---|---|---|
| All seven on | ![](reading-settings/reading-on-light.png) | ![](reading-settings/reading-on-dark.png) |
| All seven off | ![](reading-settings/reading-off-light.png) | ![](reading-settings/reading-off-dark.png) |

## Still to be seen live, in a virtual machine

- The sample draws in the sandboxed, signed app, and does not flash when a row is switched.
- After the features are merged: the pictures again, and each of the first five rows changes the sample.
- A row switched in Settings shows on the next press of the space bar.

## Reproduce

```
bash tests/reading-tab-test.sh
NO_INSTALL=1 bash integrations/build-safari.sh
bash docs/verification/reading-settings/shots.sh /tmp/reading-shots integrations/safari/SpacedownDrop/build/Build/Products/Release/Spacedown.app/Contents/PlugIns/SpacedownQL.appex/Contents/Resources
```
