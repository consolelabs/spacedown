# Proof of Done, the scripts of Repokit as short files

`repokit sync --thin` 0.20.0 replaced eleven scripts and hooks with short files that start this exact version of Repokit. `.repokit/run` finds the program, or downloads it and compares its checksum.

## Green run

```
Command: bash scripts/check.sh --static, started by the push hook
Exit: 0
Output:
owners: 53 paths, all have a row
secret-scan: 641 tracked files, no secret found
check-no-private-data: PASS (638 tracked files, 0 leaks)
pr-shape: 0 failed
tests: 8 parts, 0 failed
check: all clear
Verdict: PASS
```

The commit before and this commit gave the same exit codes in two fresh clones:

| Case | Before | After |
|---|---|---|
| Agent guard, a push to `main` | 2 | 2 |
| Agent guard, a commit on `main` | 2 | 2 |
| Agent guard, `git status` | 0 | 0 |
| Owners table | 0 | 0 |
| Secret scan | 0 | 0 |
| Private data | 0 | 0 |
| Commit hook on `main` | 1 | 1 |

`repokit check` says level M2, as before. `actionlint` exits 0.

## Negative control

Broke, one at a time: the row of `release-card.yml` taken out of `docs/team/OWNERS.md`, a made-up GitHub token added to a file, and a machine with no Repokit and no network.

```
Command: bash scripts/check-owners.sh
Exit: 1
Command: bash scripts/secret-scan.sh
Exit: 1
Command: bash scripts/agent-guard.sh, no Repokit and no network
Exit: 2
Output:
repokit: no engine: 0.20.0 is not on this machine, and no copy with the right checksum could be downloaded.
repokit: stopped: nothing was checked. Fix: go online and run .repokit/run --or-stop version
Verdict: RED, as expected
```

## On GitHub

The pull request that adds this section is the first one that the short files judge. Its title was wrong on purpose at first: the check `pr-checks` went red. With a right title it went green.
