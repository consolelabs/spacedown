# Proof of Done, space-bar-status

Settings now says who opens your documents. A group "Space bar" stands on top of General with three states and one button each, and the first step of the welcome window shows the same line. The check runs by itself when one of the two windows opens and when the app comes to the front: it puts a small document into a `QLPreviewView` whose window is never shown and waits for the Darwin notification the extension posts after each drawing (`SpacedownSettings.previewDrawnNotification`, from the contract branch).

| State | When | Button |
|---|---|---|
| Spacedown opens your documents | the extension answered within 3 seconds | Preview a sample |
| Another preview opens them now | 3 seconds without an answer | Open System Settings |
| Cannot tell yet | the check could not run, or the Mac slept in the middle | Preview a sample |

Choices the rules leave open:

- A slow first start of the extension can answer after 3 seconds. The app listens on until 15 seconds, and a late answer changes the second state to the first.
- The last answer stays while a new check runs. Before the first answer the group stays empty for 1 second, then says "Checking who opens your documents".
- A window that closes ends the check and keeps the last answer.
- The welcome window no longer asks "Does it show a rendered page?", because the app now finds out. "Already on? More to try" opens the page with the other steps.
- The type preview on General gives up to 40 points of its height when the Light and Dark choice needs a row.

The decision is a pure type, `SpaceBarCheck`, that gets every event with its time. `tests/space-bar-test.sh` walks through it, and `scripts/check.sh` runs that test.

## Green run

```
Command: bash tests/space-bar-test.sh
Exit: 0
Output: space-bar-test: all 45 passed
Verdict: PASS
```

The real view and the real listener, with `notifyutil` in the place of the extension:

```
Command: bash docs/verification/space-bar-status/run-check.sh
Exit: 0
Output:
signal after 0.5 s
  0.5 s: ours
  end: ours, sample files left: 0, windows on screen: 0
no signal
  3.1 s: another
  end: another, sample files left: 0, windows on screen: 0
signal after 5 s
  3.2 s: another
  5.3 s: ours
  end: ours, sample files left: 0, windows on screen: 0
Verdict: PASS
```

```
Command: NO_INSTALL=1 bash integrations/build-safari.sh
Exit: 0
Output: build-safari: signing (- + runtime + entitlements, Release)...
Verdict: PASS (the app and the extension build and sign; nothing was installed)
```

```
Command: bash scripts/check.sh
Exit: 0
Output: smoke: all 192 passed; space-bar-test: all 45 passed; check: 0 failed
Verdict: PASS
```

## Negative control

```
Command: bash tests/space-bar-test.sh
Exit: 0 (green before the mutation)
Mutation: in SpaceBarCheck.drawn, `if case .late = phase { pass(to: now) }` becomes `if case .late = phase { return }`, so a late answer is dropped
Exit: 1 (under the mutation)
Output:
FAIL: the answer comes late: another becomes ours
FAIL: an answer after 15 s is somebody else's preview
space-bar-test: 43 passed, 2 FAILED
Restore: git checkout HEAD -- integrations/safari/SpacedownDrop/SpacedownDrop/SettingsWindow.swift
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

## Pictures

Drawn off screen by `docs/verification/space-bar-status/shots.sh`, no window was opened. The selected part of a segmented control is grey there and blue in a window.

| | Light | Dark |
|---|---|---|
| Spacedown | ![](space-bar-status/general-ours-light.png) | ![](space-bar-status/general-ours-dark.png) |
| Another preview | ![](space-bar-status/general-another-light.png) | ![](space-bar-status/general-another-dark.png) |
| Cannot tell yet | ![](space-bar-status/general-unknown-light.png) | ![](space-bar-status/general-unknown-dark.png) |
| Tallest case | ![](space-bar-status/general-tallest-light.png) | ![](space-bar-status/general-tallest-dark.png) |
| Welcome, Spacedown | ![](space-bar-status/welcome-ours-light.png) | ![](space-bar-status/welcome-ours-dark.png) |
| Welcome, another preview | ![](space-bar-status/welcome-another-light.png) | ![](space-bar-status/welcome-another-dark.png) |
| Welcome, cannot tell yet | ![](space-bar-status/welcome-unknown-light.png) | ![](space-bar-status/welcome-unknown-dark.png) |

Before: [General](r1-settings/general-light.png), [welcome window](r1-onboarding/start-light.png).

## Still to be seen live, in a virtual machine

- The installed, signed app hears its own extension: the first state within about 0.3 seconds.
- The extension switched off in System Settings gives the second state, the button opens the Quick Look list, and coming back with the switch on gives the first state without a click.
- The very first open after an install: whether macOS has registered the extension before the welcome window asks. If not, the second state shows until the app comes to the front again.
- "Preview a sample" from Settings opens the panel, and the arrow keys and Escape work there.

## Reproduce

```
bash tests/space-bar-test.sh
bash docs/verification/space-bar-status/run-check.sh
bash docs/verification/space-bar-status/shots.sh /tmp/space-bar-shots
NO_INSTALL=1 bash integrations/build-safari.sh
```
