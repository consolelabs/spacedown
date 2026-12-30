# Release 1 contract

Node 0 of release 1. The seven feature nodes code against this file only. A change to a frozen file goes through a contract PR first, never inside a feature PR.

## Read this first: build nothing on page scripts in the Finder panel

The Quick Look extension is data-based (`QLIsDataBasedPreview`). It hands Quick Look an HTML string. A live check on macOS 27.2.1 found that the panel runs inline scripts and does not enforce the page CSP (`default-src 'none'`), which Safari does enforce on the same page. So:

- Document HTML never reaches a page as written. `ql-render.js` sanitizes marked's output at render time with a strict allowlist (`SD.sanitize`): no script, style, iframe, object, embed, form, meta, base, svg or math from the document, no `on*` attribute, and `href`/`src` only with no scheme or `http`, `https`, `mailto`, `tel` (plus `data:image/` for `src`). KaTeX, highlight.js, frontmatter, callouts and plug-in output are added after it. A host that adds document HTML outside `SD.render` (the CLI's footnotes) calls `SD.sanitize` on it. Code that changes tags after the sanitizer (local image embedding in the CLI and in the panel) matches only the shape it writes: a space, the name, a double-quoted value, repeated, with `&`, `"`, `'`, `<` and `>` escaped in the value.
- The names of our controls are ours alone. `SD.sanitize` drops an `id` or `class` that starts with `sd-`, the id `TOC` on the CLI surface (its page has an outline with that id) and the classes of KaTeX, so a document cannot write a second switch, a false mark or a false box. `sd-scroll` and `sd-eq` on a `div` and `sd-data` on a `table` pass: the CLI writes them into the Markdown. A new control takes a name with `sd-`; page scripts look a thing up by more than its id when a heading could have it (`script#sd-src`).
- The Quick Look page asks no other machine for anything. The core draws a box in the place of a web picture (`page.pictures`, state `web`), and the provider takes out every picture that is still not local or `data:` (`withoutWebPictures`), because the panel does not hold to the page CSP; `test-panel-network.js` checks it with a listener. The CLI page keeps web pictures.
- Apple offers no switch to turn scripts off in a data-based reply (`QLPreviewReply` in the macOS 27.2 SDK has data, content type, encoding, attachments and title only). The supported way is a view-based preview with its own `WKWebView` and `allowsContentJavaScript = false`, an architecture change and a human call.
- Page-time hooks still count as not running in the Finder panel: keys go to Finder there, and the feature must work without them.

| Hook kind | Where it runs |
|---|---|
| Render time (`transform`, `css`, `controls`, `toolbar`) | everywhere: the appex (JavaScriptCore), node tests, the CLI (`osascript -l JavaScript`) |
| Page time (`init`, `key`, `print`, `reset`) | only in a page that runs scripts and calls `SD.boot`. The Finder panel does not run them. The CLI page can, once C1 wires it. |

Consequences:

- Q3 X-ray works in the panel with no JS. Mark the text at render time (`transform`). Toggle with a CSS checkbox: `controls` emits `<input type="checkbox" id="sd-xray" class="sd-switch" aria-label="X-ray">` as a body-level sibling before the content (the class hides it for the eye only, so the keyboard and VoiceOver reach it), `toolbar` emits `<label for="sd-xray">`, and the CSS uses `#sd-xray:checked ~ * .your-mark`. The deployment target is macOS 13.0, so `:has()` is available; regex lookbehind is not (JavaScriptCore has it from macOS 13.3).
- Q4 Present needs page time: P, the arrows and Esc are key events. In the Finder panel it is blocked until the appex becomes a view-based preview with its own `WKWebView` (an architecture change, a human call). In that panel Esc also closes Quick Look. Build Q4 against `SD.boot` and test it in node and in the CLI page.

## Load order

`integrations/safari/quick-look/Resources/load-order.txt` is the only list. The appex (`MarkdownRenderer`), node (`load-core.js`) and the CLI under osascript read it.

```
marked.min.js  katex.min.js  highlight.min.js  ql-render.js  mdx.js
diagrams.js  boxdraw.js  outline.js  changes.js  reading.js  opening.js  abbr.js  bars.js
xray.js  present.js  place.js
```

The order of the plug-ins in the list is also their run order (`order`): mdx 5, diagrams 6, boxdraw 10, outline 15, changes 20, reading 30, opening 40, abbr 50, bars 60, xray 100, present 200, place 300. Outline and changes see the words of the document before reading, X-ray and Present add to them.

A new plug-in file goes into this list through a contract PR. An osascript host loads each file with `(0, eval)(text)`, in order; smoke check 39c shows how.

## Host API (`ql-render.js`, global `SD`)

| Call | Returns | Notes |
|---|---|---|
| `SD.render(src, settings)` | `{ body, css, chrome, attrs, config }`, all strings except `config` | DOM-free. `settings` is any partial object, validated by `SD.config`. |
| `SD.config(partial)` | the full settings object | defaults, plus every valid key of `partial`. Unknown keys and wrong types are dropped, ints are clamped, `0`/`1` count as booleans. Adds `surface` (`quicklook` default, `cli`, `app`, `test`). |
| `SD.sanitize(html)` | HTML string | DOM-free allowlist sanitizer for document HTML; `SD.render` already applies it to the body |
| `SD.boot(document, settings)` | `config` | page time: calls every `init`, adds one `keydown` listener, runs every `print` on `beforeprint` |
| `SD.reset(document, settings)` | none | calls every `reset` |
| `SD.register(plugin)` | `plugin` | replaces an earlier plugin with the same `id`; throws on a missing `id` |
| `SD.plugins()` / `SD.plugin(id)` | ids in run order / the plugin or `null` | |
| `SD.errors` | array of `"<id>.<hook>: <message>"` | a hook that throws is skipped, and the render goes on |
| `SD.DEFAULTS`, `SD.ENUMS`, `SD.RANGES` | the settings table below | read only |
| `mdToHtml(src, settings)` | body HTML | kept for old callers; runs the `transform` hooks |

Every host builds the page in this order:

```
<html lang="en" {attrs}>
<head> CSP, panel reset, katex.min.css, md-style.html, hljs-theme.css, ql-reading.css, ql-settings.css, <style>{css}</style> </head>
<body>{chrome}{body}</body>
```

The appex does this in `buildPreviewHTML`, and `preview-skin.sh` does the same in node. `attrs` = `data-sd-theme`, `data-sd-appearance` and `data-sd-outline`, plus `style="--ql-size:<textSize>px"`. `chrome` = every plugin's `controls`, then `<div class="sd-ql-toolbar" role="toolbar">` with every `toolbar` item; it is empty when there are no items. When a toolbar exists, `css` starts with the core toolbar CSS (fixed top right, hidden in print). In the preview the toolbar rests as three dots: the row shows while the pointer is on it, a `sd-switch` is on or has the keyboard focus. The core finds the switches by the `for="sd-..."` of the items. The reading line is an item there; on the page in the browser it is `top`, and the row stays in sight.

## Plug-in hooks

```js
SD.register({
  id: "xray",          // required, unique
  order: 100,          // lower runs first; boxdraw 10, xray 100, present 200
  // render time: DOM-free, return a string, never touch document
  transform(html, cfg) { return html; },  // full body HTML after the core passes (frontmatter table included)
  css(cfg)       { return ""; },          // CSS text; the host wraps it in <style>
  controls(cfg)  { return ""; },          // body-level HTML placed before the content (checkbox toggles)
  toolbar(cfg)   { return ""; },          // items inside the shared toolbar (labels, buttons)
  // page time: only under SD.boot
  init(doc, cfg)  {},                     // after load
  key(ev, cfg)    { return false; },      // true = handled: preventDefault, and later plugins are not asked
  print(doc, cfg) {},                     // on beforeprint: leave a printable page
  reset(doc, cfg) {}                      // back to the plain reading page
});
```

`key` never sees keys pressed with Cmd, Ctrl or Alt held, or keys typed into an input, textarea, select or editable element. The browser chrome (`assets/reading-chrome-foot.html`) already binds `s`/`S`, `[` and, in RSVP mode only, the arrows, Space, Esc, Home and End. P is free.

## Facts, places and what a plug-in gives back (release 1.3)

`SD.render(src, settings, facts)` and `SD.boot(document, settings, facts)` take a third argument, what the host knows about the document. Every field may be missing; the core cleans it, and a wrong type reads as not known. No host passes the path of the document.

| `page.facts` | Type | Preview | Page (CLI) |
|---|---|---|---|
| `surface`, `textSize` | string, int (px) | the core copies them from the settings | the same |
| `now` | ms since 1970 | time of the render | time of the render; in `init`, the clock of the page |
| `modified` | ms since 1970 or `null` | last change of the document, not of a link to it; the core never gives a time after `now`, one before 1970 is negative | the same |
| `documentId` | string | `""` | hash of the resolved path of the source, for a key in the store of the browser |
| `name` | string | file name, for the line marks | the same |
| `lines` | list of int or `null` | `null` | for each line handed to `SD.render` its line in the file, because the page puts footnotes, tables and formulas in place first |
| `bodyOnly` | bool | `false` | `true` for `--no-standalone` and `docx`: the body is used without the page and its CSS, so a plug-in adds nothing to it |
| `offline` | bool | `true` | `true` with `--offline`: a picture on the web cannot show |
| `documentOnly` | bool | `true` when the signature of the extension has the sandbox and no right for the home folder: the App Store version. It reads the document and nothing beside it, so the box of a picture says that and gives no step | `false` |
| `memory` | object or `null` | what the `memory` hook returned at an earlier opening | `null`; the page keeps its own in `init` |

Every render hook gets one more last argument, `page`. It lives for one render. `page.facts` is the table above. A plug-in passes values on under its own id. Keep nothing about a document in a file variable: one core renders many documents. All `transform` hooks run first, then `toolbar`, `css`, `controls`, `top`, `height` and `memory`.

`page.pictures(html)` asks the host about every `<img src="...">` in `html` and returns `{ "<src as written>": { state, bytes } }`. The host is asked with the decoded address (`a&b.png`), the key is the text of the attribute as written (`a&amp;b.png`). To print it, decode its entities first, then escape it once. A picture the host says nothing about is not in the object.

| State | Meaning | Page (CLI) |
|---|---|---|
| `ok` | it shows | also for a large file or another type: the page links to it |
| `missing` | no file at this place | the same |
| `web` | an address on the web | the browser loads it unless `offline` |
| `denied` | a file, but the host may not read it | the same |
| `too-large` | over 8 MB, or over 24 MB in one document; `bytes` has the size | never |
| `unsupported` | any other address or type | never for a file |

New render hooks:

| Hook | Returns | Where it goes |
|---|---|---|
| `top(cfg, page)` | HTML | above the title and the frontmatter, at body level, in `<div class="sd-top sd-aside">`; no element when every plug-in returns `""` |
| `height(html, cfg, page)` | points | the wished height of the window. The first wish counts, kept within 320 to 1040. No wish: 1040, as before |
| `memory(cfg, page)` | object or `null` | what to remember for this document. `null` writes nothing. Return it at every opening, so that the document stays among the last 500 |

- The result of `SD.render` has three more fields: `top` (string), `height` (0 for no wish) and `memory` (JSON string, `""` for nothing). The body is `{chrome}{top}{body}`; the browser page puts its own outline between `chrome` and `top`.
- Body level for an outline or a checkbox: `controls(cfg, page)`. It stands before the document and outside the sections `present.js` makes.
- `init(doc, cfg, facts)` gets the facts too, without `memory` and pictures.
- `sd-aside` marks words that Spacedown adds. The reading modes of the browser page skip them.
- The browser page still reworks the body after `SD.render` (`assets/sd-cli-render.js`) and looks for bare `<h1>` to `<h6>`, `<table>` and `<pre><code class=`. A plug-in that puts an attribute on one of these also changes that pass, which is not frozen.

Helpers:

| Call | Returns | Notes |
|---|---|---|
| `SD.headings(html)` | `{ html, headings: [{ level, id, text }] }` | puts an id on each heading. `sd-h-` plus its words, `-2`, `-3` when taken; an id of the document stays. Only this call adds ids, so with `outlineInPreview` off no heading has one |
| `SD.fingerprint(text)` | short string | the same text gives the same one. It hides nothing |
| `SD.escape(text)` | HTML | for every name, address and text you print |
| `SD.placeText(html, plain, name)` | plain text | "Copy with place": file, lines and quote for the markup of a selection. Without a mark and a name: `plain` as a quote |

The preview keeps the memory in its own caches folder (`DocumentMemory` in the provider): one file per document, named by two hashes, at most 500, never with a readable name. It finds a document by its path first, then by the file itself, so a renamed document keeps its memory. A lost or broken file is a first opening. A memory over 1 MB is not kept, and the earlier one goes with it. Nothing is read or kept for the sample of the app check, `spacedown-check-<id>.md` in the temporary folder of the app (`SpacedownSettings.isCheckSample`); a document with that name elsewhere keeps its memory. With `markChanges` off the provider deletes the folder at the next preview.

Each time the extension has drawn a preview it posts the Darwin notification `SpacedownSettings.previewDrawnNotification`, `<App Group id>.previewDrawn`. It carries no data. A Debug build has its own group id, so its own name.

### Line marks (release 1.4)

With `facts.name` the core puts each line of text in a link without an address, `<a data-l="notes.md:12">words</a>`, for "Copy with place". It is the one mark that a copy from the preview keeps when half a word is selected, so the name is in each of them. The number is the line in the file. A piece that goes over several lines, such as a formula or the words of a link, has both ends: `notes.md:12-14`. A 0 means that the line is not known.

- The core cuts the name down to the last part of a path. No folder is ever in the page.
- A link of the document gets the attribute itself. There is no mark where the line is not sure, on words beside a picture (the style of a picture asks for its neighbours), in links and blocks written as HTML, in front matter, and in documents over 200,000 characters.
- Every `transform` hook sees the marks. Without them the page is the same as before (`test-marks.js`), so a plug-in that measures text takes the tags out first.
- `a[data-l]:not([href])` has no look of its own. A rule for links on a page of ours must leave it out.

### MDX files (release 1.4)

`page.facts.mdx` is `true` for a file that ends in `.mdx`: from `facts.name`, or from the host with `mdx: true` (the page). Only then the plug-in `mdx.js` (order 5) does something.

- New render hook, `source(text, cfg, page)`: gets the Markdown without front matter, before the core reads it, and returns `{ text, lines }` or `null`. `lines[n]` is the line of the input that line `n` of `text` came from; the core uses it for the line marks. It runs before every other hook.
- Nothing of the file is run or loaded. A component is a box (`sd-mdx`), import, export and comments are not shown, expressions stay as written, and a tag without its end is shown as written.
- `mdx.js` is not part of the browser page (`RENDER_ONLY` in `assets/sd-cli-render.js`), because it has no page-time hook.
- File types: the app declares `dfoundation.spacedown.mdx` (`.mdx`) and `dfoundation.spacedown.markdown` (`.mdown`, `.mkd`) as imported types, and the extension lists both by name. A type that only conforms to Markdown goes to the preview of macOS. With iA Writer on the Mac these files are `net.ia.markdown`, also in the list.

### Diagrams (release 1.4)

`diagrams.js` (order 6) turns a `mermaid` block into a picture drawn by Pele: `<p class="sd-diagram">` with an `<img>` whose address is the SVG. In such a picture a browser runs no script, follows no link and loads nothing.

- The host gives the engine: a global `SD_ENGINE(name)` that returns the text of the script, or `null`. It is asked for `"pele"` once, at the first diagram. The app holds the script packed (`pele.lzma`, made by `build-safari.sh`), the repo as published (`pele.global.js`). It is not in `load-order.txt`.
- Paper and ink of the theme are written into the picture (`COLOURS` in the file; `test-diagrams.js` compares them with `ql-settings.css`). The browser page has the same colours. A theme with new colours changes both files. With appearance `system`, and always on the page, there is a second picture for dark in `<source>`.
- `data-sd-code` on the picture holds the code: the copy button and "Mark what changed" read it, not the picture.
- Limits: 16,384 characters and 500 arrows for one diagram, 1 MB for its picture, 1.5 seconds and 4 MB for all of a document. What is over, or cannot be drawn, stays code with one line below it (`sd-undrawn`).
- With `bodyOnly` (Word) a diagram stays code.

### One look for the preview and the browser (release 1.6)

- `ql-reading.css` holds the rules of the page, `ql-settings.css` the tokens of the eight themes and the shapes of Magazine and E-ink. The CLI page loads the same two files in every theme; `mono` keeps the fonts of the editor. `assets/*-theme.css` stay for VS Code and for `SPACEDOWN_THEME_CSS`.
- `ia` keeps its id and is Quattro, the default. `magazine` is new: the system font, with every h2 in the left margin from 760 px. `tm`, `paper`, `read` and `mono` stay valid in stored settings and in the CLI. Settings shows Quattro, Magazine and E-ink, and an older theme only to somebody who uses it.
- `test-look.js` holds the rules, one check each.
- `opening.js` repeats the numbers of these sheets to guess the height of the window. Change both.

### Air and equal sides (release 1.7)

- Two more tokens of a theme: `--ql-item`, the room above and below a list item, and `--ql-number`, the room between a list number and its text. The text keeps its edge, so `changes.js` counts the same indent. Only WebKit needs that room, and only in the iA faces (Quattro, Paper); other browsers put a space there. On paper `ol` has a fixed indent, wide enough for the numbers. `--ql-words` is gone: no theme changes the space between words.
- On a screen `html` keeps the width of a scroll bar free on both sides (`scrollbar-gutter`, before Safari 18.2 a padding). Not beside the open outline of the browser page, and not on a slide. A rule that counts from the edge of the window uses `100vw`: in WebKit it holds both strips, in Chrome neither, so there a wide table keeps its distance from the strip.
- The app has one window with the tabs General, Reading, X-ray and About, made by `SettingsWindow.swift`. `Main.storyboard` holds the menu bar only. A start by a person, Settings and Welcome to Spacedown open General, About Spacedown opens About. A click on the Dock icon brings a window that is there back as it was, else it opens General. A start for the Service makes no window.

### E-ink

- `theme` has two more values, `eink-paper` (warm paper) and `eink` (matte grey): the faces and the spacing of Quattro in ink, no colour, no shadow, nothing that moves. Dark is the same for both. The CLI (`--font-mode`) and the MCP server have them too. The tokens of each ground stand behind its own name in `ql-settings.css`, every other rule behind `[data-sd-theme^="eink"]`, which means both: no other theme may have a name that starts with `eink`.
- A callout, code, a diagram and a box that floats have one ground, `--ql-code-bg`, a step darker than the paper. `diagrams.js` repeats it, and gives the boxes of a diagram the paper.
- One token is its own: `--ql-bar`, the track of a bar in a table. The bar is a thin line below the number.
- `test-look.js` knows the sum of all rules in `ql-settings.css` that are not for E-ink. A change there on purpose changes the sum with it.
- A plug-in that brings a colour of its own under a name `--sd-*` needs its grey in the block "Every colour of the base sheet" there; `test-look.js` finds one that is missing for code, bars, new passages, explained words, the outline and X-ray.
- A quote and a callout have lines of other widths there, but their text starts at the place `changes.js` counts, 1.15em and 2px.

### Explained words and bars in tables (release 1.5)

- `abbr.js` (order 50) puts `<abbr class="sd-ab" data-sd-m="meaning">` round the first use of an abbreviation in a paragraph. The meaning comes from the document only: "Words (W)", "W (words)", `<abbr title>` or a line `*[W]: words`. Letters that do not fit the words, or two meanings: no mark. The box is drawn by CSS from the attribute. In the page the first use in a section is a stop for the Tab key.
- `bars.js` (order 60) gives a cell with a number `class="sd-bar sd-b<n>"`, n from 0 to 100, and its CSS draws the bar. No style on the cell: the page moves the styles of cells about. The space inside the cells is the same in every theme; `test-bars.js` compares it with `ql-reading.css`.
- Neither adds words, so a copy, "Mark what changed" and the reading modes see the same text. With `bodyOnly` (Word) both do nothing. Neither has a page-time hook, so `RENDER_ONLY` in `assets/sd-cli-render.js` keeps them out of the page.
- No CSS anchors (`anchor-name`, `position-area`, `position-try`) in anything the preview shows: on macOS 27.3.1 they can hang it for good.

## Settings

| Key | Type | Default | Allowed |
|---|---|---|---|
| `theme` | string | `"ia"` | `ia` `magazine` `eink-paper` `eink` `tm` `paper` `read` `mono` (the CLI `--font-mode` names) |
| `appearance` | string | `"system"` | `system` `light` `dark` |
| `textSize` | int (px) | `18` | 12 to 32 |
| `outlineDefault` | string | `"auto"` | `auto` (window width decides, as today) `open` `closed` |
| `xrayEnabled` | bool | `false` | X-ray on when a page opens |
| `xrayDashes` | bool | `true` | mark em and en dashes |
| `xrayLongSentences` | bool | `true` | mark sentences over `xraySentenceWords` |
| `xraySentenceWords` | int | `25` | 8 to 80 |
| `xrayFillers` | bool | `true` | mark words from `xrayFillerWords` |
| `xrayFillerWords` | [string] | `very, really, just, actually, basically, simply, quite, rather, somewhat, literally, obviously, clearly, of course, in order to` | entries are trimmed, and empty entries are dropped |
| `xrayTicketIds` | bool | `true` | mark ticket and spec IDs; the pattern lives in `xray.js` |

Source of truth: `SD.DEFAULTS` in `ql-render.js`. `integrations/safari/shared/SpacedownSettings.swift` mirrors it, and `test-contract.js` fails if they drift.

### Reading settings (release 1.3, two more in 1.5)

| Key | Type | Default | Meaning | Preview | Page |
|---|---|---|---|---|---|
| `topLine` | bool | `true` | reading time, last change and open tasks above the title | yes | yes |
| `outlineInPreview` | bool | `true` | a toolbar button that lists the headings | yes | no, it has its own |
| `markChanges` | bool | `true` | mark passages that are new since the last opening | yes | yes |
| `explainWords` | bool | `true` | point at an abbreviation and see what the document says it means | yes | yes |
| `wideTables` | bool | `true` | a wide table takes the whole window | yes | yes |
| `tableBars` | bool | `true` | a grey bar behind the numbers of a column | yes | yes |
| `wrapCode` | bool | `true` | long lines of code go on below | yes | yes |
| `fitWindow` | bool | `true` | the window height follows the document | yes | no |
| `resumeReading` | bool | `true` | go on where the reader stopped | no | yes |

- `SD.READING_KEYS` and `SpacedownSettings.readingKeys` list exactly these nine. "Restore defaults" for Reading removes these keys from the store and no other.
- With all nine off the body is the same bytes as without the six Reading plug-ins (`test-reading-off.js`). The one exception is around a picture: the box for a missing picture and the larger picture are always on.

### Storage and readers

- Store: the App Group defaults suite `W777S7V8TN.dfoundation.spacedown`. It uses the macOS team-prefixed form, so it needs no provisioning profile entry. Both the app and the Quick Look extension carry `com.apple.security.application-groups` with this id.
- App (A2) writes: `SpacedownSettings.store.set(value, forKey: key)`. Use the key names above.
- Extension reads: `buildPreviewHTML` passes `SpacedownSettings.stored()` (only the keys that are set) to `SD.render` on every preview, so a change shows on the next spacebar press.
- CLI reads: `scripts/sd-settings` prints the stored keys as JSON, or `{}`. C1 passes that output, plus `"surface":"cli"`, to `SD.render`. The CLI keeps no copy of the defaults. `SPACEDOWN_PREFS=<plist>` overrides the path. The script reads the plist file directly, so a write from the last few seconds can lag.
- Debug builds (`build-safari.sh` with `CONFIG=Debug`) use the group `W777S7V8TN.dfoundation.spacedown.dev`, so a test build never reads or writes the installed release's settings. `scripts/sd-settings` reads the release group.
- Adhoc builds (`build-safari.sh` with no `SIGN_ID`) have no team, so the group is not granted. The extension then reads its own empty defaults and renders with the defaults. A2 can test end to end only with a Developer ID or Apple Distribution build.

## File ownership

Paths are relative to `integrations/safari/quick-look/` (QL), `integrations/safari/SpacedownDrop/SpacedownDrop/` (APP) or the repo root.

| Node | Owns (edit freely) | Smoke sections to run |
|---|---|---|
| Q1 box diagrams + fonts | QL `Resources/boxdraw.js`, QL `test-boxdraw.js`, `scripts/build-ql-skin`, `scripts/ia-fontface-css`, `assets/fonts/ia/**` | `quicklook,fonts,render` |
| T1 size trim | QL `Resources/highlight.min.js` (plus any script that builds it), `integrations/build-safari.sh`, `scripts/release.sh`, `integrations/safari/make-appicon.swift`, APP `Assets.xcassets/AppIcon.appiconset/**` | `quicklook,render,bundle,notary,katex` |
| C1 CLI on the QL core | `bin/spacedown` (HTML path), `scripts/bundle-cli`, new CLI-side files under `scripts/` or `assets/` | full suite |
| Q3 X-ray | QL `Resources/xray.js`, QL `test-xray.js` | `xray,quicklook` |
| Q4 Present | QL `Resources/present.js`, QL `test-present.js` | `present,quicklook` |
| Outline in the preview | QL `Resources/outline.js`, QL `test-outline.js` | `quicklook` |
| What changed | QL `Resources/changes.js`, QL `test-changes.js` | `quicklook,reading` |
| Reading: line on top, missing and larger pictures, tables, wrapped code, copy button | QL `Resources/reading.js`, QL `test-reading.js`, QL `test-reading-off.js` | full suite |
| Opening: window height, go on reading | QL `Resources/opening.js`, QL `test-opening.js` | `quicklook,reading` |
| Explained words | QL `Resources/abbr.js`, QL `test-abbr.js` | `quicklook` |
| Bars in tables | QL `Resources/bars.js`, QL `test-bars.js` | `quicklook` |
| A2 The window of the app | APP `SettingsWindow.swift`, QL `Resources/ql-settings.css` | `quicklook,bundle`, plus a build |
| A1 + A1b the sample and the help sheet | APP `PreviewHelp.swift`, APP `Resources/Sample.md` | `quicklook,bundle`, plus a build |

The smoke suite runs a `test-<plug-in>.js` of the six Reading plug-ins as soon as the file exists.

Build check for any Swift or bundle change: `NO_INSTALL=1 bash integrations/build-safari.sh`. It runs headless, leaves the installed app alone and prints the built app path.

Each app node gets one Swift file, already in the Xcode project. Keep new types in that file: a second file means a `project.pbxproj` edit, which is frozen. `AppDelegate.applicationDidFinishLaunching` calls `SettingsWindow.start()`, or `PlaceService.startedForIt()` when macOS starts the app for the Service "Copy with place" (APP `PlaceService.swift`). A menu item stands in `Main.storyboard`, and its action in `AppDelegate`, so that one test sees the whole menu bar. When a person opens the app during the Service, `applicationShouldHandleReopen` makes it a normal app before its window shows (`tests/app-menu-test.sh`). What is about the command line tool, or its page in the browser, shows only when the app holds the tool (`CommandLineTool.isBundled`): the App Store version does not.

### Shared and frozen (contract PR only)

QL `Resources/ql-render.js`, QL `Resources/load-order.txt`, QL `Sources/MarkdownPreviewProvider.swift`, QL `load-core.js`, QL `test-contract.js`, QL `test-render.js`, QL `render-file.js`, QL `preview-skin.sh`, QL `project.yml`, QL `Info.plist`, `integrations/safari/shared/SpacedownSettings.swift`, all `*.entitlements`, `SpacedownDrop.xcodeproj/project.pbxproj`, APP `AppDelegate.swift`, `scripts/sd-settings`, `tests/smoke.sh`, `assets/vscode-preview-head.html`, QL `Resources/ql-reading.css` (except one rule Q1 may add: the box-drawing `pre` line-height, if a class from `boxdraw.js` cannot carry it through the `css` hook), this file.

Append-only for every node: `tests/known-failures.txt` (one line per check that is red on purpose; the format is in the file header). Remove your line when the check goes green.

## Operator steps (Apple Developer)

- None expected. A team-prefixed App Group (`W777S7V8TN.…`) is authorized by the team ID in the signature, for Developer ID and for Mac App Store signing.
- If Mac App Store upload validation rejects the group: enable the App Groups capability on the bundle IDs `dfoundation.spacedown` and `dfoundation.spacedown.quicklook`, register the group, then regenerate both profiles with `scripts/asc_setup.py`.
