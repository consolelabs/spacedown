# Corrections to the facts for the Reading settings

Follow-up to the contract for the Reading settings. A picture whose address holds an HTML entity (`a&amp;b.png` for the file `a&b.png`) was reported as missing. The core now decodes the address before it asks the host, and the preview decodes it before it reads the file.

## Green run

```
Command: node integrations/safari/quick-look/test-contract.js
Exit: 0
Output: ok: the host gets the decoded address of a picture, the key stays as written
  contract: PASS
Verdict: PASS

Command: bash integrations/safari/quick-look/test-host.sh
Exit: 0
Output: ok: a picture whose address holds an entity is found and shown
  host: PASS
Verdict: PASS
```

## Negative control

```
Command: node integrations/safari/quick-look/test-contract.js
Exit: 0 (green before the mutation)
Mutation: in newPage, ask(srcs.map(unescapeHTML)) becomes ask(srcs)
Exit: 1 (under the mutation)
Output: FAIL: the host gets the decoded address of a picture, the key stays as written
Restore: git checkout HEAD -- integrations/safari/quick-look/Resources/ql-render.js
Exit: 0 (green after the restore)
Verdict: RED, as expected
```
