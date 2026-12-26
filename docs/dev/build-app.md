# Build the app from source

The short version is in [development.md](development.md). This page has every option, what gets installed, and the steps for the Safari extension.

The Quick Look and Safari extensions live in one app bundle, `Spacedown.app`. One script builds, signs (ad hoc) and installs it.

Requirements: Xcode (for `xcodebuild` and `swiftc`) and [XcodeGen](https://github.com/yonaskolb/XcodeGen) (`brew install xcodegen`). `node` is optional: when present, the build first runs the Quick Look render tests.

```bash
integrations/build-safari.sh                # the app with the Quick Look extension only
integrations/build-safari.sh --with-safari  # also the Safari drop extension and its render helper
```

`integrations/build-safari.sh` also copies the CLI and its assets into the app with `scripts/bundle-cli` before signing. `BUNDLE_CLI=0` leaves them out; the Mac App Store build does.

To notarize, sign with a Developer ID (`SIGN_ID`) and set `NOTARIZE=<notarytool keychain profile>`, or an App Store Connect API key with `NOTARY_KEY=<.p8 path> NOTARY_KEY_ID=<id> NOTARY_ISSUER=<issuer>` (headless, same variables as `scripts/release.sh`). Either one triggers notarization and stapling; the key wins when both are set.

| Installed item | Path | When |
|---|---|---|
| `Spacedown.app` | `~/Applications/` | always |
| Render helper (XPC) | `~/.local/libexec/spacedown-render` (launched via `~/.local/libexec/jobs/so.console.spacedown`) | `--with-safari` |
| LaunchAgent `so.console.spacedown` | `~/Library/LaunchAgents/` (Mach service `dfoundation.spacedown.render`) | `--with-safari` |
| `spacedown-open` link | `~/.local/bin/spacedown-open` | `--with-safari` |

## The look of the panel

The Quick Look panel shows the iA look. Its sandboxed webview cannot load fonts installed on the Mac, so the build runs `scripts/build-ql-skin`. That step prepends `@font-face` rules carrying the four vendored iA Writer fonts as base64 data URIs to the skin source (`integrations/safari/quick-look/Resources/ql-reading.css`) and ships the result inside the app. The committed skin stays readable. `SKIN_CSS=<file>` replaces the skin with your own, used as given and not font-embedded. `scripts/build-ql-skin [out.css]` builds the embedded skin by itself.

After the build, select a `.md` file in Finder and press space. If the preview does not appear, enable **Spacedown** under System Settings > General > Login Items & Extensions > Quick Look.

## The Safari drop extension

The Safari extension must be App-Sandboxed to load, and a sandboxed extension cannot run the CLI. It therefore forwards each dropped file over XPC to a small unsandboxed helper, which launchd starts on demand and which exits when idle. To enable the extension after `--with-safari`:

1. Safari > Settings > Developer: tick **Allow unsigned extensions**. An ad hoc signature counts as unsigned, and this setting resets on every Safari restart. A build signed and notarized with a Developer ID (`SIGN_ID` and `NOTARIZE`, see the header of `build-safari.sh`) skips this step; Safari does not list a Developer ID extension that is not notarized.
2. Quit and relaunch Safari.
3. Safari > Settings > Extensions: tick **Spacedown**.
4. Click the toolbar button, then drag a `.md` file onto the drop page.

## Finder and Chromium

`integrations/install.sh` sets up two more entry points: a Finder "Open With" app and a native-messaging host for a Chromium drop extension. See [integrations/README.md](../../integrations/README.md).
