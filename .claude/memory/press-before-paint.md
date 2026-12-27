---
name: press-before-paint
description: Chrome refuses an extension when the icon is pressed before the tab shows the new page, and does not make up for it later
metadata:
  type: project
---

`activeTab` is given for a press only once the tab shows the page. A press before the first paint is refused ("Cannot access contents of the page"), also when the address, the history and the text of the page are there already. Trying again from the background script does not help: only a new press does.

**Why:** a test pressed as soon as the tab had its address. On fast machines the paint came first, on the hosted Mac it did not, and the sentence of the extension promised a page that never came.

**How to apply:** before a press in a test, wait for `performance.getEntriesByType('paint').length`, and give every test page something to see. In the extension, never promise that a refused press works later: ask for a new one.
