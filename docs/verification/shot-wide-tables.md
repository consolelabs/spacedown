# Proof of Done, shot-wide-tables

`spacedown --shot` prints a warning for each wide table. It compared a table with the text column, so it also named a wide table that takes the whole window and fits there. Now it names a table only when something has to scroll sideways: the table itself, the box around it, or the page. The words of the warning stay as they are.

The check in `integrations/safari/quick-look/test-reading.js` takes a picture of a page with three tables: one that is wider than the text and fits the window, one of thirteen columns, and a small one. Only the second may be named. It skips where no Chromium-family browser is installed.

## Green run

```
Command: node integrations/safari/quick-look/test-reading.js
Exit: 0
Output:
  ok: --shot: no warning for a wide table that fits the window, one for the table that scrolls
reading: PASS
Verdict: PASS
```

A check in the frozen `tests/smoke.sh` asks for a warning about a table that now fits at 1300 points. #120 gives that check a narrow window. With #120 merged into this branch:

```
Command: bash scripts/check.sh
Exit: 0
Output: smoke: all 198 passed; check: 0 failed
Verdict: PASS
```

## Negative control

```
Command: node integrations/safari/quick-look/test-reading.js
Exit: 0 (green before the mutation)
Mutation: the measure in bin/spacedown goes back to the old one, the table against its container
Exit: 1 (under the mutation)
Output:
  FAIL: --shot: no warning for a wide table that fits the window, one for the table that scrolls
WARN wide table #1: 1234 px wide in a 900 px container (scrolls sideways at 1300px)
WARN wide table #2: 1943 px wide in a 900 px container (scrolls sideways at 1300px)
reading: 1 FAILED
Restore: the new measure is put back
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

## Reproduce

```
node integrations/safari/quick-look/test-reading.js
bash tests/smoke.sh
```
