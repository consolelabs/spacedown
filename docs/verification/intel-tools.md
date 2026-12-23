# Intel job tools come from upstream releases

The `intel` CI job installed its tools with Homebrew, which has no Intel bottles any more: it compiled from source and ran into the 15 minute limit before any repo step (run 51288246471). `scripts/ci-intel-tools.sh` now takes XcodeGen 2.49.1 and pandoc 3.15 from their release zips and builds entr 5.9 from its source archive, each pinned and checked against its SHA-256. entr stays because the smoke suite skips its `--watch` check without it.

## Green run

Run on an Apple silicon Mac (the pandoc binary is x86_64). The Intel runner's own result is in the PR body.

```
Command: bash scripts/ci-intel-tools.sh "$dir/tools", then the version of each tool
Exit: 0
Output: ci-intel-tools: xcodegen.zip matches its SHA-256
        ci-intel-tools: pandoc.zip matches its SHA-256
        ci-intel-tools: entr.tar.gz matches its SHA-256
        Version: 2.49.1
        pandoc 3.15
        release: 5.9
Verdict: PASS
```

```
Command: bash scripts/check.sh
Exit: 0
Output: ok    smoke suite (/bin/bash tests/smoke.sh) (smoke: all 192 passed)
        check: 0 failed
Verdict: PASS
```

## Negative control

A `curl` shim downloads each file for real, then appends one byte to it.

```
Command: PATH="$dir/shim:$PATH" bash scripts/ci-intel-tools.sh "$dir/bad"
Exit: 0 (green without the shim)
Mutation: one byte appended to the downloaded file
Exit: 1 (under the mutation)
Output: shasum: WARNING: 1 computed checksum did NOT match
        ci-intel-tools: SHA-256 mismatch for xcodegen.zip
        (no file installed in $dir/bad/bin)
Restore: run again without the shim
Exit: 0 (green after the restore)
Verdict: RED, as expected
```

## Reproduce

```sh
dir=$(mktemp -d)
bash scripts/ci-intel-tools.sh "$dir/tools"
mkdir "$dir/shim"
printf '%s\n' '#!/bin/bash' '/usr/bin/curl "$@" || exit' \
  'while [ $# -gt 0 ]; do [ "$1" = -o ] && printf x >> "$2"; shift; done' > "$dir/shim/curl"
chmod +x "$dir/shim/curl"
PATH="$dir/shim:$PATH" bash scripts/ci-intel-tools.sh "$dir/bad"
```

## The `--shot --offline` smoke check

With the tools fixed, the Intel job reached one red check: `--shot --offline: online rc=0 offline rc=0, PNGs identical or missing`, on two attempts. The check waited 5 seconds for its local image server, and `http.server.HTTPServer` does a reverse name lookup (`socket.getfqdn()`) before it writes the port. The server is now a `socketserver.TCPServer` (no lookup), the wait ends at the port file and allows 60 seconds, a server that never starts fails with its own message, and the check counts the red pixels of each PNG.

Cause, reproduced with the old check (a scratch copy of `tests/smoke.sh` whose server sleeps 40 seconds in `getfqdn`):

```
Command: bash tests/_scratch.sh --only shot
Exit: 1
Output:   FAIL: --shot --offline: online rc=0 offline rc=0, PNGs identical or missing
          smoke: 8 passed, 1 FAILED
Verdict: the same line as on the Intel runner
```

Green run:

```
Command: bash scripts/check.sh
Exit: 0
Output: ok    smoke suite (/bin/bash tests/smoke.sh) (smoke: all 192 passed)
        check: 0 failed
Verdict: PASS
```

Negative controls, each in a scratch copy that was removed afterwards:

```
Command: bash tests/_noblock.sh --only shot
Mutation: the CLI's --offline resolver rule replaced with a no-op
Exit: 1 (under the mutation)
Output:   FAIL: --shot --offline: online rc=0 red=20000, offline rc=0 red=20000
Restore: run tests/smoke.sh as committed
Exit: 0 (green after the restore)
Verdict: RED, as expected

Command: bash tests/_dead.sh --only shot
Mutation: the image server exits before it listens
Exit: 1 (under the mutation)
Output:   FAIL: --shot --offline: the local image server never started (no port file)
Verdict: RED, as expected
```

The fixed check also passes with `getfqdn` slowed to 40 seconds (`smoke: all 9 passed`).
