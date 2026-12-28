---
name: service-starts-the-app
description: A macOS Service starts the whole app; without care its window flashes and it takes the focus. Read the start event, not launchIsDefault.
---

A click on our entry in the Services menu starts Spacedown when it is not running. A window of the storyboard is on the screen before `applicationWillFinishLaunching`, and the app gets active about 0.1 s after `applicationDidFinishLaunching`.

**Why:** `launchIsDefaultUserInfoKey` is false for a Service, but also when the program is started directly, so a normal user could end up without a window. Pictures of the screen missed the flash of 0.1 s; the list of windows with their alpha, read 40 times a second, showed it. `orderOut` of the last window also ends the app before the Service is called, unless `applicationShouldTerminateAfterLastWindowClosed` says no.

**How to apply:** ask the start event (`keyAEPropData` is `keyAELaunchedAsServiceItem`), make a window only after that, none in the storyboard, set the policy to `.prohibited`, and quit after the work (`PlaceService.swift`, `AppDelegate.swift`). Prove it with the front app and the window list over time, in a virtual machine, with the app not running.
