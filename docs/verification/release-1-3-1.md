# 1.3.1: long documents, two names for VoiceOver, the mark of the outline

## Where the time went

The preview runs the render core without the compiler of its script engine. Measured for a document of 0.5 MB:

| Step | 1.3.0 | This build |
|---|---|---|
| Markdown library, macOS 27.3 | 133 ms | 41 ms |
| X-ray marks | 94 ms | 32 ms |
| Finding code before the formulas | 33 ms | 3 ms |
| Changes, line on top, outline, slides | 76 ms | 62 ms |
| All other steps together (cleaner, code colours, formulas, tables) | 36 ms | 35 ms |
| The core as a whole | 372 ms | 173 ms |

WebKit then draws the page, the same one in both, in 77 ms (the page of 1.1.0: 62 ms).

On macOS 27.2 the library alone took about 23 seconds. Each of its rules starts with `^`, and the engine of that system still tries such a rule at every place of the text that is left. The core now gives the library sticky copies of its rules, which try the first place only. `marked.min.js` is not changed.

## Time in the live panel

From the press of the space bar to the finished page, middle value of 5 presses, in virtual machines. Builds in one row took turns on the same machine.

| System | Document | 1.1.0 | 1.3.0 | 1.3.1 |
|---|---|---|---|---|
| macOS 27.2.1 | 0.5 MB, prose | 25.8 s (earlier check) | 22.9 to 25.1 s | 1.4 s |
| macOS 27.2.1 | 0.5 MB, tables, code and links | not measured | not measured | 2.8 s |
| macOS 27.2.1 | normal | about 1,260 ms (earlier check) | about 1,204 ms (earlier check) | 1,230 ms |
| macOS 27.3.1, round 1 | 0.5 MB, prose | 1,246 ms | 1,837 ms | 1,441 ms |
| macOS 27.3.1, round 2 | 0.5 MB, prose | 1,316 ms | 1,516 ms | 1,326 ms |
| macOS 27.3.1 | 0.5 MB, tables, code and links | 1,852 ms | 2,252 ms | 2,096 ms |
| macOS 27.3.1 | normal | 1,291 ms | 1,184 ms | 1,153 ms |

"Earlier check" is the live check of 1.3.0 on the same machine, the same day.

- The goal for 27.2 (under 3 seconds) is met. On 27.3 this build is faster than 1.3.0 and still slower than 1.1.0, by 195 and 10 ms in the two rounds. The core is level with 1.1.0 (139 ms against 129), so what is left is outside of it: the page of 1.3 has more to draw.

## The page stays the same

Every field `SD.render` returns (body, css, controls, line on top, height, memory), this build against 1.3.0, for the documents of the repo and the fixtures of the live check, a first and a later opening, with every setting on, off and turned over one by one:

```
Command: node same.js <core of 1.3.0> <this core> <191 documents>      (in three parts)
Exit: 0
Output:
64 documents, 2432 renders, 0 differences; errors 0 0
64 documents, 2432 renders, 0 differences; errors 0 0
63 documents, 2298 renders, 0 differences; errors 0 0
Verdict: PASS
```

The same in JavaScriptCore with the compiler off, one fingerprint over all pages:

```
Command: jsc --useJIT=false hash.js -- <core> <156 documents>
Exit: 0
Output:
1.3.0       156 documents siadd0g9gj errors 0
this build  156 documents siadd0g9gj errors 0
Verdict: PASS
```

`test-speed.js` keeps this for later changes of the rules, and `test-sanitize.js` has a new part: the passes that look for one kind of tag, or for the nearest `<`, are right only while the cleaner leaves no `<`, `>` or quote in a value.

```
Command: node integrations/safari/quick-look/test-speed.js
Exit: 0
Output:
  ok   all 84 rules that start with ^ look at the first place only
  ok   152 documents of the repo: the same page
  ok   6000 texts of random pieces: the same page
Verdict: PASS
```

## Negative controls

The rules of the library left as they are:

```
Command: node integrations/safari/quick-look/test-speed.js
Exit: 1
Output:
  FAIL all 84 rules that start with ^ look at the first place only
Verdict: RED, as expected
```

The quick look at plain text without its check for a mail address:

```
Command: node integrations/safari/quick-look/test-speed.js
Exit: 1
Output:
  FAIL 6000 texts of random pieces: the same page
       481 differ, the first: ".ftp::to a_b@example.com\\ &\\"
Verdict: RED, as expected
```

The cleaner without its escape of `<` and `>` in a value:

```
Command: node integrations/safari/quick-look/test-sanitize.js
Exit: 1
Output:
  FAIL: attributes with these characters, comments and broken tags
  FAIL: 20000 texts of random pieces
Verdict: RED, as expected
```

## Seen in the live panel

The two faults of 1.3.0 that `main` had already repaired (`picture-box-heading-links.md`), now in the real Finder panel on macOS 27.2.1:

| A box right after a picture | After a click on `[Go to the way back](#way-back)` |
|---|---|
| ![boxes as clear as anywhere else](release-1-3-1/box-after-picture.png) | ![the page stands at the heading](release-1-3-1/link-to-heading.png) |

## The outline of the browser page

A page that opens at the kept place passes headings without showing them, and the old code heard only about headings that came into view. It now reads the page: the part in view is the one of the last heading above a quarter of the window. The place is kept 40 points below the heading "Tormes", then the page loads again (WebKit, macOS 27.3.1):

```
Command: ./wk <page> 1400 900 light <steps>
Exit: 0
Output:
1.3.0       Before we go | read: Tormes | y 2374
this build  Tormes | read: Tormes | y 2374
Verdict: PASS
```

| Before | After |
|---|---|
| ![the first part is marked](release-1-3-1/outline-before.png) | ![the part in view is marked](release-1-3-1/outline-kept-place.png) |

## VoiceOver names

What the accessibility tree of the Settings window says about the two pairs of arrows, macOS 27.2.1:

```
Command: ax Spacedown dump 30 | grep Incr
Exit: 0
Output:
AXIncrementor Text size / 18
AXIncrementor Words in a long sentence / 25
Verdict: PASS
```

In 1.3.0 the first one had no name.

## Documents without room for their text

The review found it: in 1.3.0 the guess of the window height never ended when lists or quotes left no room for the text. 39 bytes were enough: 19 times a quote mark and a space, then one letter. The same fault stood in the count for long lines of code: at a text size of 32, a list of two levels with one long indented line of code. Both now count with a width of at least one.

In the live panel on macOS 27.2.1, one press on the file of 39 bytes:

| 1.3.0, 15 seconds after the press | This build, 2 seconds after the press |
|---|---|
| ![a spinner](release-1-3-1/deep-quotes-before.png) | ![the page](release-1-3-1/deep-quotes-after.png) |

With 1.3.0 the extension used a whole processor all the time, and a short note opened next showed the same spinner.

The second fault was a pattern that could read a space between two quote marks in two ways: a line with 28 marks took seconds, and each more mark twice as long. The new form gives the same answers as the one of 1.3.0 on 60,000 random lines.

```
Command: node integrations/safari/quick-look/test-opening.js; node integrations/safari/quick-look/test-speed.js; node integrations/safari/quick-look/test-sanitize.js
Exit: 0
Output:
opening: PASS
test-speed: all passed
sanitize: PASS
Verdict: PASS
```

The negative control is the code of the first head of this pull request. Each page has a time limit, so the run ends:

```
Command: node integrations/safari/quick-look/test-opening.js; node integrations/safari/quick-look/test-speed.js
Exit: 1
Output:
  FAIL: 19 quotes and a letter, 39 bytes, text size as it comes
  FAIL: lists to 40 levels, text size as it comes
  FAIL: long code in a list of level 2, text size 32
  FAIL many quote marks in a line end in time, 1 of 4
Verdict: RED, as expected (54 and 5 checks, four of them shown)
```

Every other page stays as it was, against 1.3.0 again:

```
Command: node same.js <core of 1.3.0> <this core> <193 documents>      (in three parts)
Exit: 0
Output:
65 documents, 2470 renders, 0 differences; errors 0 0
65 documents, 2470 renders, 0 differences; errors 0 0
63 documents, 2298 renders, 0 differences; errors 0 0
Verdict: PASS
```
