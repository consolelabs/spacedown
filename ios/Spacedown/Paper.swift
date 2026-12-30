import SwiftUI

/// The colours of the E-ink Paper look (ql-settings.css, eink-paper).
extension UIColor {
    static let paper = UIColor(named: "Paper")!
    static let ink = UIColor { $0.userInterfaceStyle == .dark ? .lightInk : .darkInk }

    private static let darkInk = UIColor(red: 0x11 / 255, green: 0x11 / 255, blue: 0x11 / 255, alpha: 1)
    private static let lightInk = UIColor(red: 0xD8 / 255, green: 0xD7 / 255, blue: 0xD0 / 255, alpha: 1)

    /// The ink to write with on this paper. The page can be dark while the system is light.
    var ink: UIColor {
        UIColor { traits in
            var white: CGFloat = 1
            self.resolvedColor(with: traits).getWhite(&white, alpha: nil)
            return white < 0.5 ? .lightInk : .darkInk
        }
    }
}

/// A button that only dims while it is pressed, and is large enough for a finger.
struct QuietButton: ButtonStyle {
    var underlined = false

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .underline(underlined)
            .frame(minHeight: 44)
            .contentShape(Rectangle())
            .opacity(configuration.isPressed ? 0.5 : 1)
    }
}
