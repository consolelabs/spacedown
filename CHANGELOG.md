# Changelog

All notable changes to Spacedown are listed here, in the [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) format. Each section lists what users see first and what developers see last. Numbers in parentheses are pull requests.

## License

Spacedown is AGPL-3.0-only after v1.1.0. Version 1.1.0 and every release before it stay under the MIT license. See [NOTICE](NOTICE).

## [Unreleased]

## [1.8.0] - 2026-12-30

### Added

- Two E-ink looks: E-ink Paper on warm paper, and E-ink on matte grey. They have the letters and the spacing of Quattro in dark ink, thin lines and no colour. Links, code, callouts, tables, pictures and diagrams are ink and grey, and nothing fades or slides. In dark both are a soft charcoal.
- `spacedown --font-mode eink-paper` and `--font-mode eink` give a page these looks, and so does `font_mode` in the MCP server.
- The page that reads a file in your browser, [spacedown.console.so/read](https://spacedown.console.so/read/), has all four looks and new controls for a phone: a thin strip at the bottom with your place, the time left and the section, and one button for the look, the text size, light or dark, the outline and Open. It also works offline after the first visit, and it has keys: `j`, `k`, `t`, `[`, `o` and Escape.

### Changed

- Settings, General, shows the four looks two by two, in larger pictures.

### Fixed

- The controls of the page in your browser no longer scroll away on a narrow window.

## [1.7.0] - 2026-12-28

### Changed

- Quattro has more air. Words stand apart as in any other font, and there is more room between the lines, the paragraphs and the items of a list. The other themes keep their spacing.
- The left and right sides of a page are equal, also when your Mac always shows the scroll bar. The bar took its width from the right side only. The lines of a text now run to the right edge, so a last line can be one short word.
- Spacedown has one window, with General, Reading, X-ray and About. It opens with the one thing to do next: select a `.md` file in Finder and press Space. The start window, the Welcome window and the separate Settings and About windows are gone, and everything in them has its place in the new one.
- "No preview? See what to try" is always there in General, also when all is well.
- General has one control for the appearance: System, Light or Dark. The list of filler words in X-ray shows all of its words.

### Fixed

- In Quattro and Paper the number of a list item no longer touches its text.
- On paper and in a PDF the numbers of a list are whole. The first digit of a two digit number was cut off.
- On a narrow browser page the line on top no longer runs into X-ray and Present.
- The blue bar beside a new list item stays clear of a number with three digits or more.

## [1.6.0] - 2026-12-27

### Added

- A second look: Magazine. It has the font of your Mac, a large title, and each section heading in the left margin, so a long document is quick to scan. On a narrow window the headings stand above their text.
- Settings, General, shows both looks as small pages, Quattro and Magazine. Click one, or go there with the Tab key and press space, and the next preview has it. If you use an older theme, it stays yours and stands beside them. When you pick another one and close Settings, the older one is not offered again.
- `spacedown --font-mode magazine`, and the same in the MCP server.

### Changed

- Quattro, the look you know, is easier to read. The title is a title, a heading stands close to its own text, wrapped lines in a list share one edge, callouts have no empty line, and a table has one thin line under its header.
- When a document opens you see its text, and three small dots in the corner. Point at them, and Outline, X-ray, Present and the reading time appear. VoiceOver reads each tool by its name and switches it. The dots are blue when there are new passages.
- The page in your browser has the same look as the preview, in every theme, and follows the text size you set. A link in Quattro is dark with a thin line there too; it was blue.
- A page made by the app carries the iA Writer fonts, so it looks the same on every computer.
- The app no longer carries the style files for VS Code: `ia-theme.css`, `tm-theme.css` and `paper-theme.css`. If your VS Code points at the copy inside the app, point it at the files in `assets/` of this repository.
- In a narrow window the text uses the full width, and a table of four short columns fits.
- Paper is black on white with even margins, also from a dark screen. A callout, a picture, a block of code and a short table stay on one page when they fit.

### Fixed

- The blue bar beside a new list item stands in the margin. It was on top of the dash.
- A document cannot give its own parts the names Spacedown uses for its page, also when a space in the name is written as `&Tab;` or `&NewLine;`.
- X-ray and Present stand beside the toolbar of the page in your browser. They were behind it.

## [1.5.0] - 2026-12-27

### Added

- Abbreviations are explained. When a document says what one means, as in "Network attached storage (NAS)", later uses have a dotted grey line: point at one and a small box shows the meaning. On the page in your browser the Tab key gets there too. Nothing is looked up anywhere else, and a word without a meaning in the document stays as it is.
- Tables are easier to compare. A column of amounts has a quiet grey bar behind each number, longer for a larger one. Years, versions, dates and other numbers that are no amounts have none, and neither has a total.
- Settings, Reading, has a switch for each: "Explain abbreviations" and "Bars in tables". Both are on.

### Fixed

- Present no longer breaks words and numbers apart in a table. A wide table is smaller there, and scrolls when it is still too wide.
- A diagram right below a picture has its full colour. It was pale, like the caption of the picture.

## [1.4.1] - 2026-12-26

### Changed

- The app has the usual menu bar: File, Edit and Window beside Spacedown and Help, with the shortcuts you know, such as Command-W to close and Command-V to paste into Settings. The window can go to the Dock.
- Every menu says Spacedown, and Spacedown Help opens the support page.

### Fixed

- Spacedown opens its window when you start it right after "Copy with place". It could close again at once, or open with no window.
- The version for the App Store may read only the document itself, and now says so in the place of a picture beside it.

## [1.4.0] - 2026-12-26

### Added

- Copy with place: take words out of a document together with the name of the file and the line, ready to paste into a chat with your agent. In the preview select them, right click and choose Services, "Copy with place". On the page in your browser press the button under the selection. The folder of the file is never in it.
- Settings, General, says where "Copy with place" is and opens the place in System Settings that turns it on.
- Mermaid diagrams are drawn, in the colours of the theme, light and dark. Click one to see it large. One that cannot be drawn stays code and says why. Thanks to Rade Martinović, who brought them (#108).
- Files that end in `.mdx`, `.mdown` and `.mkd` open in the preview. In an `.mdx` file nothing is run: a component shows as a box with its name.
- The page in your browser draws the same diagrams, with a button that copies their code, and reads `.mdx` files the same way.

## [1.3.1] - 2026-12-26

### Changed

- Long documents open faster. One of half a megabyte took about 25 seconds in the Quick Look preview on macOS 27.2, and every other document waited for it.

### Fixed

- A document with many lists or quotes inside each other opens, and so does long indented code in a list at a large text size. In 1.3.0 the preview never came, and the next documents waited for it too.
- A line with many quote marks no longer holds the preview for seconds.
- A link inside a document to one of its headings works in the preview, while "Outline" is on in Settings.
- The box for a missing picture is as clear below another picture as anywhere else, and so is a second picture.
- The outline of the page in your browser marks the right part as soon as the page opens where you stopped reading.
- VoiceOver says what the arrows of "Text size" and of the length of a long sentence change.

## [1.3.0] - 2026-12-26

This version also brings everything under 1.2.0 below, which was not released on its own.

### Added

- A line on top of the document says how long it takes to read, when it was last changed and how many tasks are open. A document under 50 words has the line only when it has new passages.
- Passages that are new since you last opened the document have a blue bar beside them, and the line on top says how many there are. A click on the number goes to the first one. When most of the text is new, there are no bars and the line says so.
- An Outline button in the Quick Look panel lists the headings of a document with three or more of them, down to the third level. A click goes to one.
- The Quick Look window opens at about the height the document needs, between 320 and 1040 points.
- The page in your browser opens where you stopped reading.
- A click on a picture makes it as large as the window. Another click goes back. A picture inside a link still opens the link.
- The page in your browser has a Copy button on each block of code.
- Settings has a new tab, Reading: seven switches for the reading page, and a small sample page that changes with them.
- Settings says who opens your documents when you press the space bar: Spacedown or another preview. When the check gets no clear answer, it says that too.

### Changed

- A table that is wider than the text takes the whole window. When that is not enough, it scrolls in its own box. A table inside a list, a quote or a fold does not take the window.
- The header of a table stays in view while you scroll through its rows, in a window wider than 600 points.
- Long lines of code go on below, behind a small arrow. Copied text has no arrow and no extra line break. Drawings made of characters stay as they are.
- A picture that cannot be shown leaves a box with its name and what you can do, not a broken icon.
- The welcome window finds out by itself whether Spacedown opens your documents. It no longer asks you.
- HTML written inside a document keeps text formatting, headings, lists, tables, links, images, `<details>` and task checkboxes. Other elements, inline styles and inline SVG are left out.
- The Quick Look preview loads nothing from the web. A picture with a web address leaves a box with its address; the page in the browser still shows the picture.
- `spacedown --shot` warns only about a table that has to scroll sideways. A wide table that takes the window and fits is no longer named.
- After an update by hand, open the app once. Until then the space bar does not show your documents in Spacedown.

### Security

- HTML inside a document is cleaned before it is shown, in the Quick Look preview and in the page in your browser.

### For developers

- The size budget is 3.2 MB for the app and 1.7 MB for the dmg, measured again on the release build.

## [1.2.0] - 2026-11-21

### Added

- Spacedown runs on Intel Macs too: the app and its Quick Look extension are universal (arm64 and x86_64) (#100).
- Writing X-ray lens in the Quick Look panel (#68).
- Present mode: slides from H2 headings and `---` breaks (#65).
- Read menu with Skim, Bionic, BeeLine and RSVP reading modes (#34, #37, #38, #40).
- Native Settings window and a first-launch onboarding that checks a Quick Look sample (#69, #70).
- The `spacedown` command-line tool is bundled inside Spacedown.app (#29).
- `spacedown docx` writes a Word file from Markdown (#27).
- `spacedown mcp`, a free stdio MCP server that lets an agent render, screenshot and lint Markdown (#76).
- `spacedown --shot` screenshots the rendered page headless, `--offline` blocks DNS for the shot, and `--host` shows a document on another machine (#50, #59, #60).
- `--shot` warns when KaTeX draws a formula in red and names the widest cell of a wide table (#56, #57).
- Static landing page and privacy page (#67).

### Changed

- macOS 13 is the minimum for the whole app; the Quick Look extension asked for macOS 12 before (#100).
- The Skim word lists are built from public-domain texts (#95).
- The code is AGPL-3.0-only from this version. The Spacedown name and icon are outside the license; see [TRADEMARKS.md](TRADEMARKS.md) (#84, #85, #86).
- Contributions are accepted under the MIT license (inbound) and ship under the AGPL (outbound) (#86).
- The command-line tool renders HTML through the same core as Quick Look, so the two match (#71).
- A smaller download: stripped binaries, one KaTeX copy and a trimmed highlight.js (#66, #74).
- Math renders offline and numbers labeled equations; KaTeX is pinned to 0.19.0 (#51, #58).
- Reading layout: a 50rem reading column, phone gutters, tables that fit or scroll in their own box, and soft table hairlines (#23, #26, #30, #31, #32, #36, #42).
- The Skim mode defaults to Dim only (#41).
- The Console Labs brand replaces the old one across the docs, the site and the app (#83).
- The privacy policy matches the command-line tool (#82).

### Fixed

- Indented code blocks, and code spans that run over a line break, stay literal, never math or a callout (#100).
- The welcome window fits on a small screen (#99).
- Code spans and fences stay literal, never math or a callout (#72).
- Box-drawing diagrams stay aligned in the panel, with a fallback font so lines join (#28, #58, #79).
- A table right under a line of text renders as a table, in HTML and in Word (#47, #48).
- Wrapped bullet lines hang under the text, and a blank table row keeps a full line of height (#25, #49).
- Reading modes never wrap math before KaTeX runs (#52).
- A declared SVG width is kept instead of stretched (#53).
- A numbered `<details>` summary stays on one line (#54).
- TSV and CSV fences render as tables (#55).
- `spacedown open` prefers Helium when it is installed (#44).

### For developers

- Release 1 contract: the plug-in registry, the settings store and the test sections (#62).
- The repo is ready for outside developers: `AGENTS.md`, `CONTRIBUTING.md`, issue and PR templates, proof files (#81).
- ADR 0001 records the AGPL decision, the paid-feature gate and the license ask (#87).
- Security policy, code of conduct and this changelog (#88); a PR shape check, a CI summary and code owners for every script (#89, #94).
- The agent harness works for any contributor, with a guard that keeps frozen files on `contract/` branches (#98).
- `CONFIG=Debug integrations/build-safari.sh` makes a test build whose ids, App Group and helper carry `.dev`, so it installs beside a release (#100).
- The size budget is 2.8 MB for the app and 1.5 MB for the dmg, measured on the universal build; the unused `Icon.png` stub is gone (#100).
- Release notes come from this file (`scripts/release-notes.sh`), and `scripts/release.sh` keeps older releases unless `PRUNE_OLD_RELEASES=1` (#101).
- Size budget test, and a build that refuses a release with stale extension versions (#45, #66, #74).
- The build can notarize with an App Store Connect API key (#43).
- A deterministic smoke baseline, `--only` subset runs and a `layout-check` script (#35, #61, #64).
- Removed the pandoc-era filters and unused KaTeX copies, and dropped the pandoc-for-HTML claims from the docs (#73, #75).

## [1.1.0] - 2026-10-16

### Added

- Quick Look preview for Markdown on macOS 13 and later. Open the `.dmg` (or unzip the `.zip`), drag Spacedown to Applications, open it once, then press space on any `.md` file in Finder.

This release and every release before it are MIT licensed.

[Unreleased]: https://github.com/consolelabs/spacedown/compare/v1.8.0...HEAD
[1.8.0]: https://github.com/consolelabs/spacedown/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/consolelabs/spacedown/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/consolelabs/spacedown/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/consolelabs/spacedown/compare/v1.4.1...v1.5.0
[1.4.1]: https://github.com/consolelabs/spacedown/compare/v1.4.0...v1.4.1
[1.4.0]: https://github.com/consolelabs/spacedown/compare/v1.3.1...v1.4.0
[1.3.1]: https://github.com/consolelabs/spacedown/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/consolelabs/spacedown/compare/v1.1.0...v1.3.0
[1.2.0]: https://github.com/consolelabs/spacedown/compare/v1.1.0...v1.3.0
[1.1.0]: https://github.com/consolelabs/spacedown/releases/tag/v1.1.0
