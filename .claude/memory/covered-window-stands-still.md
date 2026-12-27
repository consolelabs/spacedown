---
name: covered-window-stands-still
description: A browser test that leaves a tab open covers the next window; macOS calls that page hidden and Chrome holds its timers back for seconds
metadata:
  type: project
---

On macOS a window that lies fully under another one is "hidden" for Chrome, also in a headless browser. Its timers come 1 to 10 seconds late and its clicks can take 5 seconds.

**Why:** a test of the extension lost a press twice in about seven full runs. The test before it had opened a link in a new tab and left it open, so the next window stood under that one. Pressing 669 times in a clean loop showed nothing.

**How to apply:** close every tab a test opens, also those the page opened. When a browser test fails now and then, print `document.visibilityState` and the time of each step first. In code of ours, never let a page wait for a timer alone: go on when `document.hidden` is true, and count a failed picture as an answer.
