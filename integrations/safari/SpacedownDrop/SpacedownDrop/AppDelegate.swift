//
//  AppDelegate.swift
//  SpacedownDrop
//

import Cocoa

@main
class AppDelegate: NSObject, NSApplicationDelegate {

    func applicationWillFinishLaunching(_ notification: Notification) {
        // The window of the storyboard is there before macOS says what it starts the app for.
        NSApp.windows.forEach { $0.alphaValue = 0 }
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        // Release-1 hooks (docs/contract-r1.md): each feature lives in its own file.
        SettingsWindow.install()
        NSApp.servicesProvider = PlaceService.shared
        let start = NSAppleEventManager.shared().currentAppleEvent?.paramDescriptor(forKeyword: AEKeyword(keyAEPropData))
        if start?.enumCodeValue == OSType(keyAELaunchedAsServiceItem) {
            PlaceService.shared.startedForIt()
        } else {
            NSApp.windows.forEach { $0.alphaValue = 1 }
            Onboarding.start()
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return !PlaceService.shared.onlyForIt
    }

}
