# Releasing

Channel: GitHub releases, the Homebrew cask in [consolelabs/homebrew-tap](https://github.com/consolelabs/homebrew-tap), and the Mac App Store (REL-04).

Only a maintainer cuts a release, by hand on a Mac. Nothing in CI signs, notarizes or publishes. Contributors never run `scripts/release-all.sh` or `scripts/release.sh`: they publish.

```
 bump versions, CHANGELOG ──► PR, merge ──► scripts/release-all.sh on a clean main
                                   │
                                   ├─ notes = CHANGELOG section (scripts/release-notes.sh)
                                   ├─ build (Quick Look only, universal) + Developer ID signature
                                   ├─ size budget check
                                   ├─ notarize + staple the app, Gatekeeper check
                                   ├─ zip + dmg, notarize the dmg, Gatekeeper check
                                   ├─ GitHub release vX.Y.Z: both files, the notes, the sha256
                                   ├─ older releases and tags stay (PRUNE_OLD_RELEASES=1 deletes them)
                                   └─ Homebrew cask: a PR to the tap, merged when its checks are green
                                 ──► Mac App Store build (scripts/release.sh --mas), separate
```

## Versioning

The version is `MAJOR.MINOR.PATCH`. One version lives in several files. Bump all of them. `release.sh` reads the version from `project.yml` and refuses to run until `bin/spacedown` and both extension manifests match it; it does not check the Xcode project, so check that one by eye.

| File | Field |
|---|---|
| `integrations/safari/quick-look/project.yml` | `MARKETING_VERSION` (the default version `release.sh` reads) |
| the Xcode project of the container app | `MARKETING_VERSION` |
| `bin/spacedown` | `VERSION` |
| `integrations/extension/manifest.json` and the Safari extension's `manifest.json` | `version` |

Every release stays on the Releases page; `PRUNE_OLD_RELEASES=1` deletes the older releases and their tags after publishing.

## Release notes

The notes are the version's section of [CHANGELOG.md](../../CHANGELOG.md): everything under `## [X.Y.Z] - <date>` up to the next heading, followed by the zip's sha256. `scripts/release-notes.sh X.Y.Z` prints them, and `release.sh` stops before the build when the section is missing or empty. To cut a release, write the lines of `.changes/*.md` (without their tag; leave out the `dev:` ones users do not need) and any `## [Unreleased]` entries under a new `## [X.Y.Z] - <date>` heading, delete those fragment files, and add the link at the bottom of the file. The notes stand alone on the release page, so they never say "below" about an older version.

## Steps

1. Bump the version in every file above and move the CHANGELOG entries under the new version, in one PR titled `chore(release): vX.Y.Z`. `project.yml` and the Xcode project are frozen by the release contract, so that PR runs on a `contract/<slug>` branch. `tests/release-notes-test.sh` fails while `project.yml` names a version with no CHANGELOG section, so the bump and the section land together. Run `bash scripts/mac-check.sh <number>`; it has the size check too, so growth shows here and not at the release. Merge it, and wait until the tests, the app build and `CI summary` are green on `main`. When the newest commit there is documentation only, its tests were skipped: start them with `gh workflow run ci.yml`.
2. On a clean `main`, run `bash scripts/release-all.sh --dry-run`: it checks the branch, the checks on `main`, the identity and the notary key, prints the release notes and the change of the cask, and changes nothing.
3. Run `bash scripts/release-all.sh`. It signs, notarizes, makes the GitHub release (`scripts/release.sh`), then opens the PR for `Casks/spacedown.rb` with the new version and the sha256 of the zip, waits for the checks of the tap, and merges it. If it stops, run it again: a GitHub release that is there is kept.
4. Website: merge the new words of `site/pages.js` now, which deploys the site. No new words: `gh workflow run site-deploy.yml --ref main`, because `/read/` shows the render core of the release.
5. Mac App Store: `scripts/release.sh --mas` builds the signed store package. Upload it to App Store Connect, attach the build to a new version, and submit it for review.

## What a release needs, by role

The values live with the maintainers, never in this repo. The script header lists every setting and its default.

| Need | Used by | Who holds it |
|---|---|---|
| A Developer ID Application signing identity in the login keychain. `release.sh` finds it by `TEAM_ID`; `SIGN_ID` overrides | the direct download (`release.sh`) | the Apple developer account holder |
| Notary credentials: a `notarytool` keychain profile named by `NOTARY_PROFILE` (no default), or an App Store Connect API key (`NOTARY_KEY`, `NOTARY_KEY_ID`, `NOTARY_ISSUER`). `release-all.sh` reads that key from the 1Password item that `OP_VAULT` and `ASC_OP_ITEM` name | notarizing the app and the dmg | the Apple developer account holder |
| `gh` signed in with write access to this repo | publishing the GitHub release; `release-all.sh` also needs the tap | a maintainer |
| Apple Distribution and Mac Installer Distribution identities, and the Mac App Store provisioning profiles (`PROFILE_DIR`) | `release.sh --mas` | the Apple developer account holder |
| An App Store Connect API key: `ASC_KEY_ID`, `ASC_ISSUER_ID` and the key file for `UPLOAD=1`; for the three store scripts, a password manager item named by `OP_VAULT` and `ASC_OP_ITEM`. `asc_setup.py` also needs `MAS_P12_OP_TITLE` and `CSR_SUBJECT`, `asc_listing.py` needs `REVIEW_CONTACT_BUNDLE`. None has a default; each script names the one that is missing | `UPLOAD=1`, `scripts/mas-altool.sh`, `scripts/asc_setup.py`, `scripts/asc_listing.py` | the App Store Connect admin |
| Push access to the Homebrew tap | the cask bump | a tap maintainer |

The settings can stand in `~/.config/spacedown/local.sh`, a shell file outside the repo that `release-all.sh` and `mac-check.sh` read.

Useful switches of `release.sh`: `--dry-run` checks and stops, `DRAFT=1` makes a draft release, `PUBLISH=0` stops after the notarized zip with no GitHub release, `PRUNE_OLD_RELEASES=1` deletes the older releases and their tags.

## Store listing and screenshots

These are separate scripts, not called by `release.sh`. Each of `asc_setup.py`, `asc_listing.py` and `mas-altool.sh` takes `--dry-run` as its first argument: it checks its arguments and settings and stops before reading a secret or calling Apple.

| Script | What it does |
|---|---|
| `scripts/asc_setup.py` | One-time App Store Connect setup: registers the bundle ids, creates the distribution certificates and saves the provisioning profiles |
| `scripts/asc_listing.py` | Fills the App Store Connect listing through the API from `docs/app-store/metadata.json` and screenshot PNGs. Never submits for review |
| `scripts/mas-altool.sh validate\|upload <pkg>` | Validates or uploads the signed store package with `altool` |
| `scripts/store-shots.sh` | Renders the two App Store screenshots from the real Quick Look preview through headless Brave (`scripts/launch.md` light, `scripts/showcase.md` dark) |
| `scripts/readme-shots.sh` | Renders the test fixture through the Quick Look pipeline and screenshots it into `docs/images/` |
| `scripts/qlwrap.js` | Wraps a Quick Look render body the way the extension does; used by the two shot scripts |

## If it stops

`release.sh` prints `release: <reason>` and exits 1. The common ones:

| Message | Fix |
|---|---|
| `version X not set in: ...` | bump the listed files and merge |
| `dirty tree; commit first` | commit or stash, run again |
| `no release notes for X: add a "## [X]" section to CHANGELOG.md` | move the entries under `## [X] - <date>` in CHANGELOG.md and merge |
| `signing identity missing` | install the identity in the login keychain |
| `no notary credentials` or `notary credentials rejected` | set `NOTARY_PROFILE` to a profile stored with `xcrun notarytool store-credentials <name>`, or set the API key variables |
| `no Developer ID Application identity for team ...` | install the identity in the login keychain, or set `SIGN_ID` |
| `... over its size budget` | see `scripts/size-budget`; the budget is a check, not a target to raise casually |
| `release vX already exists` | the tag is taken: bump the version |
