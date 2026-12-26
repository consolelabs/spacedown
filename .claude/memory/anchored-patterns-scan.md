---
name: anchored-patterns-scan
description: The preview's script engine has no compiler, and before macOS 27.3 a pattern that starts with ^ still walks through the whole text. Use a sticky pattern on long text and measure with the compiler off.
---

A pattern like `/^#+ /` run on the rest of a long document takes time for every letter that follows, when it does not match, in the JavaScriptCore of macOS 27.2 and before. One library with 84 such rules took 23 seconds for 0.5 MB. Node and a browser hide it: they compile patterns.

**Why:** the Quick Look extension may not compile scripts, so patterns and loops run in the interpreter.

**How to apply:** on text that can be long, use the `y` flag with `lastIndex`, or `indexOf` before a pattern (a search for a fixed text costs almost nothing, a pattern about 5 ms for each pass over 0.5 MB). Measure with `/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc --useJIT=false`, on macOS 27.2 too. `test-speed.js` holds the rules of the library to it.
