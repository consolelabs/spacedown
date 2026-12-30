# The spacedown command line tool

The full guide to `spacedown`: install, commands, flags, the MCP server and the Word export. The short page is the root [README.md](../../README.md).

This page describes the version in this repo. The app carries the command since 1.3.0.

- [Install](#install)
- [What a page shows](#what-a-page-shows)
- [Usage](#usage)
- [MCP server](#mcp-server)
- [Export to Word and Google Docs](#export-to-word-and-google-docs)
- [Limits](#limits)

## Install

The CLI is a single bash script plus the `assets/` folder next to it. It renders HTML with the Quick Look JavaScript core under `osascript -l JavaScript`, so it needs macOS and nothing else: no `pandoc`, no `python3`. The page and the Quick Look panel have the same look: both load the same style sheets.

**With the app.** Since 1.3.0, `Spacedown.app` carries the CLI at `Contents/Resources/cli/bin/spacedown`, with the assets it needs beside it, and the Homebrew cask links it as `spacedown`. With the app from the release page, link it yourself: `ln -sfn /Applications/Spacedown.app/Contents/Resources/cli/bin/spacedown ~/.local/bin/spacedown`. Inside the app the CLI reads the render core from the app's own Quick Look extension, so it carries no second copy. The iA fonts come from there too: a page made by the app has them inside. The Mac App Store build does not carry the CLI. `pandoc` is optional (see `spacedown docx`).

**From source.**

```bash
brew install entr          # optional, only for --watch
brew install pandoc        # optional, only for `spacedown docx` in the iA look
# python3 is optional: it powers the --watch page refresh (live reload).

git clone https://github.com/consolelabs/spacedown.git
cd spacedown
mkdir -p ~/.local/bin
ln -sfn "$PWD/bin/spacedown" ~/.local/bin/spacedown
spacedown --version
```

The script resolves its own symlink, so `assets/` must stay next to `bin/`. Make sure `~/.local/bin` is on your `PATH`.

## What a page shows

- **Math.** Inline `$...$` and display `$$...$$` math rendered by KaTeX.
- **Reading themes.** `ia` by default (Quattro, set in the iA Writer fonts) and `magazine` (the font of the Mac, headings in the margin), `eink-paper` and `eink` (Quattro as ink on warm paper or on matte grey, no colour), plus `tm` (serif, from thinkingmachines.ai), `paper`, a serif `read` mode and a monospace `mono` mode.
- **Word and Google Docs export.** `spacedown docx` turns Markdown into a `.docx` in the same iA look.
- **Dark mode.** Every mode follows the system or browser appearance through `prefers-color-scheme`. There is no flag.
- **Outline sidebar.** A collapsible table of contents built from the headings, with scroll tracking. The `[` key toggles it.
- **Zoom and copy source.** `Cmd +`, `Cmd -` and `Cmd 0` scale the text. A toolbar button copies the original Markdown.
- **Copy with place.** Select words, and a button under them copies the words with the name of the file and the line, for a chat. `Tab` and `Return` press it, `Esc` closes it.
- **Reading modes.** One **Read** button in the toolbar opens a menu: Off, Skim, Bionic, BeeLine and RSVP. One mode is active at a time, and the `S` key turns the last one on or off (Skim until you pick another). The choice is remembered (RSVP is not reopened on load), and print always renders the normal view.
  - **Skim** scores every word by how unexpected it is, from an English word-frequency prior blended with a model fitted on the page itself, and fades the predictable ones. It is a port of the scoring in [skimgram](https://github.com/awesomedog/skimgram), pinned to commit 4ebb78a and checked against it token by token (`node scripts/skim-parity.mjs`). While Skim is on, the menu shows its settings, remembered like the mode: **Emphasis** (Dim, Heat, Underline; combine any, Dim by default), **Intensity** (0 to 100, default 50: how much of the page is marked) and **Score** (Auto, Surprisal or Contextual gain; Auto picks gain on pages of 600 tokens or more). A page that is not English, such as Vietnamese, is scored on its own words only. A page too short or too flat to score is left alone.
  - **Bionic** bolds the first part of each word, about 45% of its letters.
  - **BeeLine** colours each line from ink to blue, then blue to ink to red, so each line starts on the colour the one above ended on.
  - **RSVP** opens an overlay that shows one word at a time with the recognition letter in red on a centre marker. `Space` plays and pauses, the arrow keys step and change the speed (150 to 700 words per minute), `Esc` closes it. It starts from the first paragraph on screen.
- **Frontmatter as a table.** A leading YAML block renders as a key and value table. Frontmatter that strict YAML parsers reject still renders.
- **Callouts.** Obsidian-style `> [!note] Title` blocks render as styled callouts.
- **Wikilinks.** `[[target]]` and `[[target|title]]` render as links.
- **Wide tables get the window.** A table wider than the text takes the whole window. One that still does not fit scrolls sideways in its own box, and its header stays in view.
- **Relative images work.** Images resolve against the source file's folder, wherever the HTML lands.
- **Folder mode.** `spacedown <dir>` renders every top-level Markdown file and writes an index page.
- **Live reload.** `--watch` re-renders on save and refreshes the open page.
- **Editor fonts.** Font settings from VS Code or VSCodium carry over to the page (see below).

## Usage

```bash
spacedown notes.md                       # render and open in a browser
spacedown docx notes.md                  # Markdown to .docx (see Export below)
spacedown notes.md --no-open             # render only, print the output path
spacedown notes.md --out /tmp/page.html  # choose the output path
spacedown notes.md --watch               # re-render on save, page auto-refreshes
spacedown notes.md --font-mode read      # serif reading mode
spacedown .                              # every .md in this folder, plus an index
```

The default output path is `/tmp/spacedown/<slug>.html`, where the slug is the lowercased file name with every run of other characters turned into `-`. Rendering the same file again overwrites the same page, so a browser tab can stay open on it.

### Output contract

- **stdout** carries exactly one line on success: the absolute path of the HTML file. `open "$(spacedown notes.md --no-open)"` works.
- **stderr** carries everything else, each line prefixed with `spacedown:`.
- When stdout is not a terminal, `--no-open` is implied. Scripts and coding agents can call the tool without opening a browser.

### Flags

| Flag | Meaning |
|---|---|
| `<file>` or `<dir>` | A Markdown file, or a folder to render as an index (top level only). |
| `--out PATH` | Output HTML path. Parent folders are created. |
| `--no-open` | Do not open a browser. Implied when stdout is not a terminal. |
| `--shot PNG` | Screenshot the output HTML in a private headless Helium (else Chrome or Chromium) and write the PNG. Implies `--no-open`. See below. |
| `--shot-width N`, `--shot-height N` | Screenshot window size in px. Defaults: 1300 by 1100. |
| `--offline` | With `--shot` only. The screenshot browser resolves no hostnames, so the PNG shows what a reader with no network sees. Exits 64 without `--shot`. |
| `--watch` | Re-render on save (needs `entr`). With `python3`, the open page refreshes itself. Ctrl-C stops. |
| `--title STR` | Browser tab title. Default: the file name without its extension. |
| `--font-mode MODE` | `ia` (default), `magazine`, `eink-paper`, `eink`, `tm`, `paper`, `read` or `mono`. See below. |
| `--no-standalone` | Emit an HTML fragment for embedding instead of a full page. |
| `--lint-json FILE` | Also write the Writing X-ray findings (dashes, long sentences, filler words, ticket IDs) to FILE as JSON, with the app's settings applied. |
| `--help`, `--version` | Print usage, or the version plus dependency status. |

### Checking the layout with `--shot`

```bash
spacedown notes.md --out /tmp/notes.html --shot /tmp/notes.png
```

Renders as usual, then screenshots the page headless. The browser is found the way `scripts/layout-check` finds it: `BROWSER` if set, else Helium, then Google Chrome and Chromium (macOS app paths, then `PATH`). Edge is never used. Each run uses a fresh temporary profile, so your own browser and its profile are never touched. stdout carries two lines: the HTML path, then the PNG path. For every table that has to scroll sideways, stderr gets a `WARN wide table` line that also names the body cell whose longest unbreakable run sets the width (row, column and its first 40 characters, flagged when it is inline code), because that is the layout defect this flag exists to catch. With no browser installed it exits 4 with one line. It does not combine with `--watch` or a folder. Add `--offline` to block the network for the screenshot browser (it runs with `--host-resolver-rules="MAP * ~NOTFOUND"`): remote images and web fonts then fail to load, as for a reader with no connection. Local files and inlined KaTeX are unaffected.

### Font modes

| Mode | Look |
|---|---|
| `ia` (default) | Quattro, after iA Writer's template: a clear title, headings close to their text, dash bullets, hairlines between table rows, near-black on `#fcfcfc`. Links are ink with a thin line. Set in iA Writer Quattro and iA Writer Mono. The dark ground is `#1a1a1a`. |
| `magazine` | The font of the system and a large title. From 760 px wide, each `##` heading stands in the left margin, so a long document is quick to scan. Links are blue. |
| `eink-paper` | Quattro printed on warm paper, `#f2efe7`: the same fonts and spacing in near-black ink, with thin lines under the headings. No colour anywhere: links, code, callouts, pictures and diagrams are ink and grey. Nothing fades or slides. The dark ground is a soft `#191917`. |
| `eink` | The same on matte grey, `#e8e9e4`. Dark is that of `eink-paper`. |
| `tm` | Serif reading look with typography ported from thinkingmachines.ai (Georgia first, for full Vietnamese diacritics). A red accent for links. |
| `paper` | Warm paper ground, a modest heading scale and soft rules. Set in iA Writer Quattro and iA Writer Mono, with a blue accent for links. |
| `read` | Proportional serif prose (Georgia first, for full Vietnamese diacritics) with monospace code. |
| `mono` | Full editor fidelity: the fonts mirrored from the editor settings, monospace everywhere. |

The iA Writer fonts are free under the SIL Open Font License 1.1. The repo vendors the four variable files (Quattro V and Mono V, upright and italic) in `assets/fonts/ia/` with their license, so the look is reproducible on any Mac. A standalone page in a mode that uses them carries them inside, so it looks the same on every computer; `SPACEDOWN_EMBED_FONTS=0` leaves them out, and the page then uses an installed copy or a system font. The Quick Look panel embeds them too (see below).

`assets/ia-theme.css`, `assets/tm-theme.css` and `assets/paper-theme.css` are plain CSS for VS Code and VSCodium: each works as a [`markdown.styles`](https://code.visualstudio.com/docs/languages/markdown#_using-your-own-css) entry. Point the setting at the file with a `file://` URL and an absolute path. Take them from this repo: since 1.6.0 the app does not carry them.

### Environment variables

| Variable | Effect |
|---|---|
| `SPACEDOWN_FONT_MODE` | Default font mode when `--font-mode` is absent. Default: `ia`. |
| `SPACEDOWN_THEME_CSS` | A plain CSS file that replaces the CSS of the active `ia`, `magazine`, `eink-paper`, `eink`, `tm` or `paper` mode. `read` and `mono` ignore it. |
| `SPACEDOWN_SETTINGS` | A `settings.json` to read preview fonts from. Default: VSCodium's, then VS Code's. |
| `SPACEDOWN_BROWSER` | App name to open pages in, for example `"Google Chrome"`. Default: the first installed of Helium, Arc, Chrome, Edge and Brave, then the system default. |

spacedown reads `markdown.preview.fontFamily`, `markdown.preview.fontSize`, `markdown.preview.lineHeight` and `editor.fontFamily` from the settings file. With no settings file, stock VS Code defaults apply.

### Exit codes

| Code | Meaning |
|---|---|
| `0` | Success |
| `1` | Source file missing, unreadable or empty |
| `2` | The renderer failed (`osascript` missing, or the render script errored) |
| `3` | `--watch` requested but `entr` is not installed |
| `64` | Usage error |
| `130` | Ctrl-C during `--watch` |

## MCP server

`spacedown mcp` starts a [Model Context Protocol](https://modelcontextprotocol.io) server on stdio, so a coding agent can render, screenshot and lint the Markdown it writes before a person reads it. It is free, runs on the same `osascript` core as the CLI, and needs no node, python or network. Add it to your client's MCP config:

```json
{"mcpServers": {"spacedown": {"command": "spacedown", "args": ["mcp"]}}}
```

| Tool | Input | Returns |
|---|---|---|
| `render` | `path` or `text` (exactly one); optional `out`, `title`, `font_mode` | `html_path`, the CLI's stdout line |
| `shot` | the `render` inputs, plus optional `png`, `width`, `height`, `offline` | `png_path`, `html_path` and `warnings`: each table wider than the page and each red KaTeX formula, as `{kind, message, ...}` |
| `lint` | `path` or `text` (exactly one) | `findings`: `{rule, line, excerpt, message}` for each dash, long sentence, filler word and ticket ID, plus the active `rules`. The app's settings apply. |

Inputs are strict: an unknown argument, a wrong type or both `path` and `text` come back as a tool result with `isError: true` and a message, never a crash. An unknown tool, an unknown method or malformed JSON is a JSON-RPC error. `shot` needs Helium, Chrome or Chromium, like `--shot`. The server implements protocol 2025-11-25 (it also answers 2025-06-18), and serves `tools/list` and `tools/call` without a prior `initialize`, so clients on the stateless 2026-07-28 revision work too. Files go to `/tmp/spacedown/`, as for the CLI. `tests/smoke.sh --only mcp` drives a scripted session.

## Export to Word and Google Docs

```bash
spacedown docx notes.md                      # writes notes.docx next to it, prints the path
spacedown docx notes.md -o ~/Desktop/notes.docx
```

The result uses a pandoc reference doc (`assets/docx/ia-reference.docx`) that carries the iA look: ink `#1a1a1a`, 1.64 line height, headings at body size in bold, one block gap and about 70 characters per line. Frontmatter `title:` becomes the title block. HTML comments are dropped, so a private note in a comment never reaches the reader. iA Writer Quattro is not in the Google Docs font list, so the doc uses IBM Plex Sans and IBM Plex Mono, the faces iA's fonts derive from. It is a subcommand of the one `spacedown` CLI; there is no separate script. Plain `spacedown <file>` still renders HTML. A file literally named `docx` renders with `spacedown ./docx`. Without `pandoc` the `.docx` comes from macOS `textutil` instead: plainer (no iA styles, math as plain TeX), with a one-line note on stderr. Exit codes: `0` ok, `2` the reference doc missing (with `pandoc`) or neither `pandoc` nor `textutil` found, `64` usage, `66` input file not found.

To open it as a Google Doc, upload the `.docx` with [GAM](https://github.com/GAM-team/GAM) and ask Drive to convert it:

```bash
gam user <user> create drivefile drivefilename "<name>" localfile notes.docx mimetype gdoc
gam user <user> update drivefile <id> localfile notes.docx newfilename "<name>"   # refresh in place, keeps sharing
```

To change the look, edit the style values at the top of `scripts/build-docx-reference.py`, run `python3 -I scripts/build-docx-reference.py`, and commit the script and the regenerated `.docx` together.

## Limits

- The CLI renders with `osascript` and opens pages with `open(1)`, so it is macOS only.
- The HTML path reads GitHub-flavored Markdown (marked), not pandoc Markdown: pandoc-only syntax such as definition lists, grid tables, citations and `{#id .class}` attributes shows as written.
- The input is Markdown only.
- Release downloads are notarized. A build from source is signed ad hoc, so Gatekeeper and Safari treat it as unsigned.
