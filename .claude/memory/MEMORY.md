# Repo lessons

Each line is one lesson that cost time once. Read the note before you do the work it covers. Add a note in the PR that paid for it: `AGENTS.md`, section "Lessons".

- [bash 3.2 misparses a heredoc in $( )](bash-32-heredoc-in-subshell.md): macOS `/bin/bash` is 3.2 and CI uses it; write the heredoc to a temp file first, and avoid `mapfile` and associative arrays.
- [The Finder panel runs no scripts](panel-runs-no-scripts.md): the Quick Look preview is HTML with JavaScript off; a feature that needs a key event or a script cannot work there, so build it at render time with CSS.
- [build-safari.sh installs unless NO_INSTALL=1](build-safari-installs-by-default.md): without the flag it installs and registers the app on the Mac you work on; use the flag, and check the live panel in a VM or a clean user.
- [Guards match command text](guards-match-command-text.md): the agent hook sees command text only; do not hide a command from it, review and CI are the second line.
- [Passes after the sanitizer read its exact shape](passes-after-sanitize.md): a loose tag pattern after `SD.sanitize` can match text inside an attribute value; walk the attributes, decode what you read, escape what you write.
- [A Service starts the whole app](service-starts-the-app.md): its window flashes and it takes the focus; ask the start event, not `launchIsDefault`, and prove it with the window list, not with pictures.
- [A pattern with ^ still walks the whole text](anchored-patterns-scan.md): the preview runs scripts without a compiler, and before macOS 27.3 an anchored pattern tries every place; use sticky patterns on long text and measure with `jsc --useJIT=false`.
- [CSS anchors can hang the preview](css-anchors-hang-preview.md): `position-try-fallbacks` loops for good on macOS 27.3.1; place a box with plain absolute positioning, and look at the CPU at the corners of a small window.
- [Handlers outlive their attributes](handlers-outlive-attributes.md): in an extension, taking `onerror` off parsed HTML leaves the handler alive in the world of the site; show a copy, and test each wall alone.
- [A closed tree has doors](closed-tree-has-doors.md): a custom element of the site, a window selection or `is=` hands it our closed shadow tree; make the host in a parsed document, and give a library a copy of the page.
- [A covered window stands still](covered-window-stands-still.md): a tab left open by a browser test hides the next window, and its timers come seconds late; close every tab, and let no page wait for a timer alone.
- [A press before the first paint is refused](press-before-paint.md): Chrome lets an extension in only once the tab shows the page, and never makes up for it; ask for a new press, and wait for the paint in tests.
- [The room of a scroll bar stays](scroll-bar-room-stays.md): `scrollbar-gutter` holds with hidden bars and Chrome leaves it out of `100vw`; run the browser tests with the bar set to Always too.
- [Comparing with the live site](compare-with-live-site.md): the edge keeps old headers, `email_off` comments go, and pictures scale anew at each shot; none of it is a fault of the build.
- [Count the work, not the clock](count-work-not-clock.md): a speed test that reads the clock goes red, or hides a fault, when other programs come and go; count processor time, and prove it under bursts of load.
