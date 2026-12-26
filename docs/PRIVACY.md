# Spacedown privacy policy

Spacedown collects no data.

- The Quick Look extension renders the file you preview on your Mac, in process, and asks nothing of the network. It removes scripts, event handlers and script links from the document before showing it. A picture with a web address is not loaded; a box with its address stands in its place.
- The app has no accounts, analytics, crash reporting, advertising or tracking.
- Nothing you preview leaves your Mac.
- From version 1.3, Spacedown marks what is new in a document since you last opened it. For that the Quick Look extension keeps, in its own cache on this Mac, fingerprints of the passages and the times it first showed them, for the 500 documents opened last. The files hold no text and no names; a document is known by a hash of its place and of its file. Turn off **Mark what changed** in Settings, Reading, and they are deleted the next time you preview a document.
- The page the command-line tool writes keeps the same fingerprints and times, and the place where you stopped reading, in the storage of the browser that shows it, for the 500 documents opened last. It holds no text and no names. **Mark what changed** and **Continue where you stopped** turn this off: the next page you make and open deletes what was kept.
- A later version will count the days the app is used, on the Mac only, to decide when to show a license reminder; the count will never leave the Mac.

The optional Safari drop extension and the command-line tool, available when you build from source, also run locally. The command-line tool writes an HTML page and makes no network requests itself. When you open that page, your browser loads the web pictures the document names. So does the private browser that takes a screenshot with `--shot`, unless you add `--offline`.

Questions: open an issue at https://github.com/consolelabs/spacedown/issues.

[Console Labs](https://console.so), 2026.
