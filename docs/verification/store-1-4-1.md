# Proof of Done, store-1-4-1

Version 1.4.1 gives the app a complete menu bar and makes the App Store version say what is true for it. App Review sent version 1.0.3 back under Guideline 4: a window without the app menu and Dock icon it asks for. The App Store version may read the document and nothing beside it, and it holds no command line tool. The app now finds both out for itself.

Machine: a clone of the check machine, macOS 27.2.1, screen 2880 x 1800. The builds were signed with Developer ID and the entitlements of the store build (the exception for the home folder taken out).

## What the machine showed before

| Case | Seen |
|---|---|
| 1.0.3 from Finder twice, Spotlight, `open` | Dock icon, but a menu bar with only Spacedown and Help, and items that say SpacedownDrop ([picture](store-1-4-1/before-1.0.3-menu.jpg)). No start showed a window without a Dock icon, so the exact view of App Review was not seen again |
| 1.4.0, a person opens the app 0.1 s after "Copy with place" starts it | the app quits, no window |
| 1.4.0, opened while it waits for the Service | menu bar and Dock icon, no window |
| 1.4.0 store build, a picture beside the document, in a folder below, in the home folder, on another volume | "is on another disk. Copy it into your home folder", wrong for the first three and no help for any ([picture](store-1-4-1/before-pictures.jpg)) |
| 1.4.0 store build, welcome window | a `brew install` command, and a Safari extension "Not included in this build" ([picture](store-1-4-1/before-welcome.jpg)) |
| 1.4.0 store build, Settings | "Outline sidebar" and "Continue where you stopped", both about a page only the command line tool makes |

## The same cases now

| Case | Seen |
|---|---|
| Finder twice, Spotlight, `open`, opened again | window, Dock icon and menu bar each time ([picture](store-1-4-1/after-window-menu-dock.jpg)) |
| Opened 0.1, 0.3 and 0.6 s after the Service, and while it waits | the same |
| The Service alone | no window, the app quits 0.6 s later |
| Command-V in the X-ray field, Command-W, Command-M, a click on the Dock icon, About, Welcome, Spacedown Help | each does what it says; Help opens the support page |
| Store build, pictures | "beside.png cannot be shown here. The App Store version may read only the document itself." ([picture](store-1-4-1/after-pictures.jpg)); a picture inside the document shows |
| Store build, the rest | Copy with place gives `two.md, line 3`, a new passage is marked, the space bar check says Spacedown, `.mdx` and Mermaid draw; the welcome window has one step ([picture](store-1-4-1/after-welcome.jpg)) |
| Direct build | pictures show, the words for another disk are as before, and so are the three steps and the two settings |
| Store build without `network.client` | the window stays blank ([picture](store-1-4-1/no-network-client.jpg)), so the entitlement stays |

The first package of this version held the command line tool although `release.sh --mas` builds with `BUNDLE_CLI=0`: a direct build before it, in the same checkout, had left the tool in the build folder. `build-safari.sh` now takes it out, and `tests/safari-agent-test.sh` plants such a leftover.

## Green run

```
Command: bash tests/app-menu-test.sh
Exit: 0
Output: ok: the menus and their order
        ok: a person opens it during the Service: Dock icon and menu bar first, then the window
        app menu: PASS
Verdict: PASS
```

```
Command: node integrations/safari/quick-look/test-reading.js; node integrations/safari/quick-look/test-contract.js; bash integrations/safari/quick-look/test-host.sh
Exit: 0
Output: reading: PASS / contract: PASS / host: PASS / page host: PASS
Verdict: PASS
```

```
Command: bash tests/space-bar-test.sh; bash tests/reading-tab-test.sh; bash tests/release-notes-test.sh; bash tests/safari-agent-test.sh
Exit: 0
Output: space-bar-test: all 62 passed / reading-tab-test: all 57 passed / release-notes-test: 7 passed, 0 failed / safari-agent-test: 48 passed, 0 failed
Verdict: PASS
```

## Negative control

Each edit was made on the committed work and taken back with `git checkout HEAD -- <file>`.

| Mutation | Red |
|---|---|
| "About SpacedownDrop" in the storyboard | FAIL: no title says SpacedownDrop |
| the File menu taken out | FAIL: the menus and their order ["Spacedown", "Edit", "Window", "Help"] |
| `setActivationPolicy(.regular)` taken out of `PlaceService.swift` | FAIL: a person opens it during the Service: Dock icon and menu bar first, then the window |
| the branch for `documentOnly` taken out of `reading.js` | reading: 3 FAILED |
| the `build-safari.sh` from before the fix | FAIL: leftover: BUNDLE_CLI=0 leaves no CLI of an earlier build in the app |
| the question for the right turned round in `MarkdownPreviewProvider.swift` | host: 2 FAILED |

```
Command: bash tests/app-menu-test.sh
Exit: 0 (green before the mutation)
Mutation: PlaceService.swift, the line NSApp.setActivationPolicy(.regular) taken out
Exit: 1 (under the mutation)
Output: FAIL: a person opens it during the Service: Dock icon and menu bar first, then the window [2, 2]
        app menu: FAILED
Restore: git checkout HEAD -- integrations/safari/SpacedownDrop/SpacedownDrop/PlaceService.swift
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

## Reproduce

The commands above. For the machine: build with `NO_INSTALL=1 BUNDLE_CLI=0 bash integrations/build-safari.sh`, delete the `home-relative-path` key from a copy of `SpacedownQL.entitlements`, sign the extension with it and then the app, put the app into `/Applications` of a test machine, open it once, and press space on a document with pictures.
