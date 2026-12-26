---
name: passes-after-sanitize
description: Code that edits tags after SD.sanitize must match only the shape the sanitizer writes, walk attributes one by one, decode values it reads and escape values it writes.
---

`SD.sanitize` writes every kept tag as a space, the name, a double-quoted value, repeated. Later passes (local image embedding in the CLI and in the Quick Look provider, the frontmatter extras) still edit those tags with patterns.

**Why:** a loose pattern such as "src, equals, any quote" also matches text inside another attribute's value. What the pass then writes there changes how the browser splits the tag, so clean output stops being clean. A payload list run without a real local image beside the document never reaches that code.

**How to apply:** match the whole attribute list, walk it name by name, and touch only the attribute you mean. Decode a value before you use it as a file path (`&` and `'` are escaped). Escape what you put back. Change text only outside tags. Give the test a real file, so the pass runs. Lookup tables keyed by document names have no prototype.
