# Spacedown for iPhone and iPad: the reader and its Safari extension

A new folder, `ios/`, builds an iOS 18 app (`dfoundation.spacedown`) that carries the Safari build of `web/extension/` (`dfoundation.spacedown.safari-extension`). The app shows a guide with two steps, and opens Markdown and text files offline with the page of `web/`. Nothing of `web/` or of the Mac app is changed: the parts are built into the bundles at build time. The Xcode project, the built parts and the icon are written by `ios/scripts/build-ios.sh` and stay out of git.

A document reaches the page through its own file input, so the page keeps its cleaning and its policy. No request can leave: the policy of the page forbids it, a content rule of WebKit drops every web address, and the view loads one address only. A tapped link opens in the browser of the person.

## Green run

```
Command: bash ios/scripts/build-ios.sh --check
Exit: 0
Output: reader-test files: 0 failed
        ok    iphoneos: Spacedown.app with SpacedownSafariExtension.appex
        ok    iphonesimulator: Spacedown.app with SpacedownSafariExtension.appex
        build-ios: all checks passed
Verdict: PASS. It also checks that the Safari parts hold no importScripts and no minimum_chrome_version, in the folder and in each built .appex
```

```
Command: bash ios/scripts/build-ios.sh --test-page (in a throwaway macOS 27.2.1 machine: the real controller and page in WebKit)
Exit: 0
Output: ok    the first look is Paper
        ok    the policy of the page holds
        ok    math and a diagram are drawn
        ok    a web link goes to the system
        ok    the page cannot ask the web
        ok    nothing reached the web (0)
        ok    without the policy the web is still shut (0)
        reader-test page: 0 failed
Verdict: PASS
```

```
Command: the steps of --archive with the development identity and profile of this Mac, to a temporary folder
Exit: 0
Output: Identifier=dfoundation.spacedown.safari-extension
        TeamIdentifier=W777S7V8TN
        codesign --verify --deep --strict: verified, Spacedown.ipa 3.2 MB
Verdict: PASS for archive, export and signature. A store signature needs the profiles below
```

```
Command: git diff --stat origin/main -- integrations/ web/
Exit: 0
Output: (empty)
Verdict: PASS, the Mac app and its dmg get no byte
```

## Seen in the iOS 27.0 simulator, inside the same machine

iPhone 17e and iPad mini, light and dark: the guide; then `note.md` opened from outside the app with `simctl openurl`, with Vietnamese, a callout, a table, a formula and code, and the bar above in the colour of the page. `pluginkit` lists `dfoundation.spacedown.safari-extension` as a Safari web extension. The first look showed a white bar above the paper: the page now tells the app its colour, and two checks hold that. The pictures are kept outside git.

Not tested: a real device, the extension inside Safari on iOS, a file that iCloud has to fetch, and the file picker by hand.

## Negative control

```
Command: bash ios/scripts/build-ios.sh --test-page
Exit: 0 (green before the mutation)
Mutation: ReaderController.swift, delete e.preventDefault() so that WebKit gets the tap on a link
Exit: 1 (under the mutation)
Output: FAIL  nothing reached the web (1)
        FAIL  without the policy the web is still shut (1)
        reader-test page: 2 failed
Mutation: ReaderAssets.swift, delete the Content-Security-Policy line
Exit: 1 (under the mutation)
Output: FAIL  the policy of the page holds
        reader-test page: 1 failed
Restore: each mutation was made in a copy of the checkout
Exit: 0 (green without them)
Verdict: RED, as expected
```

## TestFlight: what is there and what is missing

Read on 2026-12-30 with GET requests only. Nothing was created, changed or uploaded.

| Part | State |
|---|---|
| App record 6816358798 | Spacedown, `dfoundation.spacedown`. macOS 1.4.1 waits for review |
| iOS platform of the record | missing: only macOS versions and builds, no TestFlight group |
| Bundle id `dfoundation.spacedown` | there, for all platforms |
| Bundle id `dfoundation.spacedown.safari-extension` | missing |
| `Apple Distribution` identity of W777S7V8TN | in the keychain of this Mac |
| iOS App Store profiles for the two ids | missing, both |
| App Store Connect API key | there: a key item in 1Password that the store scripts read |

`bash ios/scripts/build-ios.sh --archive` stops until the profiles are there: `cannot sign. Missing on this Mac: an App Store profile for dfoundation.spacedown, an App Store profile for dfoundation.spacedown.safari-extension`.

For a maintainer, in this order:

1. App Store Connect, the app Spacedown: add the platform iOS.
2. Developer portal, Identifiers: register the App ID `dfoundation.spacedown.safari-extension`. It needs no capability.
3. Developer portal, Profiles: make one App Store Connect profile for each of the two ids with the Apple Distribution certificate of this Mac, download both and open them.
4. `bash ios/scripts/build-ios.sh --archive` writes `ios/build/Spacedown.ipa`. The build number is the time.
5. Upload it with `xcrun altool --upload-app -t ios -f ios/build/Spacedown.ipa` and the API key, then add an internal group in TestFlight.

## Reproduce

```bash
bash ios/scripts/build-ios.sh --check       # node, xcodegen, Xcode with the iOS SDK
bash ios/scripts/build-ios.sh --test-page   # in a virtual machine only
```
