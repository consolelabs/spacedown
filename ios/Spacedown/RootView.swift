import SwiftUI
import UniformTypeIdentifiers

struct RootView: View {
    @Bindable var reader: ReaderController

    private static let types: [UTType] = [.plainText, .image] + ["md", "markdown", "mdx"].compactMap { UTType(filenameExtension: $0) }

    var body: some View {
        Group {
            if reader.documentName == nil {
                GuideView { reader.isPicking = true }
            } else {
                ReaderView(reader: reader)
            }
        }
        .fileImporter(isPresented: $reader.isPicking, allowedContentTypes: Self.types, allowsMultipleSelection: true) { result in
            switch result {
            case .success(let urls): reader.open(urls)
            case .failure(let error): reader.failure = error.localizedDescription
            }
        }
        .onOpenURL { reader.open([$0]) }
        .alert(reader.failure ?? "", isPresented: Binding { reader.failure != nil } set: { if !$0 { reader.failure = nil } }) {
            Button("OK") {}
        }
    }
}
