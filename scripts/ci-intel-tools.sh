#!/bin/bash
# Install the tools of the CI Intel job from their upstream releases.
# Homebrew builds no more Intel bottles, so `brew install` compiles from source there
# and runs past the job's time limit. Every version is pinned and every download is
# checked against its SHA-256 before it is opened.
#
# Usage: bash scripts/ci-intel-tools.sh <install-dir>   (the tools land in <install-dir>/bin)
# To bump a version: change it and its SHA-256 together.
set -euo pipefail

XCODEGEN_VERSION=2.49.1
xcodegen_sha256=85a9fc411a8d0c1679093b9cd56f6cc4d6b360758eb8a0819cc730e10730f63b
PANDOC_VERSION=3.15
pandoc_sha256=90e0c66d00fb4dd2333c11d26498f57093548a68e58a1d0f5ffe874dd8624ca8
ENTR_VERSION=5.9
entr_sha256=0ef2ce7db728167844a91904944cd07c7ccc6fd3041b849cad861224d106a845

[ $# -eq 1 ] || { echo "usage: $0 <install-dir>" >&2; exit 2; }
mkdir -p "$1/bin"
prefix="$(cd "$1" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

# fetch <url> <file> <sha256>
fetch() {
  curl -fsSL --retry 3 --connect-timeout 20 --max-time 180 -o "$work/$2" "$1"
  if ! echo "$3  $work/$2" | shasum -a 256 -c - >/dev/null; then
    echo "ci-intel-tools: SHA-256 mismatch for $2" >&2
    exit 1
  fi
  echo "ci-intel-tools: $2 matches its SHA-256"
}

fetch "https://github.com/yonaskolb/XcodeGen/releases/download/$XCODEGEN_VERSION/xcodegen.zip" \
  xcodegen.zip "$xcodegen_sha256"
fetch "https://github.com/jgm/pandoc/releases/download/$PANDOC_VERSION/pandoc-$PANDOC_VERSION-x86_64-macOS.zip" \
  pandoc.zip "$pandoc_sha256"
fetch "https://eradman.com/entrproject/code/entr-$ENTR_VERSION.tar.gz" \
  entr.tar.gz "$entr_sha256"

# XcodeGen reads its presets from ../share next to the binary: keep bin/ and share/ together.
unzip -q "$work/xcodegen.zip" -d "$work"
cp -R "$work/xcodegen/bin" "$work/xcodegen/share" "$prefix/"

unzip -q "$work/pandoc.zip" -d "$work"
cp "$work/pandoc-$PANDOC_VERSION-x86_64/bin/pandoc" "$prefix/bin/"

# entr ships source only: a few C files.
tar -xzf "$work/entr.tar.gz" -C "$work"
(cd "$work/entr-$ENTR_VERSION" && ./configure >/dev/null && make -s)
cp "$work/entr-$ENTR_VERSION/entr" "$prefix/bin/"

echo "ci-intel-tools: installed in $prefix/bin"
