import Foundation
import UniformTypeIdentifiers

/// One file a person picked: a document as text, or a picture that belongs to one.
struct ReaderFile: Sendable {
    enum Content: Sendable {
        case text(String)
        case picture(Data)
    }

    let name: String
    let content: Content

    var isDocument: Bool {
        if case .text = content { true } else { false }
    }

    enum Failure: LocalizedError {
        case tooLarge(String), notText(String), unreadable(String)

        var errorDescription: String? {
            switch self {
            case .tooLarge(let name): "\(name) is larger than 20 MB."
            case .notText(let name): "\(name) is not a text file."
            case .unreadable(let name): "\(name) cannot be opened."
            }
        }
    }

    /// The limit of the page too (web/src/app.js).
    static let limit = 20_000_000

    /// Reads files away from the main thread: one that lies in iCloud comes down first.
    @concurrent static func read(_ urls: [URL]) async throws -> [ReaderFile] {
        try urls.map(read)
    }

    static func read(_ url: URL) throws -> ReaderFile {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        let name = url.lastPathComponent
        var outcome: Result<Data, Error> = .failure(Failure.unreadable(name)), refused: NSError?
        NSFileCoordinator().coordinate(readingItemAt: url, error: &refused) { place in
            outcome = Result { try bytes(of: place, name: name) }
        }
        let data = try outcome.get()
        if UTType(filenameExtension: url.pathExtension)?.conforms(to: .image) == true {
            return ReaderFile(name: name, content: .picture(data))
        }
        guard let text = decode(data) else { throw Failure.notText(name) }
        return ReaderFile(name: name, content: .text(text))
    }

    private static func bytes(of place: URL, name: String) throws -> Data {
        guard let values = try? place.resourceValues(forKeys: [.fileSizeKey, .isRegularFileKey]), values.isRegularFile == true
        else { throw Failure.unreadable(name) }
        guard values.fileSize ?? 0 <= limit else { throw Failure.tooLarge(name) }
        guard let data = try? Data(contentsOf: place) else { throw Failure.unreadable(name) }
        return data
    }

    /// UTF-8, UTF-16 with its mark, else Windows-1252. nil: this is no text. The page has the same rule.
    static func decode(_ data: Data) -> String? {
        if data.starts(with: [0xFF, 0xFE]) || data.starts(with: [0xFE, 0xFF]) { return String(data: data, encoding: .utf16) }
        if data.prefix(4096).contains(0) { return nil }
        return String(data: data, encoding: .utf8) ?? String(data: data, encoding: .windowsCP1252) ?? String(data: data, encoding: .isoLatin1)
    }
}
