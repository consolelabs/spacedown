# How to write a proof

The proof of a PR that changes behavior stands in the text of the PR, under the one heading `## Proof`. Behavior means any changed file that is not documentation. The squash merge writes the text into the commit, so git keeps it. Add no new proof file to this folder: `pr-checks` warns about each one, because it stays in the repo for good.

The files here are old proofs. They are dated records: do not rewrite them. Tests use some of the scripts in the folders beside them.

## What goes in one

1. `Commit: <sha>` on a line of its own, 7 or more characters: the commit you tested. When code changed after it, `pr-checks` fails and names the files: run the proof again.
2. One sentence: what the proof shows. The heading `## What` of the PR says what changed and why.
3. A green run: each command you ran, with its exit code, trimmed real output and a verdict.
4. `### Negative control`: break the change on purpose, show the test go red, restore it. This shows the test can fail.
5. `### Not proven`: what you did not run or could not run.

Use `###` for the headings inside: the next `##` ends the proof. The text is public, so cut keys, names of people and paths of your computer out of the output.

## Run block

````
```
Command: bash tests/smoke.sh --only docx
Exit: 0
Output: smoke: all 12 passed
Verdict: PASS
```
````

Paste real output, trimmed to the lines that matter. Never "should pass".

## Negative control block

````
```
Command: node integrations/safari/quick-look/test-boxdraw.js
Exit: 0 (green before the mutation)
Mutation: <the one edit that breaks the change, e.g. delete the new rule>
Exit: 1 (under the mutation)
Output: boxdraw: 1 FAILED
Restore: git checkout HEAD -- <file>
Exit: 0 (green after the restore)
Verdict: RED, as expected
```
````

Commit before the negative control so the restore is a clean checkout. `bash scripts/negative-control.sh "<test command>" "<command that breaks one thing>"` runs these steps and prints the block.

## Before you push

Write the text of the PR into a file outside the repo. Put it on the branch, so that `scripts/check.sh` reads the proof before the PR is open:

```sh
git config branch.<branch>.description "$(cat <file>)"
```

## Pictures

A change to what the Quick Look panel or a page shows has before and after screenshots in the PR text. No picture stays in the repo.

- By hand: drop the picture into the PR text on GitHub.
- From a shell: commit it under `docs/verification/<slug>/`, push, and link it by that commit (`https://github.com/<owner>/spacedown/blob/<sha>/<path>?raw=true`). Then remove it in a later commit, before the PR is ready, and do not rebase or force-push after that.

## Tooling

The optional agent kit's ship gate (`.kit.toml`) asks for the proof too, and reads the text of the PR: the presence of this README opts the repo into its proof-of-done check. Nothing here needs the kit.
