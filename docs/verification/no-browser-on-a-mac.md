# No test opens a browser on a real Mac

The headless checks started Helium on the Mac a person works on, and its hidden windows and pictures showed there. Every test that opens a browser now asks `tests/browser-ok.sh` first. On a real Mac the answer is no and the test prints a skip line that names `scripts/mac-check.sh`. In a macOS guest, in CI and with `SPACEDOWN_TEST_BROWSER` set nothing changes, and `TEST_NO_SKIP=1` there still fails a skipped check.

## Green run

On a Mac in daily use (macOS 27.3), Helium installed and open:

```
Command: bash scripts/tests.sh
Exit: 0
Output: note  smoke:shot:   skip: a test opens no browser on a real Mac; scripts/mac-check.sh runs this part in a test machine
        (the same note for smoke:reading, smoke:mcp, smoke:katex, smoke:quicklook, katex and render-core)
        tests: 27 parts, 0 failed
Verdict: PASS
```

Starts of Helium in the system log, counted before and during that run:

```
Command: log show --start <start> --end <end> --info --predicate 'process == "launchservicesd" AND eventMessage CONTAINS "CHECKIN" AND eventMessage CONTAINS "net.imput.helium"' | grep -c CHECKIN
Output: 189 from 18:00 to 21:40 on the evening before the change (all starts on that Mac)
        0 from 21:47:05 to 21:47:35, the whole run above
Verdict: PASS
```

The browser checks in a test machine: `bash scripts/mac-check.sh <number>` runs the full suite there with `TEST_NO_SKIP=1`, so one skipped check makes it red. Its result is the `mac-check` status of the pull request.

## Negative control

```
Command: bash scripts/test-check.sh
Exit: 0 (green before the mutation)
Mutation: tests/browser-ok.sh ends with exit 0 in place of exit 1, so a real Mac says yes
Exit: 1 (under the mutation)
Output: FAIL  browser-ok.sh lets a test open a browser on a real Mac
        failures: 1
Restore: git checkout HEAD -- tests/browser-ok.sh
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

`test-check.sh` also fails when a test file that can open a browser does not ask `browser-ok.sh`. The control starts no browser: it answers `sysctl` with a stand-in.

## Reproduce

`bash scripts/tests.sh` on a Mac with Helium or Chrome installed, then the `log show` line above for the time of the run.
