#!/usr/bin/env python3
"""make.py: cuts the four iA Writer fonts into the parts the web page loads. Run it only when a font
in assets/fonts/ia changes; the build itself reads the finished parts and needs no Python.

  uv run --with fonttools==4.60.1 --with brotli==1.1.0 web/fonts/make.py

A part of a font is a changed version of it. The license (SIL OFL 1.1) keeps the name "iA Writer"
for the original, so the parts are called Spacedown Quattro and Spacedown Mono.
"""
import json
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

HERE = Path(__file__).resolve().parent
SOURCE = HERE.parent.parent / "assets/fonts/ia"
LATIN = "U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+02C6,U+02DA,U+02DC,U+2000-200A,U+2010-2011,U+2013-2014,U+2018-201A,U+201C-201E,U+2022,U+2026,U+2032-2033,U+2039-203A,U+20AC,U+2122,U+2190-2193,U+2212,U+2215,U+FFFD"
VIETNAMESE = "U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303,U+0309,U+0323,U+1EA0-1EF9,U+20AB"
FONTS = {
    "quattro": ("iAWriterQuattroV", "Spacedown Quattro"),
    "quattro-italic": ("iAWriterQuattroV-Italic", "Spacedown Quattro"),
    "mono": ("iAWriterMonoV", "Spacedown Mono"),
    "mono-italic": ("iAWriterMonoV-Italic", "Spacedown Mono"),
}


def points(ranges):
    ends = [part[2:].split("-") for part in ranges.split(",")]
    return {c for e in ends for c in range(int(e[0], 16), int(e[-1], 16) + 1)}


def ranges(codes):
    runs = []
    for c in sorted(codes):
        if runs and runs[-1][1] == c - 1:
            runs[-1][1] = c
        else:
            runs.append([c, c])
    return ",".join(f"U+{a:04X}" if a == b else f"U+{a:04X}-{b:04X}" for a, b in runs)


def rename(font, family):
    for record in font["name"].names:
        if record.nameID in (1, 3, 4, 6, 16, 25):
            text = family.replace(" ", "") if record.nameID in (3, 6, 25) else family
            record.string = text


rest_of_all = set()
for name, (file, family) in FONTS.items():
    have = set(TTFont(SOURCE / f"{file}.ttf").getBestCmap())
    missing = points(VIETNAMESE) - have
    assert not missing, f"{name} has no {ranges(missing)}"
    rest = have - points(LATIN) - points(VIETNAMESE)
    rest_of_all |= rest
    for part, codes in (("latin", points(LATIN)), ("vi", points(VIETNAMESE)), ("ext", rest)):
        options = subset.Options()
        options.flavor = "woff2"
        options.layout_features = ["*"]
        font = subset.load_font(SOURCE / f"{file}.ttf", options)
        subsetter = subset.Subsetter(options)
        subsetter.populate(unicodes=codes)
        subsetter.subset(font)
        rename(font, family)
        subset.save_font(font, HERE / f"{name}-{part}.woff2", options)
(HERE / "ranges.json").write_text(
    json.dumps({"latin": LATIN, "vi": VIETNAMESE, "ext": ranges(rest_of_all)}, indent=1) + "\n"
)
