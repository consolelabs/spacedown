import SwiftUI

@main
struct SpacedownApp: App {
    @State private var reader = ReaderController(assets: Bundle.main.bundleURL.appending(path: "Reader")) { UIApplication.shared.open($0) }

    var body: some Scene {
        WindowGroup {
            RootView(reader: reader)
        }
    }
}
