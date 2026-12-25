<img src="docs/images/readme/icon.png" alt="" width="72" align="right">

# Spacedown

You are reading a Markdown file. GitHub turned it into a page for you.

Your Mac does not do that. Press space on the same kind of file in Finder and you get hashes, pipes and dollar signs. With Spacedown you press the same key and get the page.

<a href="https://github.com/consolelabs/spacedown/releases/latest"><img src="docs/images/readme/get-github.svg" alt="Download from GitHub" height="38"></a>&nbsp;<a href="#install"><img src="docs/images/readme/get-homebrew.svg" alt="Install with Homebrew" height="38"></a>

Free, for Macs with Apple silicon and macOS 13 or later.

| Without Spacedown | With Spacedown |
|:---:|:---:|
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/raw-dark.png"><img src="docs/images/readme/raw-light.png" alt="Quick Look showing a Markdown file as plain text, with pipes for the table and dollar signs around the formula" width="400"></picture> | <picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/page-dark.png"><img src="docs/images/readme/page-light.png" alt="The same file in Quick Look with Spacedown: a details table, a green tip, a table, a formula and coloured code" width="400"></picture> |

This is one file, a report of the kind a coding agent leaves behind: [export-timeout.md](docs/images/readme/export-timeout.md). Download it and press space on your own Mac.

## Keep pressing

Quick Look is still Quick Look. With the page open, the arrow keys walk through the folder, file by file. Space closes it, and you are back in Finder.

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/folder-dark.gif"><img src="docs/images/readme/folder-light.gif" alt="In Finder, the space bar opens a report as a page, the down arrow moves on to lecture notes and meeting notes, and space closes the preview" width="830"></picture>

Lecture notes with LaTeX math, meeting notes with tables and tasks, a runbook full of code: each one opens as a page, light or dark like the rest of your Mac. A YAML block at the top becomes a small table. A `> [!note]` becomes a callout. `[[wiki links]]` lose their brackets, and pictures saved next to the file show in place.

Spacedown only shows files, it never changes them. The page runs no scripts and loads nothing from the web, whatever the file asks for. [Nothing you preview leaves your Mac](docs/PRIVACY.md).

Mermaid diagrams still show as code. [That is being asked for](https://github.com/consolelabs/spacedown/issues/107).

## Install

```sh
brew install --cask consolelabs/tap/spacedown
```

Or open the `.dmg` from the [latest release](https://github.com/consolelabs/spacedown/releases/latest) and drag Spacedown to Applications.

1. Open Spacedown once.
2. Select a `.md` file in Finder.
3. Press space.

**Still plain text?** Turn on Spacedown in System Settings > General > Login Items & Extensions > Quick Look.

## From source: a command, and eyes for your agent

The download is the preview and nothing else. This repo is ahead of it: version 1.2.0 is written here but not released. It adds [more than this](CHANGELOG.md), above all Intel Macs and a `spacedown` command that opens the same page in your browser.

```sh
git clone https://github.com/consolelabs/spacedown.git
mkdir -p ~/.local/bin   # must be on your PATH
ln -sfn "$PWD/spacedown/bin/spacedown" ~/.local/bin/spacedown
spacedown notes.md
```

An agent that writes Markdown can use it to look at its own page before you do. Add this to the agent's MCP settings:

```json
{"mcpServers": {"spacedown": {"command": "spacedown", "args": ["mcp"]}}}
```

[All commands and flags](docs/cli.md) · [Build the app](docs/dev/build-app.md) · [Contribute](CONTRIBUTING.md) · [Ask or report a bug](https://github.com/consolelabs/spacedown/issues)

---

Made by [Console Labs](https://console.so). The code is [AGPL-3.0](LICENSE), and release 1.1.0 is [MIT](NOTICE). Spacedown stands on marked, KaTeX, highlight.js and the iA Writer fonts: [credits](THIRD_PARTY_NOTICES.md). The name and icon are [not part of the license](TRADEMARKS.md).
