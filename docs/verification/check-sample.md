# The sample of the app check is not remembered

The app checks who draws previews with a new small sample each time. The extension kept a memory for each one, so 500 checks could push out the memory of a real document. It now reads and writes none for a file named `spacedown-check-<id>.md` in the temporary folder of the app. A document with that name elsewhere keeps its memory.

In the sandbox the app and the extension have different temporary folders, so the extension knows that of the app by its container, `Library/Containers/<app id>/Data/tmp`.

## Green run

```
Command: bash integrations/safari/quick-look/test-host.sh
Exit: 0
Output: ok: the sample of the app check: no memory is read or written
  ok: the sample of the app check takes no place
  ok: a document with that name elsewhere, or another name there, keeps its memory
  host: PASS
  page host: PASS
Verdict: PASS

Command: node integrations/safari/quick-look/test-contract.js
Exit: 0
Output: contract: PASS
Verdict: PASS

Command: node integrations/safari/quick-look/test-render.js
Exit: 0
Output: ql-render: PASS
Verdict: PASS

Command: NO_INSTALL=1 bash integrations/build-safari.sh
Exit: 0
Output: .../Build/Products/Release/Spacedown.app
Verdict: PASS

Command: bash scripts/check.sh
Exit: 0
Output: smoke: all 194 passed
  check: 0 failed
Verdict: PASS
```

## Negative control

```
Command: bash integrations/safari/quick-look/test-host.sh
Exit: 0 (green before the mutation)
Mutation: delete the line with isCheckSample in buildPreviewHTML
Exit: 1 (under the mutation)
Output: FAIL: the sample of the app check: no memory is read or written
  FAIL: the sample of the app check takes no place
  host: 4 FAILED
Restore: git checkout HEAD -- integrations/safari/quick-look/Sources/MarkdownPreviewProvider.swift
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

## Still to be seen in a live panel

The path the extension gets for the sample from the signed, sandboxed app. After a check, the folder `document-memory` must hold no new file.
