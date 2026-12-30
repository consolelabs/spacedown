---
name: compare-with-live-site
description: Comparing the build with spacedown.console.so shows differences that are not real - old headers from the cache, comments taken out, pictures scaled anew
---

Three things look like a difference between `site/dist` and the live site and are none:

- Cloudflare keeps pictures and fonts at its edge with the headers of an older upload. Add a query nobody asked for yet (`?fresh=<number>`) to see today's headers.
- It takes the `email_off` comments out of a page when it serves it. Take them out of both sides before you compare.
- A headless browser scales a large picture a little differently from one shot to the next. Take five shots from each side and compare the sets, not one pair.

**Why:** each one looked like a mistake of the build and cost a round of digging.

**How to apply:** before a deploy, compare file by file with these three in mind. `Cache-Control` of `/read/sw.js` also reads 14400 live and 0 in the file: the zone lifts it (web/README.md).
