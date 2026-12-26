# Owners

Every script, git hook and workflow has one owner, who keeps it working, reviews changes to it and retires it (CI-05). A PR that adds one adds its row here. `bash scripts/check-owners.sh` fails without it. GitHub asks for reviews through [CODEOWNERS](../../.github/CODEOWNERS).

## Scripts

| Path | What it does | Owner |
|---|---|---|
| `scripts/agent-frozen-paths.txt` | The files `docs/contract-r1.md` freezes | @tieubao |
| `scripts/agent-guard.sh` | Claude Code hook: block a bare gh pr merge, a push to main and a commit on main, and name the fix | @tieubao |
| `scripts/agent-kit-hook.sh` | Run a hook of the optional agent kit, or do nothing | @tieubao |
| `scripts/agent-lessons.sh` | Print the lesson index `.claude/memory/MEMORY.md` at session start | @tieubao |
| `scripts/asc_listing.py` | Fill the App Store listing | @tieubao |
| `scripts/asc_setup.py` | One-time App Store Connect setup | @tieubao |
| `scripts/build-docx-reference.py` | The reference file of `spacedown docx` | @tieubao |
| `scripts/build-ql-katex` | KaTeX stylesheet with its fonts inside, for the panel | @tieubao |
| `scripts/build-ql-skin` | Reading style with its fonts inside, for the panel | @tieubao |
| `scripts/bundle-cli` | Put the CLI into the app | @tieubao |
| `scripts/check-no-private-data.sh` | Fail when a tracked file holds a personal home path, personal email or optional denylist match | @tieubao |
| `scripts/check-owners.sh` | Fail when a script or workflow has no owner row | @tieubao |
| `scripts/check.sh` | The one local check before a push: owners, PR shape, then your own commands | @tieubao |
| `scripts/ci-summary.sh` | The verdict of the `CI summary` job | @tieubao |
| `scripts/ci-tools.sh` | Pinned build and test tools for a clean Mac | @tieubao |
| `scripts/doctor.sh` | Check this machine for git, bash, gh, the git hooks and their exec bit; `--fix` turns the hooks on | @tieubao |
| `scripts/hljs-build` | The custom highlight.js bundle | @tieubao |
| `scripts/ia-fontface-css` | Font rules of the iA Writer fonts | @tieubao |
| `scripts/layout-check` | Overflow, edges and gaps of a page at four widths | @tieubao |
| `scripts/mac-check.sh` | The Mac checks of a pull request in a throwaway machine of ours, posted as the status `mac-check` | @tieubao |
| `scripts/mas-altool.sh` | Validate or upload the store package | @tieubao |
| `scripts/negative-control.sh` | Run a test, break the change, want red, restore, want green; prints the proof block | @tieubao |
| `scripts/pr-merge.sh` | Merge guard: squash-merge a PR only when it is green, not a draft and conflict-free; a PR that changes the harness needs a named head sha | @tieubao |
| `scripts/pr-shape.sh` | PR shape check: title, proof file and marker, board link, dashes, shellcheck, evidence links, changelog, proof index, rule mirror; runs in CI and by hand | @tieubao |
| `scripts/qlwrap.js` | Wrap a render the way the extension does, for screenshots | @tieubao |
| `scripts/readme-shots.sh` | README screenshots | @tieubao |
| `scripts/release-all.sh` | The whole release after the merge: `release.sh`, then the Homebrew cask | @tieubao |
| `scripts/release-notes.sh` | Print the release notes of one CHANGELOG.md section, from the tagged lines | @tieubao |
| `scripts/release.sh` | Sign, notarize and publish a release; the Mac App Store build | @tieubao |
| `scripts/repo-guard.sh` | Claude Code hook: frozen files, force pushes, skipped hooks | @tieubao |
| `scripts/sd-settings` | Read or write the settings store, for tests | @tieubao |
| `scripts/secret-scan.sh` | Fail when a tracked file holds a secret value (a grep scanner) | @tieubao |
| `scripts/size-budget` | Fail when the app or the dmg is over its size budget | @tieubao |
| `scripts/skim-lists.mjs` | Build the word lists of Skim | @tieubao |
| `scripts/skim-lists/sources.tsv` | Sources of the word lists | @tieubao |
| `scripts/skim-parity.mjs` | Skim against its reference results | @tieubao |
| `scripts/store-shots.sh` | App Store screenshots | @tieubao |
| `scripts/test-agent-kit-hook.sh` | Test of `agent-kit-hook.sh` | @tieubao |
| `scripts/test-check.sh` | Test that AGENTS.md, the settings, the lessons and the test list agree | @tieubao |
| `scripts/test-ci-summary.sh` | Test of `ci-summary.sh` | @tieubao |
| `scripts/test-mac-check.sh` | Test of `mac-check.sh` | @tieubao |
| `scripts/test-release-all.sh` | Test of `release-all.sh` | @tieubao |
| `scripts/test-repo-guard.sh` | Test of `repo-guard.sh` and the frozen list | @tieubao |
| `scripts/tests.sh` | Every test of this repo, the parts at the same time; `--app` builds the app and checks its size | @tieubao |
| `scripts/window-shots.sh` | Screenshots of the app window page | @tieubao |
| `scripts/launch.md` | Sample page of the light store screenshot | @tieubao |
| `scripts/showcase.md` | Sample page of the dark store screenshot | @tieubao |

## Git hooks

| Path | What it does | Owner |
|---|---|---|
| `.githooks/pre-commit` | Refuse a commit on the default branch | @tieubao |
| `.githooks/pre-push` | Run `scripts/check.sh --static` before a push | @tieubao |

## Workflows

<<<<<<< docs/team/OWNERS.md (repo)
| Path | What it does | Owner |
|---|---|---|
| `.github/workflows/ci.yml` | Tests, app build and workflow lint; the required `CI summary` | @tieubao |
| `.github/workflows/repokit.yml` | The required `pr-checks`: PR shape, owners, secret and private data scans, with the scripts of `main` | @tieubao |
||||||| docs/team/OWNERS.md (base copy)
| Path | What it does | Owner | Sponsor |
|---|---|---|---|
| `.github/workflows/repokit.yml` | Runs pr-shape, the doc freshness gate, the owners check and the secret scan on every PR, on self-hosted runners | @TODO | |
| `.github/workflows/repokit-docs.yml` | Reconciles roadmap rows with issue state and, when the doc precheck wakes, runs the doc-sync skill and opens the one chore/doc-sync PR, on self-hosted runners | @TODO | |
| `.github/workflows/test.yml` | Build and test every PR with the test cache on; test the default branch from scratch | @TODO | |
| `.github/workflows/regression.yml` | The scheduled regression run: the full uncached build and tests on the default branch every 3 hours when it moved and nightly, one issue per failing commit range | @TODO | |
=======
| Path | What it does | Owner | Sponsor |
|---|---|---|---|
| `.github/workflows/repokit.yml` | Runs pr-shape, the doc freshness gate, the owners check and the secret scan on every PR, and writes the release receipt on a release PR, on self-hosted runners | @TODO | |
| `.github/workflows/release-card.yml` | Updates the release receipt on a release PR when a workflow of it has ended | @TODO | |
| `.github/workflows/package-size.yml` | Says on a PR how the size of its package changed, when a workflow calls it | @TODO | |
| `.github/workflows/repokit-docs.yml` | Reconciles roadmap rows with issue state and, when the doc precheck wakes, runs the doc-sync skill and opens the one chore/doc-sync PR, on self-hosted runners | @TODO | |
| `.github/workflows/test.yml` | Build and test every PR with the test cache on; test the default branch from scratch | @TODO | |
| `.github/workflows/regression.yml` | The scheduled regression run: the full uncached build and tests on the default branch every 3 hours when it moved and nightly, one issue per failing commit range | @TODO | |
>>>>>>> docs/team/OWNERS.md (new bundle)
