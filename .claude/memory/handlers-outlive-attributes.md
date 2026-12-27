---
name: handlers-outlive-attributes
description: In a browser extension, removing onerror or ontoggle from parsed HTML does not remove the handler; show a copy.
---

A content script parsed hostile HTML with DOMParser, removed every `on*` attribute, and put the elements into the page. The attributes were gone, and the handlers still ran in the world of the site.

**Why:** in Chrome a handler attribute belongs to the main world. Removing the attribute from the isolated world of an extension does not find that handler.

**How to apply:** after a cleaning of parsed elements, show `body.cloneNode(true)`: a copy has the attributes and no handlers. Prove a wall alone, with the other one off; with both on, this hole was not seen. `web/extension/src/wall.js`.
