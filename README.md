<img src="docs/images/readme/icon.png" alt="" width="72" align="right">

# Spacedown

You are reading a Markdown file. GitHub turned it into a page for you.

Your Mac does not do that. Press space on the same kind of file in Finder and you get hashes, pipes and dollar signs. With Spacedown you press the same key and get the page.

<a href="https://github.com/consolelabs/spacedown/releases/latest"><img src="docs/images/readme/get-github.svg" alt="Download from GitHub" height="38"></a>&nbsp;<a href="#install"><img src="docs/images/readme/get-homebrew.svg" alt="Install with Homebrew" height="38"></a>

Free, for every Mac with macOS 13 or later.

| Without Spacedown | With Spacedown |
|:---:|:---:|
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/raw-dark.png"><img src="docs/images/readme/raw-light.png" alt="Quick Look showing a Markdown file as plain text, with pipes for the table and dollar signs around the formula" width="400"></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/page-dark.png"><img src="docs/images/readme/page-light.png" alt="The same file in Quick Look with Spacedown: a details table, a green tip, a table, a formula and coloured code" width="400"></picture> |

This is one file, a report of the kind a coding agent leaves behind: [export-timeout.md](docs/images/readme/export-timeout.md). Download it and press space on your own Mac.

## Keep pressing

Quick Look is still Quick Look. With the page open, the arrow keys walk through the folder, file by file. Space closes it, and you are back in Finder.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/folder-dark.gif"><img src="docs/images/readme/folder-light.gif" alt="In Finder, the space bar opens a report as a page, the down arrow moves on to lecture notes and meeting notes, and space closes the preview" width="830"></picture>

Lecture notes with LaTeX math, meeting notes with tables and tasks, a runbook full of code: each one opens as a page, light or dark like the rest of your Mac. A YAML block at the top becomes a small table. A `> [!note]` becomes a callout. `[[wiki links]]` lose their brackets, and pictures saved next to the file show in place.

Spacedown only shows files, it never changes them. The page runs no scripts and loads nothing from the web, whatever the file asks for. [Nothing you preview leaves your Mac](docs/PRIVACY.md).

A `mermaid` block shows as a diagram, drawn on your Mac by [Pele](https://github.com/obsidianmd/pele). One that cannot be drawn, or that has more than 16,000 characters or 500 arrows, stays readable as code.

Files that end in `.mdx`, `.mdown` and `.mkd` open too. In an `.mdx` file nothing is run: a component shows as a box with its name.

## In a long document

- The page shows your text and three quiet dots in the corner. Point at the dots, and the tools appear, with a line that says how long the document takes to read, when it last changed and how many tasks are open.
- Passages that are new since you last opened it have a blue bar beside them, and the dots turn blue. A click on their number goes to the first one.
- **Outline** lists the headings, and a click goes to one.
- A wide table takes the window, and its header stays in view while you scroll.
- Point at an abbreviation with a dotted line, and a small box shows what the document says it means.
- Behind the numbers of a column stands a quiet grey bar, longer for a larger one.
- A click on a picture makes it as large as the window.
- **X-ray** marks dashes, filler words and long sentences. **Present** makes a slide of each `##` part.

Four looks to choose from: **Quattro**, set in the fonts of iA Writer, **Magazine**, with a large title and the headings in the margin, and **E-ink Paper** and **E-ink**, Quattro in ink on warm paper or on matte grey, without any colour. The look, the text size and a switch for most of these are in the window of the app.

## Say which line you mean

You read what your agent wrote, and one sentence is wrong. Select it, right click and choose **Services**, **Copy with place**. Paste it into the chat and type on:

```
export-timeout.md, line 9
> The export asked the database once per row.

```

On the page in your browser a button under the selection does the same. The folder of the file is never in the text. File and line are there in documents up to 200,000 characters. In a longer one you get the words alone from the preview, and the words with the file from the browser page.

**Not in the menu?** General, in the window of the app, opens the place in System Settings that turns it on.

## Install

```sh
brew install --cask consolelabs/tap/spacedown
```

Or open the `.dmg` from the [latest release](https://github.com/consolelabs/spacedown/releases/latest) and drag Spacedown to Applications.

1. Open Spacedown once. Its window says whether the space bar uses it.
2. Select a `.md` file in Finder.
3. Press space.

**After an update by hand,** open the app once. Until then the space bar does not use Spacedown.

**Still plain text?** Open Spacedown and click "No preview? See what to try". Most often one switch is off: turn on Spacedown in System Settings > General > Login Items & Extensions > Quick Look.

## A command, and eyes for your agent

Homebrew also installs `spacedown`, a command that opens the same document as a page in your browser. That page opens where you stopped reading and has a Copy button on each block of code.

```sh
spacedown notes.md
```

With the `.dmg`, [link the command yourself](docs/product/cli.md#install).

An agent that writes Markdown can use it to look at its own page before you do. Add this to the agent's MCP settings:

```json
{"mcpServers": {"spacedown": {"command": "spacedown", "args": ["mcp"]}}}
```

[All commands and flags](docs/product/cli.md) · [Build the app](docs/dev/build-app.md) · [Contribute](CONTRIBUTING.md) · [Ask or report a bug](https://github.com/consolelabs/spacedown/issues)

---

Made by [Console Labs](https://console.so). The code is [AGPL-3.0](LICENSE), and release 1.1.0 is [MIT](NOTICE). Spacedown stands on marked, KaTeX, highlight.js and the iA Writer fonts: [credits](THIRD_PARTY_NOTICES.md). The name and icon are [not part of the license](TRADEMARKS.md).
