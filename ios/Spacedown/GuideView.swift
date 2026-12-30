import SafariServices
import SwiftUI

/// What the app shows with no document open: how to turn the Safari extension on, and one button.
struct GuideView: View {
    let choose: () -> Void

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 28) {
                Text("Read in Spacedown")
                    .font(.title2.weight(.semibold))
                    .accessibilityAddTraits(.isHeader)
                VStack(alignment: .leading, spacing: 20) {
                    step(1, "Turn on the extension", "Settings > Apps > Safari > Extensions > Spacedown.") {
                        if #available(iOS 26.2, *) {
                            Button("Open Safari settings") {
                                Task { try? await SFSafariSettings.openExtensionsSettings(forIdentifiers: ["dfoundation.spacedown.safari-extension"]) }
                            }
                            .buttonStyle(QuietButton(underlined: true))
                        }
                    }
                    step(2, "Read an article", "In Safari, tap the Page Menu beside the address, then Spacedown. Tap it again to go back.") {}
                }
                .padding(20)
                .frame(maxWidth: .infinity, alignment: .leading)
                .overlay { Rectangle().strokeBorder(Color(uiColor: .ink).opacity(0.22)) }
                VStack(alignment: .leading, spacing: 12) {
                    Button(action: choose) {
                        Text("Open a file")
                            .fontWeight(.medium)
                            .frame(maxWidth: .infinity, minHeight: 50)
                            .foregroundStyle(Color(uiColor: .paper))
                            .background(Color(uiColor: .ink))
                    }
                    .buttonStyle(QuietButton())
                    Text("Markdown and plain text, from Files or iCloud. Nothing you open here leaves your device.")
                        .font(.footnote)
                        .opacity(0.72)
                }
            }
            .padding(24)
            .frame(maxWidth: 480)
            .frame(maxWidth: .infinity)
        }
        .scrollBounceBehavior(.basedOnSize)
        .defaultScrollAnchor(.center, for: .alignment)
        .foregroundStyle(Color(uiColor: .ink))
        .background(Color(uiColor: .paper).ignoresSafeArea())
    }

    private func step(_ number: Int, _ title: LocalizedStringKey, _ text: LocalizedStringKey, @ViewBuilder more: () -> some View) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
            Text(verbatim: "\(number)").monospacedDigit().opacity(0.72)
            VStack(alignment: .leading, spacing: 4) {
                Text(title).fontWeight(.medium)
                Text(text).font(.subheadline).opacity(0.8)
                more()
            }
        }
    }
}
