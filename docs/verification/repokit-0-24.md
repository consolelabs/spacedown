# Proof of Done, Repokit 0.24.0 with short CI files

`.repokit/run` starts Repokit 0.24.0, and `repokit.yml` and `release-card.yml` call the shared actions in [consolelabs/releases](https://github.com/consolelabs/releases/tree/main/repokit), pinned to one commit. `version = "trial"` in `kit.toml`: this repo tries a new Repokit for a day before all others get it.

## Green run

```
Command: actionlint .github/workflows/*.yml
Exit: 0
Command: .repokit/run --or-stop version, a machine with an empty cache
Exit: 0
Output:
repokit v0.24.0
Verdict: PASS
```

The commit before and this one gave the same exit codes in two fresh clones. Each command ran on `main` and on a branch:

| Case | On `main`, before and after | On a branch, before and after |
|---|---|---|
| Guard: push to `main` | 2, 2 | 2, 2 |
| Guard: force push to `main` | 2, 2 | 2, 2 |
| Guard: force push of the own branch | 2, 2 | 0, 0 |
| Guard: push of the own branch | 2, 2 | 0, 0 |
| Guard: commit | 2, 2 | 0, 0 |
| Guard: commit with `--no-verify` | 2, 2 | 0, 0 |
| Guard: merge with the GitHub command | 2, 2 | 2, 2 |
| Guard: `git status` | 0, 0 | 0, 0 |

The owners table, the secret scan, the private data scan and `repokit check` ended with 0 before and after. A wrong title ended with 2 before and after.

The new `pr-checks` also reads the links of the documents, which the old one left out here. Two links on `main` were dead, `release.md` in `docs/dev/development.md` and `docs/dev/testing.md`. Both now point to `docs/team/release.md`:

```
Command: repokit doc-check
Exit: 0, and 1 before the repair
Output:
doc-check: 0 blocking, 0 warnings (301 refs, 15 anchors, 0 targets)
```

## Negative control

Broke, one at a time: the row of `release-card.yml` taken out of `docs/team/OWNERS.md`, and a machine with no Repokit and no network.

```
Command: bash scripts/check-owners.sh
Exit: 1
Output:
  no owner row: .github/workflows/release-card.yml
Command: .repokit/run --or-stop version, no Repokit and no network
Exit: 2
Output:
repokit: no engine: 0.24.0 is not on this machine, and no copy with the right checksum could be downloaded.
repokit: stopped: nothing was checked. Fix: go online and run .repokit/run --or-stop version
Verdict: RED, as expected
```

## On GitHub

The short CI files judge the first pull request after this one, because `pr-checks` always runs the file of `main`.

Tried on GitHub with a wrong title first, then with a right one.
