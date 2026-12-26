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
            showApp()
        }
    }

    private func showApp() {
        NSApp.windows.forEach { $0.alphaValue = 1 }
        Onboarding.start()
    }

    /// A person opens the app while it runs for the Service: from here on it is a normal app, with
    /// its Dock icon, its menu bar and its window.
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
        guard PlaceService.shared.onlyForIt else { return true }
        PlaceService.shared.openedByPerson()
        NSApp.windows.first { $0.contentViewController is ViewController }?.makeKeyAndOrderFront(nil)
        showApp()
        return false
    }

    // The items of the menu bar (Main.storyboard) that are ours.

    @IBAction func openSettings(_ sender: Any?) { SettingsWindow.show() }

    @IBAction func openWelcome(_ sender: Any?) { Onboarding.showWelcome() }

    @IBAction func openHelpPage(_ sender: Any?) {
        NSWorkspace.shared.open(URL(string: "https://spacedown.console.so/support/")!)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return !PlaceService.shared.onlyForIt
    }

}
