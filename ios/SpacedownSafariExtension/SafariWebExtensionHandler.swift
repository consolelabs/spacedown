import Foundation

/// Safari asks for this class. The extension does its work in its own scripts and sends no native
/// message, so an unexpected one gets an empty answer and is neither read nor logged.
final class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {
    func beginRequest(with context: NSExtensionContext) {
        context.completeRequest(returningItems: [], completionHandler: nil)
    }
}
