//
//  AppDelegate.swift
//  SpacedownDrop
//

import Cocoa

@main
class AppDelegate: NSObject, NSApplicationDelegate {

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.servicesProvider = PlaceService.shared
        let start = NSAppleEventManager.shared().currentAppleEvent?.paramDescriptor(forKeyword: AEKeyword(keyAEPropData))
        if start?.enumCodeValue == OSType(keyAELaunchedAsServiceItem) {
            PlaceService.shared.startedForIt()
        } else {
            SettingsWindow.start()
        }
    }

    /// A click on the Dock icon, or the app opened again. A window that is there, also one in the
    /// Dock, comes back as it was: macOS does that. Else General opens. When the app runs for the
    /// Service, it is a normal app from here on, with its Dock icon and its menu bar.
    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows: Bool) -> Bool {
        if PlaceService.shared.onlyForIt {
            PlaceService.shared.openedByPerson()
        } else if SettingsWindow.isOpen {
            return true
        }
        SettingsWindow.show(tab: .general)
        return false
    }

    // The items of the menu bar (Main.storyboard) that are ours.

    @IBAction func openGeneral(_ sender: Any?) { SettingsWindow.show(tab: .general) }

    @IBAction func openAbout(_ sender: Any?) { SettingsWindow.show(tab: .about) }

    @IBAction func openHelpPage(_ sender: Any?) { NSWorkspace.shared.open(Links.help) }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return !PlaceService.shared.onlyForIt
    }

}
