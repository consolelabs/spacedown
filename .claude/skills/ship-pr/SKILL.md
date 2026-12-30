---
name: ship-pr
description: Take a Spacedown change from an issue or an idea to a PR that is green and ready for a maintainer. Use when asked to do, fix, build or ship something in this repo, or when a change is ready to push. Covers branch, worktree, the proof in the PR text, scripts/check.sh, the PR body, CI and what you stop and ask.
---

# Ship a PR

Run every command from the repo root of your worktree. The rules behind each step are in `AGENTS.md`; this file holds the commands only. Needs `git`, `gh`, and the tools in `CONTRIBUTING.md`, "Prerequisites". No plugin.

## 1. Size the work and check the doors

- Tiny (a typo, a comment, a doc line), normal (one feature or fix) or full: `AGENTS.md`, "Size the work".
- Read the "One-way doors" table in `AGENTS.md`. If your change touches a door (a frozen file, a release or signing script, a bundle id, LICENSE or TRADEMARKS, a CI workflow), stop and ask a maintainer before you edit. A full change posts its plan in the PR body first.

## 2. Branch in a worktree

```sh
git fetch origin main
git worktree add .claude/worktrees/<slug> -b <type>/<slug> origin/main
cd .claude/worktrees/<slug>
```

- `<type>` is feat, fix, refactor, docs, test, chore or ci. The slug is two to five kebab-case words. A change to a contract-frozen file uses `contract/<slug>` and its own PR.
- Never commit on `main`, never push to it. The agent hook (`scripts/agent-guard.sh`) refuses both.

## 3. Build

- Make the change. Run the command for your area from `AGENTS.md`, "Commands". While you iterate, `bash scripts/tests.sh --quick` runs the unit tests and the render core tests; the full run is step 5.
- One logical change per commit. Subject `type(scope): subject`, 72 characters or less. Stage explicit paths. Never stage `build/`, rendered `.html`, `.DS_Store`, keys or profiles.
- No em or en dashes in code, comments or docs. Fix any doc your change makes wrong in the same PR.
- A change to what the panel or a page shows: run the `ui-change` skill too.

## 4. Proof

A behavior change (any changed file that is not documentation) puts its proof into the text of the PR, under `## Proof`, as `docs/verification/README.md` says: a line `Commit: <sha>`, a `Command:` / `Exit:` / `Output:` / `Verdict:` block with real output, and a negative control. Write the text into a file outside the repo. Add no file under `docs/verification/`, also when the task names one.

Commit the work first. Then one command runs the test green, breaks one thing, wants red, restores, and prints the block to paste:

```sh
bash scripts/negative-control.sh "<test command>" "<command that breaks one thing>"
```

A docs-only or config-only PR needs no proof. Put this line in the PR body instead, with a reason of ten or more characters:

```
no-proof: <why no behavior changes>
```

## 5. Check before you push

```sh
bash scripts/check.sh
```

It runs the owner table, the leak scans, the PR shape and every test (`scripts/tests.sh`, under `/bin/bash`). Before the PR is open, put its body on the branch so that the PR shape can read it: `git config branch.<branch>.description "$(cat <file>)"`. A red part prints `FAIL` and a `fix:` line: do what it says, rerun. Exit 0 is the bar. Then run what it does not run (the app build and size for Swift, Xcode project or Quick Look resource changes: `bash scripts/tests.sh --app`).

## 6. Open the PR

```sh
git push -u origin <type>/<slug>
gh pr create --title "<type(scope): subject>" --body-file <file>
```

- Fill the body file from `.github/pull_request_template.md`: What, Demo, Proof, Bookkeeping (`Closes #<n>` or `no-board-row: <reason>`), and the license checkbox. The title becomes the commit subject on `main`.
- Say in Bookkeeping what you did not test and why. A change that needs a maintainer's yes (`AGENTS.md`, "Stop and ask") says so there.

## 7. CI, then stop

```sh
gh pr checks <n> --watch
```

- A PR from a branch of this repo: `CI summary` stays red until a maintainer runs `bash scripts/mac-check.sh <n>` on the final head. It posts the status and starts `CI summary` again. A PR from a fork gets the hosted Mac jobs, nobody has to do anything.
- Red: read `gh run view <run-id> --log-failed`, fix, push, watch again. A first-time contributor's run waits for a maintainer to approve it.
- All green: a maintainer merges (squash). The command is `bash scripts/pr-merge.sh <n>`. Do not merge your own PR unless a maintainer told you to. Never use `--admin`, never skip a check, never edit `tests/known-failures.txt` without a yes.
- After the merge, from the main checkout: `git worktree remove .claude/worktrees/<slug>` and `git branch -d <type>/<slug>`.

## Lessons

When your PR paid for a lesson, add a note in the same PR: `AGENTS.md`, "Lessons".

## Done when

`bash scripts/check.sh` exits 0, the proof (or the `no-proof:` line) is in the PR text, the PR adds no file under `docs/verification/`, `gh pr checks <n>` is all green, and the PR body is filled from the template.
