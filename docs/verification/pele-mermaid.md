# Offline Mermaid diagrams, 2026-12-20

Personal fork based on 37e325a. Quick Look and CLI HTML use Pele 1.13.0 to draw
Mermaid fences as embedded SVG images. Image mode isolates duplicate IDs and
keeps diagram markup out of the document. DOCX keeps code. Tested on macOS
27.2.1 with Xcode 27.3. The app was built without installing or registering it.

## Green run

```
Command: node integrations/safari/quick-look/test-render.js
Exit: 0
Output: ql-render: PASS
Verdict: PASS

Command: bash tests/smoke.sh --only render,docx,bundle
Exit: 0
Output: smoke: all 38 passed
Verdict: PASS with Pandoc 3.9

Command: NO_INSTALL=1 integrations/build-safari.sh
Exit: 0
Output: build-safari: bundled the spacedown CLI into Contents/Resources/cli
Verdict: PASS
```

The built extension's load list and SD.render ran in a standalone Swift
JSContext. Both that and the bundled CLI produced two diagrams and escaped
the unfinished arrow. The live Finder panel still needs a clean user or VM.
The CLI layout checks showed no page overflow at requested widths 390
(Chrome reported 500), 768, 1470 and 1728. The light screenshot disables
dark media queries on a local copy of the CLI page.

[Before](pele-mermaid/dark-before.png) |
[After, dark](pele-mermaid/dark-after.png) |
[After, light](pele-mermaid/light-after.png)

## Negative control

Ran the new tests with the original renderer and load list before enabling Pele.

```
Command: node integrations/safari/quick-look/test-render.js
Exit: 1
Output: FAIL: Mermaid flowchart, sequence and recovery
Verdict: expected failure

Command: node integrations/safari/quick-look/test-render.js
Exit: 0
Output: ok: Mermaid flowchart, sequence and recovery
Verdict: PASS after enabling the renderer
```

## Local limits

```
Command: scripts/size-budget "$app"
Exit: 1
Output: size-budget: app 3401257 bytes (budget 2800000)
Verdict: FAIL by 601257 bytes. The fork retains the upstream budget.
```

The same local build was 2,663,403 bytes before the change. The vendored JS
is 733,670 bytes. Eight alternating CLI launches per version on a small note
with math gave median elapsed times of 205 ms before and 224 ms after.
These are local observations, not Finder timings. No DMG was created.

## Reproduce

Run the green commands above, setting DEVELOPER_DIR to the Xcode developer
directory for the build. Use the printed app path for the size check.

```sh
app=integrations/safari/SpacedownDrop/build/Build/Products/Release/Spacedown.app
scripts/size-budget "$app"
"$app/Contents/Resources/cli/bin/spacedown" --no-open tests/fixture/mermaid.md
scripts/layout-check tests/fixture/mermaid.md
scripts/layout-check --dark tests/fixture/mermaid.md
```

## Full check

```
Command: bash scripts/check.sh
Exit: 1
Output: ok    smoke suite (/bin/bash tests/smoke.sh) (smoke: all 192 passed)
        FAIL  agent guard test
        check: 1 failed
Verdict: FAIL on the pre-existing guard test for a missing directory.
```

The same guard case failed on the unmodified checkout. The full run used
a temporary Pandoc 3.9 binary. Actionlint was unavailable.

## Finder follow-up

After the no-install build, the fork owner requested a local installation.
PluginKit confirmed Spacedown 1.2.0 was the enabled Quick Look provider.
The owner opened the Mermaid fixture in Finder and confirmed it worked.
The screenshots above are from the CLI browser preview.
