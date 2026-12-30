---
name: count-work-not-clock
description: A speed test that reads the clock goes red (or hides a fault) when other programs come and go; count processor time with work() or timesPlain() of time-core.js, and prove it under bursts of load.
metadata:
  type: project
---

A limit such as "under 10 times ordinary text" was measured with the clock, the text between two runs of ordinary text. On a hosted Mac a pause fell into one of the three and the test said 23.7 for a text that takes 5 to 6. With programs that come and go beside it, the clock said 0.4 to 21; a low number hides a real fault.

**Why:** a steady load slows both sides and cancels out, so a test under steady load looks fine. Uneven load does not cancel out. Processor time only counts what the test itself did.

**How to apply:** in node use `work()` of `integrations/safari/quick-look/time-core.js` in place of `Date.now()`; for the engine of the preview use `timesPlain()`. Test a time limit with bursts (many busy processes for half a second, then none), not with a steady load. The count of instructions would be better still, but a virtual machine does not have it, and hosted Macs are virtual machines.
