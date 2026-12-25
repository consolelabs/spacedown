<div align="center">

<img src="integrations/safari/SpacedownDrop/SpacedownDrop/Assets.xcassets/AppIcon.appiconset/icon_256.png" alt="Spacedown icon" width="112">

# Spacedown

Press space on a Markdown file in Finder and read it as a clean page, not as raw text. Free, for macOS.

[![Release](https://img.shields.io/github/v/release/consolelabs/spacedown?label=release)](https://github.com/consolelabs/spacedown/releases/latest)
[![macOS 13+](https://img.shields.io/badge/macOS-13%2B-000000?logo=apple)](#install)
[![CI](https://github.com/consolelabs/spacedown/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/consolelabs/spacedown/actions/workflows/ci.yml)
[![License: AGPL-3.0](https://img.shields.io/badge/license-AGPL--3.0-blue)](LICENSE)

<img src="docs/images/quicklook-panel.png" alt="The Quick Look panel in Finder with a Markdown file: a details table, a tip, a task list and a table" width="760">

</div>

## Why Spacedown

- **No new app to learn.** It adds the missing Markdown preview to Quick Look, the panel you already open with the space bar.
- **Private.** It renders on your Mac and makes no network request.
- **Small.** The download is about 1 MB.
- **Free.** No trial, no time limit, no account.

## Install

```sh
brew install --cask consolelabs/tap/spacedown
```

Or download the `.dmg` from the [latest release](https://github.com/consolelabs/spacedown/releases/latest) and drag Spacedown to Applications. The app is notarized by Apple.

Then **open Spacedown once**, select a `.md` file in Finder and press space.

No preview? Turn Spacedown on in System Settings > General > Login Items & Extensions > Quick Look.

The current release, 1.1.0, needs macOS 13 or later and a Mac with Apple silicon.

## What it shows

| In your file | In the preview |
|---|---|
| Headings, lists, tasks, tables | A calm page that follows light and dark mode |
| Code blocks | Syntax colours |
| `$...$` and `$$...$$` | LaTeX math |
| A YAML block at the top | A small table |
| `> [!note]` | A callout, as in Obsidian |
| `[[page]]` and `[[page\|title]]` | The title, marked as a link |
| Images next to the file | Shown in place. Images from the web are blocked |

## In this repo, not in a release yet

Version 1.2.0 is written and in this repo. The downloads above do not have it. You can [build it from source](docs/dev/build-app.md) today:

- Support for Intel Macs, and a Settings window.
- A writing check that marks long sentences and filler words, and slides made from your headings.
- The `spacedown` command line tool and its MCP server.

### Command line tool

`spacedown` turns Markdown into an HTML page or a Word file. It runs from a clone, on macOS, and HTML needs nothing else installed.

```sh
git clone https://github.com/consolelabs/spacedown.git && cd spacedown
mkdir -p ~/.local/bin                 # this folder must be on your PATH
ln -sfn "$PWD/bin/spacedown" ~/.local/bin/spacedown

spacedown notes.md                    # render it and open it in a browser
spacedown notes.md --watch            # render again on each save (needs entr)
spacedown docx notes.md               # write notes.docx (looks best with pandoc)
```

In the browser, the page also has an outline, zoom and four reading modes. Every flag, theme and exit code: [docs/cli.md](docs/cli.md).

### MCP server

Give a coding agent eyes: it can render, screenshot and check the Markdown it writes before you read it. With the command line tool installed, add this to your agent's MCP settings:

```json
{"mcpServers": {"spacedown": {"command": "spacedown", "args": ["mcp"]}}}
```

The three tools, `render`, `shot` and `lint`, are described in [docs/cli.md](docs/cli.md#mcp-server).

## How it works

```
 space bar in Finder ──► Spacedown.app (Quick Look extension) ──┐
                                                                ├──► one render core ──► HTML page
 shell or agent ───────► spacedown (command line, MCP) ─────────┘    marked, KaTeX,
                                                                     highlight.js
```

The preview and the command line tool share one core, so both show the same page. The panel runs no scripts.

## For developers

```sh
bash scripts/check.sh                            # every check, before a push
NO_INSTALL=1 integrations/build-safari.sh        # build the app, do not install it
```

You need Xcode and `brew install xcodegen` for the app. [CONTRIBUTING.md](CONTRIBUTING.md) goes from a new clone to a green test run, and [docs/README.md](docs/README.md) lists all docs. There is also a [Finder "Open With" app and browser extensions](integrations/README.md), from source only.

## Good to know

- Input is GitHub-flavored Markdown. Syntax that only pandoc knows, such as grid tables and citations, shows as written.
- The preview stays free. A paid license may add extra features later; which ones is not decided.
- Questions and bugs: [open an issue](https://github.com/consolelabs/spacedown/issues). Privacy: [docs/PRIVACY.md](docs/PRIVACY.md).

## Credits and license

Built on [marked](https://marked.js.org), [KaTeX](https://katex.org), [highlight.js](https://highlightjs.org), [pandoc](https://pandoc.org), the Markdown stylesheet of VS Code, and the iA Writer fonts by Information Architects. The default look follows the Quattro template of iA Writer, and the `tm` theme follows thinkingmachines.ai. Details: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

The code in this repo is [AGPL-3.0-only](LICENSE). Release 1.1.0 and everything before it stays MIT ([NOTICE](NOTICE)). The name and the icon are not part of the license: [TRADEMARKS.md](TRADEMARKS.md).

Made by [Console Labs](https://console.so).
