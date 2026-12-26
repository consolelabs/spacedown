# Proof of Done, the harness of Repokit 0.20.0

`repokit sync` with 0.20.0 brings the scripts and workflows from 0.17.0 to 0.20.0. The branch rule already asked for `pr-checks` before the sync, as the upgrade notes want it. One conflict, in the table of owners: our rows are kept, and the two new workflows have a row.

## Green run

```
Command: bash scripts/check-owners.sh
Exit: 0
Output:
owners: 53 paths, all have a row
Verdict: PASS
```

`actionlint` exits 0. `repokit check --json` says level M2, with the same two rules set aside as before. The agent guard answers a push to `main` with exit 2 and `git status` with exit 0.

## Negative control

Broke: the row of `release-card.yml` taken out of `docs/team/OWNERS.md`. The file was then restored.

```
Command: bash scripts/check-owners.sh
Exit: 1
Output:
owners: FAIL
  no owner row: .github/workflows/release-card.yml
Verdict: RED, as expected
```

## Not proven here

- The new `repokit.yml` judges pull requests only after this one is on `main`, because GitHub reads that file from the base branch.
- `release-card.yml` works at the next release pull request. `package-size.yml` is off until `ci.yml` calls it.
