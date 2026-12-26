# The harness comes from Repokit, and our own pull requests are checked on our own Mac

The checks of a pull request waited 5 to 40 minutes for a hosted Mac. Now a maintainer runs `scripts/mac-check.sh <number>`: a throwaway macOS machine gets the clean head, runs `scripts/check.sh` and the app build with its size budget, and the result lands on that exact head as the status `mac-check`. `CI summary` asks for it. Forks, `main` and manual runs keep the hosted Macs. The rules, guards and PR checks come from Repokit (profile `public-app`) where it has them; the old scripts for the same thing are gone.

## Repokit, before and after

| | Before | After |
|---|---|---|
| `repokit check --profile public-app` | M0, 18 of 35 | M2, 31 of 33 and 2 waived (DSN-01, DSN-02) |

33 and not 35: `affected_only` and `logic_target` are off in `kit.toml`, each with its reason.

## Green run

Three runs on the pull request of this change, each started by one command. The machine is a macOS 27.2.1 guest with Xcode 27.2 and 8 processors. "Time" is from the start of the command to its end, the start of the machine (16 s) included.

| Head | What it is | Status posted on that head | Time |
|---|---|---|---|
| `866de6a` | the change | `mac-check`: success, then `CI summary`: pass | 125 s |
| `06e2a52` | the same, with 90 KB of growth in `boxdraw.js` on purpose | `mac-check`: failure, `CI summary` stays red | 126 s |
| `5ae3934` | the first try: a newer `shellcheck` than the one of `pr-checks` found fault with files of Repokit | `mac-check`: failure | 126 s |

Before, a pull request waited 5 to 40 minutes for the hosted Macs, while the checks took 3, 2 and 9 minutes.

```
Command: bash scripts/mac-check.sh 128      (head 866de6a)
Exit: 0
Output:
tests: 8 parts, 0 failed
tests: 25 parts, 0 failed
check: all clear
ok    app (61s) size-budget: ok
tests: 1 parts, 0 failed
scripts/check.sh exit 0, app build and size exit 0
posted success "mac-check" on 866de6a90b80 (84.6s)
Verdict: PASS
```

The verdict of the hosted Linux job on the same head, after the status was there:

```
Command: bash scripts/ci-summary.sh      (job "CI summary")
Exit: 0
Output:
changes=success actionlint=success test=skipped build=skipped code=true own_pr=true
CI summary: pass ('mac-check' is green on 866de6a90b808853926f8a2dce476e3c8249c5a2, posted by tieubao)
Verdict: PASS
```

The head that was broken on purpose. Too much growth stopped 1.3.0 only at the release; now it stops the pull request:

```
Command: bash scripts/mac-check.sh 128      (head 06e2a52)
Exit: 1
Output:
FAIL  app (51s)
size-budget: app 3206186 bytes (budget 3128000)
size-budget: FAIL app is 78186 bytes over budget; largest files:
size-budget: FAIL dmg is 3959 bytes over budget
scripts/check.sh exit 0, app build and size exit 1
command exited 1 on 06e2a52ded00 (85.7s): posted failure "mac-check"
Verdict: RED, as expected
```

In that run the API of GitHub still named the old head some seconds after the push. The status was right all the same, because `repokit pr run-check` posts on the commit it checked out. `mac-check.sh` now waits until Git and the API name the same head. A run that is interrupted deletes its machine and posts nothing.

The release command on a clean `main`, with the real notary key and the real tap, and no change anywhere. 1.3.0 was out already, so for the first half `gh release view` was made to answer "no release":

```
Command: bash scripts/release-all.sh --dry-run
Exit: 0
Output:
== main, clean and green
== sign, notarize, GitHub release v1.3.0
dry run: v1.3.0, sign: <identity>, notary: --key (credentials accepted), repo: consolelabs/spacedown
dry run: stopping before the build; nothing signed, notarized or published
== Homebrew cask
dry run: stopping here; nothing signed, notarized, published or pushed
Verdict: PASS
```

## What was red on a clean Mac, and why

| Check | Cause | Cure |
|---|---|---|
| `test-agent-guard.sh`, 2 checks | with `IFS=/`, bash 3.2 joins the slice `"${out[@]:0:n}"` into one word, so `new-dir/../<frozen file>` was not seen as frozen | `unset` of the last part in `repo-guard.sh` |
| `reading-tab-test.sh`, 3 widths | the sample table was 791 wide and the room is 790.3. The same with the iA Writer fonts installed, so not a font of the machine | one letter less in the table, in 1.3.0: 782, all 54 checks green |
| `--shot --offline`, the online half | Helium on a Mac where it never ran holds the picture back: the local server gets no request, and no screenshot is written. A server with threads changes nothing. The same page without a picture works, and so does Chrome | the check machine has a pinned Chrome for Testing (`scripts/ci-tools.sh --all`) |

Found on the way: `test-changes.js`, `test-opening.js`, `test-outline.js` and `test-reading.js` ran only with `check.sh --quick`, so never in CI. They are in the full run now, and `scripts/test-check.sh` fails for a test file that no list names.

## Hosted Mac jobs, started by hand on this branch

The first run (51909534788) found a fault that would have made `main` red: the size budget went red on the hosted Mac, because its Xcode makes the same app 3,219,475 bytes, where the Xcode of the release makes 3,117,568. The hosted job builds only now. It also found two tests that lean on the Mac they run on: `test-repo-guard.sh` needed `main` as the default branch name of Git, and a newer `shellcheck` from Homebrew found fault with a file of Repokit. The test names its branch now, and the hosted job installs the pinned tools of `scripts/ci-tools.sh`. The other 31 parts and the Intel job were green.

## Negative control

The guard, with the old slice back, under bash 3.2:

```
Command: /bin/bash scripts/test-repo-guard.sh
Exit: 1
Output:
failures: 2
Verdict: RED, as expected
```

`CI summary` that lets a missing status pass:

```
Command: bash scripts/test-ci-summary.sh | grep -v ^PASS; exit ${PIPESTATUS[0]}
Exit: 1
Output:
FAIL  own pull request, no status: expected fail, got pass: changes=success actionlint=success test=skipped build=skipped code=true own_pr=true
CI summary: pass (no status)
FAIL  own pull request, green under another name: expected fail, got pass: changes=success actionlint=success test=skipped build=skipped code=true own_pr=true
CI summary: pass (no status)
FAIL  own pull request, hosted jobs green do not replace the status: expected fail, got pass: changes=success actionlint=success test=success build=success code=true own_pr=true
CI summary: pass (no status)
failures: 3
Verdict: RED, as expected
```

`mac-check.sh` that does not look for the last line of the guest:

```
Command: bash scripts/test-mac-check.sh | grep '^FAIL\|^failures'; exit ${PIPESTATUS[0]}
Exit: 1
Output:
FAIL  red checks post red: exit 0 (want 1), posted success (want failure) 
FAIL  smoke:cli
FAIL  CI summary ran again after red
FAIL  a guest that stops without its last line is red: exit 0 (want 1), posted success (want failure) 
FAIL  a guest that names another commit is red: exit 0 (want 1), posted success (want failure) 
failures: 4
Verdict: RED, as expected
```

After the review, four more breaks, each red: the guest ignores a red app build; the release command does not compare with `origin/main`; it asks for `CI summary` alone, so a documentation commit whose tests never ran would do; the docs filter without `--no-renames`, so code moved into `docs/` counts as documentation.

```
Command: bash scripts/test-ci-summary.sh      (without --no-renames)
Exit: 1
Output:
FAIL  filter, code moved into docs/: want code=true hosted_mac=true, got code=false hosted_mac=false
failures: 1
Verdict: RED, as expected
```

Each was made by `scripts/negative-control.sh`: green, broken, red, restored, green.

## A pull request from a fork, read through

No fork pull request was opened for this. `actionlint` is clean, and each case of the verdict is in `scripts/test-ci-summary.sh`.

| Step | Fork | Why |
|---|---|---|
| `Changed paths` | `hosted_mac=code` | `head.repo.full_name` is the fork, so `OWN_PR` is false. A deleted fork gives an empty name: not ours either |
| `test`, `build`, `intel` | run on hosted Macs | `hosted_mac == 'true'` |
| `CI summary` | needs `test` and `build` to be `success`; a skipped one is a fail | `OWN_PR` is false |
| `scripts/mac-check.sh <n>` | stops with exit 2 before a machine starts | `isCrossRepository` |
| A status `mac-check` by the fork | cannot be posted, and would not count | its token only reads; the script does not look at statuses for a fork |
| `pr-checks` | runs the scripts of `main`; the fork is read as data | `pull_request_target`, no secret, read-only token |

## Not proven

- `pr-checks` on GitHub: GitHub reads a `pull_request_target` workflow from `main`, so it runs for the first pull request after this one. Its scripts ran here as part of `scripts/check.sh`.
- `scripts/release-all.sh` without `--dry-run`: tested with stand-ins only, no release was made.

## Reproduce

```bash
bash scripts/check.sh
bash scripts/tests.sh --app
bash scripts/mac-check.sh --dry-run <number>
```
