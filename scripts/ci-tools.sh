#!/bin/bash
# Install the build and test tools on a clean Mac from their upstream releases, without
# Homebrew and without root. Every version is pinned and every download is checked against
# its SHA-256 before it is opened.
#
# Usage: bash scripts/ci-tools.sh <install-dir> [--all]     (the tools land in <install-dir>/bin)
#   (default)  xcodegen, pandoc and entr: what the hosted Intel runner lacks. Homebrew has no
#              Intel bottles any more, so `brew install` compiles from source there.
#   --all      also node, actionlint, shellcheck and Chrome for Testing: what a Mac with only
#              Xcode lacks. Apple silicon only. The machine of scripts/mac-check.sh is made with
#              it. The browser is <install-dir>/bin/chrome (BROWSER, SPACEDOWN_TEST_BROWSER).
# To bump a version: change it and its SHA-256 together.
set -euo pipefail

XCODEGEN_VERSION=2.49.1
xcodegen_sha256=85a9fc411a8d0c1679093b9cd56f6cc4d6b360758eb8a0819cc730e10730f63b
PANDOC_VERSION=3.15
pandoc_x86_64_sha256=90e0c66d00fb4dd2333c11d26498f57093548a68e58a1d0f5ffe874dd8624ca8
pandoc_arm64_sha256=71b87dae3a842e217588afcc2a263562eed7e97c262b15793721d7a687f17903
ENTR_VERSION=5.9
entr_sha256=0ef2ce7db728167844a91904944cd07c7ccc6fd3041b849cad861224d106a845
NODE_VERSION=26.15.1
node_arm64_sha256=6c0bb15defe2f5ce840456c1fbb47a9e53a5783ae6a6da0014b73bb81f0d2d20
ACTIONLINT_VERSION=1.7.12
actionlint_arm64_sha256=aba9ced2dee8d27fecca3dc7feb1a7f9a52caefa1eb46f3271ea66b6e0e6953f
SHELLCHECK_VERSION=0.11.0 # the version pr-checks has (.github/workflows/repokit.yml)
shellcheck_arm64_sha256=56affdd8de5527894dca6dc3d7e0a99a873b0f004d7aabc30ae407d3f48b0a79
CHROME_VERSION=159.0.8154.112
chrome_arm64_sha256=5e17989f49537c43cc79c976d395f59fdae24d3e5c819922fd7ead662d9ad743

usage() { echo "usage: $0 <install-dir> [--all]" >&2; exit 2; }
all=0
case "$#:${2-}" in 1:) ;; 2:--all) all=1 ;; *) usage ;; esac
arch="$(uname -m)"
case "$arch" in
x86_64) pandoc_sha256=$pandoc_x86_64_sha256 ;;
arm64) pandoc_sha256=$pandoc_arm64_sha256 ;;
*) echo "ci-tools: no pinned tools for $arch" >&2; exit 1 ;;
esac
[ "$all" -eq 0 ] || [ "$arch" = arm64 ] || { echo "ci-tools: --all is for Apple silicon" >&2; exit 1; }

mkdir -p "$1/bin"
prefix="$(cd "$1" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# fetch <url> <file> <sha256>
fetch() {
  curl -fsSL --retry 3 --connect-timeout 20 --max-time 180 -o "$work/$2" "$1"
  if ! echo "$3  $work/$2" | shasum -a 256 -c - >/dev/null; then
    echo "ci-tools: SHA-256 mismatch for $2" >&2
    exit 1
  fi
  echo "ci-tools: $2 matches its SHA-256"
}

fetch "https://github.com/yonaskolb/XcodeGen/releases/download/$XCODEGEN_VERSION/xcodegen.zip" \
  xcodegen.zip "$xcodegen_sha256"
fetch "https://github.com/jgm/pandoc/releases/download/$PANDOC_VERSION/pandoc-$PANDOC_VERSION-$arch-macOS.zip" \
  pandoc.zip "$pandoc_sha256"
fetch "https://eradman.com/entrproject/code/entr-$ENTR_VERSION.tar.gz" \
  entr.tar.gz "$entr_sha256"

# XcodeGen reads its presets from ../share next to the binary: keep bin/ and share/ together.
unzip -q "$work/xcodegen.zip" -d "$work"
cp -R "$work/xcodegen/bin" "$work/xcodegen/share" "$prefix/"

unzip -q "$work/pandoc.zip" -d "$work"
cp "$work/pandoc-$PANDOC_VERSION-$arch/bin/pandoc" "$prefix/bin/"

# entr ships source only: a few C files.
tar -xzf "$work/entr.tar.gz" -C "$work"
(cd "$work/entr-$ENTR_VERSION" && ./configure >/dev/null && make -s)
cp "$work/entr-$ENTR_VERSION/entr" "$prefix/bin/"

if [ "$all" -eq 1 ]; then
  fetch "https://nodejs.org/dist/v$NODE_VERSION/node-v$NODE_VERSION-darwin-arm64.tar.xz" \
    node.tar.xz "$node_arm64_sha256"
  fetch "https://github.com/rhysd/actionlint/releases/download/v$ACTIONLINT_VERSION/actionlint_${ACTIONLINT_VERSION}_darwin_arm64.tar.gz" \
    actionlint.tar.gz "$actionlint_arm64_sha256"
  fetch "https://github.com/koalaman/shellcheck/releases/download/v$SHELLCHECK_VERSION/shellcheck-v$SHELLCHECK_VERSION.darwin.aarch64.tar.xz" \
    shellcheck.tar.xz "$shellcheck_arm64_sha256"
  fetch "https://storage.googleapis.com/chrome-for-testing-public/$CHROME_VERSION/mac-arm64/chrome-mac-arm64.zip" \
    chrome.zip "$chrome_arm64_sha256"
  tar -xJf "$work/node.tar.xz" -C "$work"
  cp "$work/node-v$NODE_VERSION-darwin-arm64/bin/node" "$prefix/bin/"
  tar -xzf "$work/actionlint.tar.gz" -C "$prefix/bin" actionlint
  tar -xJf "$work/shellcheck.tar.xz" -C "$work"
  cp "$work/shellcheck-v$SHELLCHECK_VERSION/shellcheck" "$prefix/bin/"
  # ditto keeps the symlinks and the signature of the app bundle.
  ditto -x -k "$work/chrome.zip" "$prefix/chrome"
  printf '#!/bin/sh\nexec "%s" "$@"\n' \
    "$prefix/chrome/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" >"$prefix/bin/chrome"
  chmod +x "$prefix/bin/chrome"
fi

echo "ci-tools: installed in $prefix/bin"
