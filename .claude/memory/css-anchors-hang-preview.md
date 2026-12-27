---
name: css-anchors-hang-preview
description: CSS anchor positioning with position-try-fallbacks can hang the Quick Look preview for good on macOS 27.3.1; place boxes with plain absolute positioning.
---

A small box on hover, placed with `anchor-name`, `position-area` and `position-try-fallbacks`, worked at every edge on macOS 27.2.1. On 27.3.1 pointing at one word near the lower right corner sent WebKit into an endless layout loop: the page process at 100 % for minutes, and the preview dead.

**Why:** the page has no script that could loop, so CSS looks safe. It is not: WebKit tries the positions during layout, and one build of it never settles.

**How to apply:** no CSS anchors in what the preview shows. Use `position: absolute` with `left: 0; right: 0; margin: auto` and a static top, as in `abbr.js`. Test a new layout feature on both macOS versions, at the corners of a small window, and look at the CPU of the page process, not only at the picture: a frozen picture looks like a good one.
