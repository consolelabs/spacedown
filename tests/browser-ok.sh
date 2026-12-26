#!/usr/bin/env bash
# browser-ok.sh: may a test open a browser here, hidden or not? Every test that opens one asks first.
#   exit 0  yes: a test machine (a macOS guest), CI, not a Mac, or SPACEDOWN_TEST_BROWSER names one
#   exit 1  no: a real Mac, where somebody works. Prints the skip line for the test to show.
[ -z "${CI:-}${SPACEDOWN_TEST_BROWSER:-}" ] || exit 0
[ "$(PATH="$PATH:/usr/sbin" sysctl -n kern.hv_vmm_present 2>/dev/null)" = 0 ] || exit 0
echo "skip: a test opens no browser on a real Mac; scripts/mac-check.sh runs this part in a test machine"
exit 1
