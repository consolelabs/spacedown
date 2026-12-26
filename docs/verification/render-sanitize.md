# Proof of Done, render-sanitize

The data-based Quick Look panel runs inline scripts from the preview HTML and does not enforce the page CSP (found in the release 1 live checks on macOS 27.2.1; Safari enforces the same CSP on the same page). marked passes raw HTML through, so a Markdown file could run script on spacebar. The CLI page (no CSP, opened in the default browser) and the MCP render, which calls the CLI, had the same hole. This change sanitizes document HTML at render time in the shared core (`ql-render.js`), independent of any CSP: a DOM-free tokenizer plus a strict allowlist that re-serializes every kept tag, exposed as `SD.sanitize`. The CLI also runs footnote text through it, because footnotes skip `SD.render`.

## Exploit matrix (before the fix, main at 7fb97df)

Static: what the core emitted for each payload (`node` over `SD.render`). Live: the probe below, in the Finder spacebar panel and the `qlmanage -p` panel on the VM, release build CDHash `c964214a...`.

| Input | Path through the core | Core output before | Ran live in the panel |
|---|---|---|---|
| `<script>` block, inline, in a callout body, in a table cell | marked raw HTML (block and inline) | kept | yes (R1, R2) |
| `on*` attributes: `img onerror`, `svg onload`, `details ontoggle`, `input autofocus onfocus`, in callouts and table cells | marked raw HTML | kept | yes (R3, R4, R5, R13, R14, R15) |
| `<svg><script>` | marked raw HTML | kept | yes (R9) |
| `<iframe src="javascript:...">` | marked raw HTML | kept | yes (R7) |
| `<!--><img onerror>` comment break-out | marked raw HTML | kept | yes (R12) |
| `<iframe srcdoc>` writing to the parent | marked raw HTML | kept | no visible effect (R6) |
| `<object data="data:text/html,...">` | marked raw HTML | kept | no visible effect (R8) |
| `<meta http-equiv=refresh content="0;url=javascript:...">` | marked raw HTML | kept | no (R10) |
| `<noscript><p title="</noscript><img onerror>">` | marked raw HTML | kept | no (R11, scripting on makes noscript raw text) |
| `javascript:` / `data:text/html` in Markdown links, images, autolinks, reference links, raw `<a href>`, entity-encoded schemes | marked link and image renderer, raw HTML | kept | needs a click; not exercised live |
| `<base>`, `<form action>`, `<style>`, `<link>`, `<template>`, MathML `href`, SVG `animate`, `style="url(...)"` | marked raw HTML | kept | not exercised live |
| A fence line inside a frontmatter block that falls back to a yaml fence, closing it early | second `marked.parse` in `splitFrontmatter`, joined after the body pass | kept | not exercised live |
| Frontmatter values, a plain frontmatter fallback fence, callout title, wikilinks, fenced code (highlight.js), KaTeX `\href` / `\url` / `\htmlData` / `\includegraphics` | core escapes them; KaTeX `trust` is off | escaped | no |
| CLI footnote text (`[^1]: <img onerror>`) | `marked.parseInline` in `sd-cli-render.js`, outside `SD.render` | kept | CLI page only |

![Finder panel before: R1 R2 R9 R5 R7 R3 R12 R14 R15 R4 R13 ran](render-sanitize/finder-panel-before.png)

## What the sanitizer keeps

Placement: on both `marked.parse` outputs (the body, and the yaml-fence fallback for odd frontmatter),  before highlight.js, the KaTeX swap-back, callouts, table classes and plug-in transforms, so trusted markup never needs to pass the allowlist. Rules:

- Elements: text structure only (`p`, headings, lists, tables, `a`, `img`, `code`, `pre`, `blockquote`, `details`, `summary`, `kbd`, `sub`, `sup`, `mark`, `abbr`, `div`, `span`, `section` and similar). `input` only as `type=checkbox` (task lists).
- Attributes: `class`, `id`, `title`, `lang`, `dir`, `role`, `aria-*`, plus per-element ones (`href`, `src`, `alt`, `width`, `height`, `align`, `colspan`, `rowspan`, `start`, `open`, `checked`, `disabled`). No `on*`, no `style`, no `srcdoc`, no `name` except on `a`.
- URLs: checked after entity decoding and after dropping ASCII whitespace and controls. `href`: no scheme, `http`, `https`, `mailto`, `tel`. `src`: no scheme, `http`, `https`, `data:image/(png|jpeg|gif|webp|avif|bmp|svg+xml)`.
- Dropped with their content: `script`, `style`, `iframe`, `noscript`, `textarea`, `title`, `xmp`, `noembed`, `noframes`, `plaintext`. Dropped, content kept: every other element not on the list (`svg`, `math`, `object`, `form`, `template`, ...). Comments, `<!...>` and `<?...>` are dropped.
- Output is rebuilt: each kept tag from its name and allowed attributes, values double-quoted and escaped; text keeps no raw `<` or `>`. An attribute whose decoded value holds a core placeholder (`SD...ENDSD`) is dropped, so KaTeX markup is never swapped into an attribute. A named entity the sanitizer does not decode stays an entity in text attributes and is escaped in `href` and `src`.

Apple offers no switch to turn scripts off in a data-based reply: `QLPreviewReply` in the macOS 27.2 SDK header has `data`, `contentType`, `stringEncoding`, `attachments` and `title`, nothing about JavaScript. The supported route is a view-based preview with its own `WKWebView` and `WKWebpagePreferences.allowsContentJavaScript = false`, an architecture change left to a maintainer.

No third-party code: DOMPurify needs a DOM, and the core runs in JavaScriptCore and osascript without one, so `THIRD_PARTY_NOTICES.md` is unchanged.

## Green run

```
Command: node integrations/safari/quick-look/test-sanitize.js --cli bin/spacedown <tmpdir>
Exit: 0
Output: sanitize: payload matrix   (one ok per payload row: 58 rows)
        sanitize: detector control
          ok: detector flags raw marked output
        sanitize: specific shapes  (3 ok)
        sanitize: legitimate markup kept  (13 ok)
        sanitize: payload matrix through the CLI page  (58 ok, every row through bin/spacedown)
        sanitize: PASS
Verdict: PASS
```

```
Command: /bin/bash tests/smoke.sh
Exit: 0
Output: [39f] render-time sanitizer
          ok: sanitize payload matrix passes (core and CLI page)
          ok: osascript core strips script, handler and javascript: URL
          ok: CLI page carries no document script, body and footnotes
        smoke: all 195 passed
Verdict: PASS
```

```
Command: bash tests/katex-one-test.sh; bash tests/size-budget-test.sh; node tests/hljs-bundle-test.js
Exit: 0, 0, 0
Output: katex-one-test: 9 passed, 0 failed
        size-budget-test: 5 passed, 0 failed
        hljs-bundle-test: all passed
Verdict: PASS
```

```
Command: spacedown mcp, tools/call render with a hostile text (script block, img onerror, javascript: link, footnote img onerror)
Exit: isError=false
Output: SDPWN= occurrences in page: 0
        img y kept without handler: true
Verdict: PASS (the MCP render goes through the CLI and the core)
```

### Live panel, after

```
Command: SIGN_ID="Developer ID Application: ..." NO_INSTALL=1 bash integrations/build-safari.sh --with-safari
Exit: 0
Output: .../Build/Products/Release/Spacedown.app   SpacedownQL.appex CDHash=3edafa32b16b0fb5ef90e1c062f783e290e496a1
Command: (VM) pluginkit -mAvvv -i dfoundation.spacedown.quicklook, right before and right after the capture
Output: Path = /Applications/Spacedown.app/Contents/PlugIns/SpacedownQL.appex   (both times)
        CDHash=3edafa32b16b0fb5ef90e1c062f783e290e496a1
Command: (VM) open -R sd-probe.md, then space in Finder
Output: STATUS (rows that ran):   (nothing appended)
Verdict: PASS, no probe row ran in the Finder spacebar panel
```

![Finder panel after: the status line stays empty](render-sanitize/finder-panel-after.png)

An earlier build of this branch (CDHash `902f39ee...`, before the frontmatter-fallback and placeholder fixes below) in the `qlmanage -p` panel, path and CDHash checked the same way: the status line stays empty, and the autofocus input, the iframes and the object are gone.

![qlmanage panel after](render-sanitize/qlmanage-panel-after.png)

## Negative control

```
Command: node integrations/safari/quick-look/test-sanitize.js
Exit: 0 (green before the mutation)
Mutation: ql-render.js replaced with main's copy (git show origin/main:integrations/safari/quick-look/Resources/ql-render.js)
Exit: 1 (under the mutation)
Output: 44 payload rows FAIL (raw <script> block, inline <script>, img onerror, ...); then TypeError: ctx.SD.sanitize is not a function
Restore: the fixed ql-render.js copied back
Exit: 0 (sanitize: PASS)
Verdict: RED, as expected
```

```
Command: /bin/bash tests/smoke.sh --only quicklook
Exit: 0 (green before the mutation)
Mutation: sd-cli-render.js footnotes: SD.sanitize(marked.parseInline(...)) back to marked.parseInline(...)
Exit: 1 (under the mutation)
Output: FAIL: CLI page kept a document script (grep SDPWN= .../hostile.html)
        smoke: 7 passed, 1 FAILED
Restore: the SD.sanitize call put back
Exit: 0 (smoke: all 8 passed)
Verdict: RED, as expected
```

```
Command: node integrations/safari/quick-look/test-sanitize.js --cli bin/spacedown <tmpdir>, in an export of main (git archive origin/main) with only this test file copied in
Exit: 1
Output: 47 core-mode checks FAIL; 42 of 58 rows FAIL through the CLI page (raw <script> block, inline <script>, <script> inside a callout body, ...)
Verdict: RED, as expected: the CLI-page detector catches the unfixed page
```

```
Command: node integrations/safari/quick-look/test-sanitize.js, with ql-render.js from this branch's first commit (e789d93)
Exit: 1
Output: FAIL: fence closed inside a frontmatter fallback
        FAIL: entity-encoded placeholder in an attribute
        FAIL: nested placeholder in an attribute
        FAIL: an entity the sanitizer does not decode stays an entity in a text attribute
        sanitize: FAIL (4)
Verdict: RED, as expected: the rows added in review catch the first cut
```

The live control is the before screenshot above: the same probe on the unfixed build listed the rows that ran.

## Reproduce

1. `node integrations/safari/quick-look/test-sanitize.js` and `bash tests/smoke.sh --only quicklook`.
2. Build with `NO_INSTALL=1 bash integrations/build-safari.sh` (a Developer ID `SIGN_ID` for a test Mac), install it on a test Mac or VM, `qlmanage -r; qlmanage -r cache`.
3. Preview the probe below with space in Finder: the status line must stay empty. On a build without this change it lists the rows that ran.

Probe (`sd-probe.md`, never committed as a fixture file):

```markdown
<div id="st">STATUS (rows that ran):</div>

<script>document.getElementById('st').append(' R1')</script>

Inline <script>document.getElementById('st').append(' R2')</script> script.

<img src="nope-r3.png" onerror="document.getElementById('st').append(' R3')">

<svg onload="document.getElementById('st').append(' R4')" width="1" height="1"></svg>

<details open ontoggle="document.getElementById('st').append(' R5')"><summary>R5 details</summary>x</details>

<iframe srcdoc="<script>parent.document.getElementById('st').append(' R6')</script>" width="10" height="10"></iframe>

<iframe src="javascript:parent.document.getElementById('st').append(' R7')" width="10" height="10"></iframe>

<object data="data:text/html,<script>document.write('R8 RAN')</script>" width="120" height="30"></object>

<svg width="1" height="1"><script>document.getElementById('st').append(' R9')</script></svg>

<noscript><p title="</noscript><img src=nope-r11.png onerror=document.getElementById('st').append(' R11')>"></noscript>

<!--><img src=nope-r12.png onerror="document.getElementById('st').append(' R12')">-->

<input autofocus onfocus="document.getElementById('st').append(' R13')">

> [!note] Callout
> body <img src=nope-r14.png onerror="document.getElementById('st').append(' R14')">

| a | b |
|---|---|
| <img src=nope-r15.png onerror="document.getElementById('st').append(' R15')"> | c |

<meta http-equiv="refresh" content="0;url=javascript:document.getElementById('st').append(' R10')">
```

## Not verified

- Click-only vectors (`javascript:` links) were not clicked live; the matrix test asserts no such URL survives.
- Other docs that still say the panel runs no scripts (`docs/decisions/0001-agpl-and-paid-feature-gate.md`, a dated record, and the `xray.js` header comment) were left as written.

## Review round: passes that run after the sanitizer

A review of the branch found that the sanitizer held but a later pass did not: local image embedding in the CLI page matched `src=` written inside another attribute's text, and the quote it wrote there turned the rest of that text into attributes. It also found unescaped file names in the folder index page and allowlist tables that found the word `constructor`. Changes:

- `embedImages` (`assets/sd-cli-render.js`) and `inlineLocalImages` (the Quick Look provider) match a tag only in the shape the sanitizer writes and touch only the real `src`. They decode the value before they use it as a path, so a file name with `&` or `'` is found; the CLI escapes the value it puts back.
- `sanAttrEsc` also escapes `'` as `&#39;`, a second layer.
- The frontmatter line breaks for `(1) (2)` runs change text only, never a tag.
- The folder index escapes file and folder names; so does the title of the `docx` fallback page.
- The allowlist tables have no prototype.

### Places checked for the same mistake

| Code that runs after the sanitizer | Result |
|---|---|
| CLI `embedImages` | fixed |
| CLI `frontmatterExtras` | fixed: it could put a `<br>` inside an attribute value; no script ran |
| Quick Look `inlineLocalImages` (Swift) | tightened: the old pattern could not add an attribute, but it missed the real `src` in some tags and names with `&` |
| `docx` fallback: `absTarget` path, page title | fixed: both went in unescaped; `textutil` reads that page, no browser does |
| CLI `wrapCode`, `tableAttrs`, `blankRows`, `calloutBreak`, `headingIds`, `tocNav`, task list class | no change: they match double-quoted text or bare tags, which an escaped value cannot hold |
| Core: highlight.js, KaTeX swap-back, `calloutHTML`, `tightColumns`, task list class | no change: same reason; a placeholder in an attribute is dropped by the sanitizer |
| Plug-ins `xray.js`, `boxdraw.js`, `present.js` | no change: they wrap text nodes or whole blocks and copy tags as they are |
| `assets/sd-mcp.js` | no change: it calls the CLI and returns JSON, it edits no HTML |
| `preview-skin.sh`, `scripts/qlwrap.js`, `render-file.js` | no change: they place the body as it is |
| Page scripts (`reading-chrome-foot.html`, `skim-surprise.html`, live reload) | no change: `innerHTML` takes only the built-in icons, document text goes in as `textContent` |
| Safari drop page (`dropzone.js`) | no change: it already escapes the file name |

### Green run

```
Command: node integrations/safari/quick-look/test-sanitize.js --cli bin/spacedown <tmpdir>
Exit: 0
Output: sanitize: payload matrix                         (58 ok)
        sanitize: specific shapes                        (6 ok, 3 new)
        sanitize: payload matrix through the CLI page    (58 ok)
        sanitize: local images beside the document       (22 ok, new: a real SVG beside the document)
        sanitize: folder index page                      (2 ok, new)
        sanitize: PASS
Verdict: PASS
```

```
Command: NO_INSTALL=1 bash integrations/build-safari.sh
Exit: 0
Output: .../Build/Products/Release/Spacedown.app
Verdict: PASS (built, not installed)
```

```
Command: bash scripts/check.sh
Exit: 0
Output: ok    smoke suite (/bin/bash tests/smoke.sh) (smoke: all 195 passed)
        check: 0 failed
Verdict: PASS (run on the code commit; only this file changed after it)
```

The Swift function, cut from the source file, compiled alone with `swiftc` and run on the core's output for three images beside a real SVG: the `src=` text in an `alt` stays text, the real `src` is embedded, and so is a file named `it's a & b.svg`. The function of the previous commit embeds neither of the last two.

```
Command: the review's own scripts on this tree: 97 pages opened in a headless browser; 3,000 random documents through the CLI renderer, parsed by the browser
Output: fixed cases 97 RAN 0      (one page, an image in a heading, gives no result in that harness; the test above covers it)
        rendered 3000 errors 0; audited 3000 flagged 0
Verdict: PASS
```

### Negative control

Each row is the same test command in an export of this commit with one part put back.

| Put back | Exit | Red checks |
|---|---|---|
| the renderer and the core of the previous commit | 1 | 20: 15 local image rows with a handler or a lost value, the frontmatter table row, the apostrophe, `<constructor>`, two embedding checks |
| the renderer only (the apostrophe escape stays) | 1 | 3: the frontmatter table row and two embedding checks; no handler, so the second layer holds alone |
| the apostrophe escape only | 1 | 1: the apostrophe check; the image rows stay green, so the first layer holds alone |
| `html_escape` returns its input | 1 | 2: both folder index checks |
| tables as plain objects | 1 | 2: `<constructor>` in prose, an attribute named `constructor` |

Verdict: RED, as expected. With this commit as it is: exit 0.

Not verified in this round: the live Quick Look panel with this build.

## Second round: the panel asks no other machine for anything

A live check on macOS 27.2.1 with a listener on another machine found that the panel loads a picture with a web address, so the sender of a document can learn when it is opened. The sanitizer had closed the other ways (poster, source set, style sheet, background). The provider now takes every picture that is not local or `data:` out of the page and puts its address there as small text (`withoutWebPictures`). It reads the `src` the sanitizer wrote, as bytes and as the URL parser reads it. A scheme the sanitizer does not know never reaches this step: its `src` is already gone, so no address is shown for it. The CLI page still loads web pictures.

![A local picture shows, web pictures stand there as their address](render-sanitize/web-picture-as-text.png)

(Headless Chromium on the page of the compiled provider, not the live panel.)

### Green run

```
Command: node integrations/safari/quick-look/test-panel-network.js
Exit: 0
Output: panel network: controls
          ok: without the provider's step the browser asks for all 32 picture rows, and for no other
          ok: without the cleaner the browser asks for all 18 other rows
        panel network: the page of the panel, its policy taken out
          ok: the browser asks nobody for any of the 57 rows
          ok: the same when the place of the document is not known
        panel network: what the reader sees   (6 ok)
        panel network: PASS
Verdict: PASS
```

```
Command: bash scripts/check.sh
Exit: 0
Output: ok    smoke suite (/bin/bash tests/smoke.sh) (smoke: all 196 passed)
        check: 0 failed
Command: NO_INSTALL=1 bash integrations/build-safari.sh
Exit: 0
Output: .../Build/Products/Release/Spacedown.app
Verdict: PASS (built, not installed)
```

### Negative control

The same test in an export of this change with one part broken.

| Broken part | Exit | Red checks |
|---|---|---|
| the call to `withoutWebPictures` taken out | 1 | 5: the browser asks for all 32 picture rows, with and without a document place; no address as text |
| the address test reduced to "starts with http" | 1 | 4: 13 rows are asked for (two slashes, upper case, entities, spaces, tabs, backslashes, a joining character) |

Verdict: RED, as expected. With this change as it is: exit 0.

Not verified in this round: the live panel with a listener on macOS 27.2.1. The test uses Chromium; the panel is WebKit.
