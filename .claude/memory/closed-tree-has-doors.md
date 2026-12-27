---
name: closed-tree-has-doors
description: A closed shadow tree of an extension opens to the site through its own custom element, a window selection, or is=.
---

Our page stands in a closed shadow tree over a site. In Chrome 159 a test site got the tree in three ways: it had defined a custom element with the name of our host, and `attachInternals().shadowRoot` gave the tree; after `getSelection().setBaseAndExtent()` from our script, `getSelection().anchorNode` was our element; and `<p is="x-y">` became an element of the site inside our tree. An `id` of the site was also `self.<name>` for us.

**Why:** closed only means that `host.shadowRoot` is null. The registry of custom elements belongs to the site, and an `is` name stays when its attribute is taken away.

**How to apply:** make the host with `new DOMParser().parseFromString("", "text/html").createElement(...)` and `document.adoptNode`; use `root.getSelection()`; drop elements with `is`; ask `e.isTrusted` before a button acts; read a global of ours with `Object.hasOwn(self, ...)`. Give a library that makes elements `document.cloneNode(true)`, never the live document. See the test "a trap" in `web/extension/test/browser-test.js`.
