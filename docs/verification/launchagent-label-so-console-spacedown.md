# Verification: default LaunchAgent label so.console.spacedown

Updates `integrations/build-safari.sh`, `integrations/README.md`, and `README.md` so `--with-safari` installs the on-demand helper LaunchAgent under `so.console.spacedown` (and `so.console.spacedown.dev` in Debug) and starts `~/.local/libexec/jobs/so.console.spacedown` (symlink to `~/.local/libexec/spacedown-render`) so macOS System Settings > Login Items displays the job label.

The XPC Mach service stays `dfoundation.spacedown.render` (and `dfoundation.spacedown.render.dev` in Debug) so the compiled Safari extension, render helper binary, and `mach-lookup` entitlement keep matching with no binary rebuild or release.

## Recorded runs

Command: `/bin/bash -n integrations/build-safari.sh`
Exit: 0
Output:
```text
bash -n: ok
```

Command: Release and Debug plist render check (`sed` rules from `integrations/build-safari.sh` + `plutil -lint` + `plistlib` assertion)
Exit: 0
Output:
```text
Release: OK Label=so.console.spacedown ProgramArguments[0]=/tmp/home/.local/libexec/jobs/so.console.spacedown MachServices={'dfoundation.spacedown.render': True}
Debug: OK Label=so.console.spacedown.dev ProgramArguments[0]=/tmp/home/.local/libexec/jobs/so.console.spacedown.dev MachServices={'dfoundation.spacedown.render.dev': True}
```

Command: `bash scripts/check.sh --quick`
Exit: 0
Output:
```text
ok    bash -n on tests/*.sh and the agent scripts
note  --quick: the smoke suite is skipped; run bash scripts/check.sh before you open the PR
ok    render core tests (5 render core tests)
ok    katex-one-test.sh (katex-one-test: 9 passed, 0 failed)
ok    size-budget-test.sh (size-budget-test: 5 passed, 0 failed)
ok    release-notes-test.sh (release-notes-test: 7 passed, 0 failed)
ok    hljs-bundle-test.js (hljs-bundle-test: all passed)
ok    owner check (owners: 46 scripts and workflows, all owned)
ok    pr-shape-test.sh (pr-shape-test: 18 passed, 0 failed)
```

Command: public leak and em/en dash check across `git diff`
Exit: 0
Output:
```text
dash_hits=0 leak_hits=0
```

## NEGATIVE CONTROL

Running the old `origin/main` `sed` expression (`s|>dfoundation\.spacedown\.render<|>so.console.spacedown<|g`) against `integrations/safari/helper/dfoundation.spacedown.render.plist` overwrites the `MachServices` key instead of preserving `dfoundation.spacedown.render`, which breaks XPC lookup from the signed Safari extension:

Command: old `sed` expression + `plistlib` check for `MachServices["dfoundation.spacedown.render"]`
Exit: 0 (assertion confirms old sed drops the required MachServices key)
Output:
```text
NEG_CONTROL old sed preserves MachServices[dfoundation.spacedown.render]=False (got {'so.console.spacedown': True})
```
Verdict: RED, as expected

## Rollback

Revert this PR with `git revert` to restore `AGENT_LABEL="dfoundation.spacedown.render"` and direct `ProgramArguments[0]` in `integrations/build-safari.sh`. No signed app binary, entitlement, or release artifact changes here.

Verdict: PASS
