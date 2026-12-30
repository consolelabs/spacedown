# Release 1.8.0

The version goes to 1.8.0 in every file that carries it, and the notes of the release stand in `CHANGELOG.md`. No code changes: the looks and the web page came with their own pull requests and proof files (`eink-look.md`, `eink-ia-tones.md`, `web-mobile-pwa.md`).

## Green run

```
Command: bash tests/release-notes-test.sh
Exit: 0
Output: ok   CHANGELOG.md has notes for 1.8.0 (project.yml)
        release-notes-test: 7 passed, 0 failed
Verdict: PASS
```

## Negative control

The heading of 1.8.0 taken out of `CHANGELOG.md`, then put back:

```
Command: bash tests/release-notes-test.sh
Exit: 1
Output: FAIL CHANGELOG.md has no notes for 1.8.0
        release-notes-test: 6 passed, 1 failed
Verdict: RED, as expected
```

`bin/spacedown` set back to 1.7.0, then put back:

```
Command: bash scripts/release.sh --dry-run
Exit: 1
Output: release: version 1.8.0 not set in: bin/spacedown (1.7.0)
Verdict: RED, as expected
```

## Not shown

- The full tests, the app build and the size run in the test machine of `scripts/mac-check.sh`, which posts its result on the pull request.
- macOS 13 to 26.
