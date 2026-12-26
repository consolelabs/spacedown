#!/usr/bin/env bash
# release-all.sh - the whole way of a release once its pull request is merged, in one command:
# sign, notarize, GitHub release (scripts/release.sh), then the Homebrew cask. Maintainers only.
#
#   bash scripts/release-all.sh --dry-run   check everything, print the notes and the cask change,
#                                           change nothing
#   bash scripts/release-all.sh             do it
#
# Run it again after a stop: a GitHub release that is there already is kept, and the cask step
# goes on from it. The Mac App Store build is separate (scripts/release.sh --mas).
#
# It wants a clean main at origin/main, with the tests, the app build and "CI summary" green on
# that commit (the hosted Mac jobs run there after the merge). A documentation commit skips the
# first two: run everything on it by hand with `gh workflow run ci.yml`.
#
# Settings, from the environment or ~/.config/spacedown/local.sh, by name only:
#   OP_VAULT, ASC_OP_ITEM   the 1Password vault, and the item (its title or the end of it) with the
#                           fields "Key ID", "Issuer ID" and "Private Key (.p8 PEM)"
#   or NOTARY_PROFILE, or NOTARY_KEY with NOTARY_KEY_ID and NOTARY_ISSUER, as release.sh takes them
#   TAP_REPO                the Homebrew tap (default consolelabs/homebrew-tap)
# The key lives in a private temp folder for the time of the run and is never printed.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
settings="${SPACEDOWN_LOCAL:-$HOME/.config/spacedown/local.sh}"
# shellcheck source=/dev/null
[[ ! -f "$settings" ]] || . "$settings"
REPO="${REPO:-consolelabs/spacedown}"
TAP_REPO="${TAP_REPO:-consolelabs/homebrew-tap}"
RELEASE_SH="${RELEASE_SH:-$ROOT/scripts/release.sh}" # the test puts a stand-in here

die() { echo "release-all: $*" >&2; exit 1; }
step() { echo "== $*"; }

DRY=0
case "$#:${1-}" in
0:) ;;
1:--dry-run) DRY=1 ;;
1:-h | 1:--help) awk 'NR > 1 && /^#/ { sub(/^# ?/, ""); print; next } NR > 1 { exit }' "$0"; exit 0 ;;
*) echo "usage: release-all.sh [--dry-run]" >&2; exit 64 ;;
esac

cd "$ROOT"
VERSION="$(awk -F'"' '/MARKETING_VERSION/ {print $2; exit}' integrations/safari/quick-look/project.yml)"
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || die "no version in project.yml ('$VERSION')"
TAG="v$VERSION"
ZIP="Spacedown-$VERSION-macos.zip"

WORK="$(mktemp -d)"
chmod 700 "$WORK"
trap 'rm -rf "$WORK"' EXIT

step "main, clean and green"
[[ "$(git symbolic-ref --short -q HEAD)" == main ]] || die "not on main"
[[ -z "$(git status --porcelain)" ]] || die "dirty tree"
git fetch -q origin main
HEAD_SHA="$(git rev-parse HEAD)"
[[ "$HEAD_SHA" == "$(git rev-parse FETCH_HEAD)" ]] || die "main is not at origin/main: git pull --ff-only"
# Skipped is not green: "CI summary" passes a documentation commit whose tests never ran.
red="$(gh api "repos/$REPO/commits/$HEAD_SHA/check-runs?per_page=100" --jq '.check_runs as $runs
  | ("Tests (smoke suite and unit tests)", "Build the app (unsigned, not installed)", "CI summary") as $name
  | [$runs[] | select(.name == $name and .conclusion != "skipped") | .conclusion]
  | select(length == 0 or any(. != "success")) | $name')"
[[ -z "$red" ]] || die "not green on $HEAD_SHA: ${red//$'\n'/, }. Still running: wait. Skipped, on a documentation commit: gh workflow run ci.yml"

# asset_sha: the sha256 GitHub computed for the zip of this release; empty when there is none yet.
asset_sha() {
  gh release view "$TAG" --repo "$REPO" --json assets \
    --jq ".assets[] | select(.name == \"$ZIP\") | .digest" 2>/dev/null | sed -n 's/^sha256://p'
}
# notary_key: the API key from 1Password into $WORK, as the variables release.sh reads.
notary_key() {
  local id item="$WORK/item.json"
  [[ -z "${NOTARY_KEY:-}${NOTARY_PROFILE:-}" ]] || return 0
  [[ -n "${OP_VAULT:-}" && -n "${ASC_OP_ITEM:-}" ]] || die "no notary credentials: set OP_VAULT and ASC_OP_ITEM (see --help)"
  id="$(op item list --vault "$OP_VAULT" --format json |
    jq -r --arg t "$ASC_OP_ITEM" 'map(select(.title | endswith($t))) | if length == 1 then .[0].id else empty end')"
  [[ -n "$id" ]] || die "OP_VAULT holds no item, or more than one, that ends with ASC_OP_ITEM"
  (umask 077 && op item get "$id" --vault "$OP_VAULT" --format json >"$item")
  field() { jq -r --arg l "$1" '.fields[] | select(.label == $l) | .value // empty' "$item"; }
  NOTARY_KEY_ID="$(field "Key ID")"
  NOTARY_ISSUER="$(field "Issuer ID")"
  NOTARY_KEY="$WORK/notary.p8"
  (umask 077 && field "Private Key (.p8 PEM)" >"$NOTARY_KEY")
  rm -f "$item"
  [[ -n "$NOTARY_KEY_ID" && -n "$NOTARY_ISSUER" && -s "$NOTARY_KEY" ]] || die "the 1Password item lacks a field (see --help)"
  export NOTARY_KEY NOTARY_KEY_ID NOTARY_ISSUER
}

SHA="$(asset_sha || true)"
if [[ -n "$SHA" ]]; then
  step "GitHub release $TAG is there already"
else
  step "sign, notarize, GitHub release $TAG"
  notary_key
  if [[ $DRY -eq 1 ]]; then
    REPO="$REPO" bash "$RELEASE_SH" --dry-run
  else
    REPO="$REPO" DRAFT=0 PUBLISH=1 bash "$RELEASE_SH"
    SHA="$(asset_sha)"
    [[ -n "$SHA" ]] || die "the release $TAG has no $ZIP"
  fi
fi

step "Homebrew cask"
BRANCH="spacedown-$VERSION"
gh repo clone "$TAP_REPO" "$WORK/tap" -- -q --depth 1
# An earlier run may have stopped at the checks of the tap: go on from its branch.
AGAIN=0
if git -C "$WORK/tap" fetch -q --depth 1 origin "$BRANCH" 2>/dev/null; then
  AGAIN=1
  git -C "$WORK/tap" switch -q -c "$BRANCH" FETCH_HEAD
fi
CASK="$WORK/tap/Casks/spacedown.rb"
[[ -f "$CASK" ]] || die "$TAP_REPO has no Casks/spacedown.rb"
sed -i '' -E -e "s/^(  version )\"[^\"]*\"/\\1\"$VERSION\"/" \
  -e "s/^(  sha256 )\"[^\"]*\"/\\1\"${SHA:-the sha256 of the new zip}\"/" "$CASK"
git -C "$WORK/tap" --no-pager diff -U0 -- Casks/spacedown.rb
if [[ $AGAIN -eq 0 ]] && git -C "$WORK/tap" diff --quiet; then
  echo "the cask is at $VERSION already"
  exit 0
fi
if [[ $DRY -eq 1 ]]; then
  echo "dry run: stopping here; nothing signed, notarized, published or pushed"
  exit 0
fi
[[ "$SHA" =~ ^[0-9a-f]{64}$ ]] || die "no sha256 for the cask"
[[ $AGAIN -eq 1 ]] || git -C "$WORK/tap" switch -q -c "$BRANCH"
if ! git -C "$WORK/tap" diff --quiet; then
  git -C "$WORK/tap" commit -q -m "chore(release): $TAG spacedown cask" -- Casks/spacedown.rb
  git -C "$WORK/tap" push -q origin "$BRANCH"
fi
url="$(gh pr list --repo "$TAP_REPO" --head "$BRANCH" --state open --json url --jq '.[0].url // empty')"
[[ -n "$url" ]] || url="$(gh pr create --repo "$TAP_REPO" --head "$BRANCH" --base main --title "chore(release): $TAG spacedown cask" \
  --body "Release notes: https://github.com/$REPO/releases/tag/$TAG")"
echo "$url"
# The tap's own CI audits the cask and installs the app from the new release.
sleep "${CHECKS_START:-20}"
gh pr checks "$url" --watch --fail-fast >/dev/null || die "the checks of $url are red; the GitHub release is out, only the cask waits"
gh pr merge "$url" --squash --delete-branch
echo "done: $TAG is released and the cask is at $VERSION"
