---
name: count-work-not-clock
description: Hosted Macs stand still for up to 17 s; count processor time (time-core.js) and turns of a loop in tests, never the clock, and prove it under bursts of load
metadata:
  type: project
---

A hosted Mac stops for 10 to 17 s and then goes on. A speed test that read the clock said 23.7 for a text that takes 6 times ordinary text. The web page gave up on its engine after 20 s on the clock, and a test about hostile files judged that sentence in place of the document.

**Why:** a steady load slows both sides and cancels out, so a test looks fine under it. A pause hits one side. It can also make a slow text look fast (0.4 instead of 6).

**How to apply:** in node use `work()` of `time-core.js` in place of `Date.now()`; for the engine of the preview `timesPlain()`. Let a wait count its turns: a pause is one turn. Say what stood in the page when a check on it fails. Prove it with bursts of busy processes, and with a browser stopped and started by signals (5 s stopped, 60 ms running). Counting instructions would be better, but virtual machines do not have it, and hosted Macs are virtual machines.
