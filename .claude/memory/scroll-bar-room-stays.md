---
name: scroll-bar-room-stays
description: The room of scrollbar-gutter stays when the bar is hidden, and Chrome leaves it out of 100vw. Run the browser tests with the scroll bar set to Always too.
---

`scrollbar-gutter: stable both-edges` keeps room on both sides when the Mac always shows scroll bars, also in a browser started with `--hide-scrollbars`. Chrome then counts `100vw` and fixed boxes without that room, WebKit counts `100vw` with it. A media query counts it in both.

**Why:** the browser tests were green with "Show scroll bars: When scrolling" and red with "Always". One of the red checks was a real fault: dots over a line of text just above a width limit.

**How to apply:** after a change to the page or its style sheet, run `web/test/browser-test.js` and `test-changes.js` in the test machine twice, with `defaults write -g AppleShowScrollBars` set to `WhenScrolling` and to `Always`. In a check, measure from the box of `<html>`, not from `innerWidth`.
