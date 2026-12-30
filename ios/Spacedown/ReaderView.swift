import SwiftUI
import WebKit

/// The open document: the page of web/ below one quiet line.
struct ReaderView: View {
    let reader: ReaderController

    var body: some View {
        let paper = reader.isShown ? reader.paper.map { UIColor(cgColor: $0) } ?? .paper : .paper
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                Button("Guide", systemImage: "chevron.backward") { reader.close() }
                Spacer(minLength: 0)
                Button("Open") { reader.isPicking = true }
            }
            .overlay {
                Text(reader.documentName ?? "")
                    .lineLimit(1)
                    .truncationMode(.middle)
                    .padding(.horizontal, 88)
                    .accessibilityAddTraits(.isHeader)
            }
            .font(.subheadline)
            .dynamicTypeSize(...DynamicTypeSize.accessibility1)
            .buttonStyle(QuietButton())
            .padding(.horizontal, 16)
            .foregroundStyle(Color(uiColor: paper.ink))
            WebPage(webView: reader.webView)
                .opacity(reader.isShown ? 1 : 0)
                .ignoresSafeArea(edges: [.bottom, .horizontal])
        }
        .background(Color(uiColor: paper).ignoresSafeArea())
    }
}

private struct WebPage: UIViewRepresentable {
    let webView: WKWebView

    func makeUIView(context: Context) -> WKWebView {
        webView.isOpaque = false // no white flash on dark paper
        return webView
    }

    func updateUIView(_ view: WKWebView, context: Context) {}
}
