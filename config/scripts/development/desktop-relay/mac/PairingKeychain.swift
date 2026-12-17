import Foundation
import Security
import WebKit

// One local, non-synchronizing login-keychain entry. Never accept a service, account or URL from JS.
struct PairingKeychain: Sendable {
    let testID: UUID?
    private var query: [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: testID == nil ? "local.hylxh999.orca2.relay.resume" : "local.hylxh999.orca2.relay.self-test",
            kSecAttrAccount as String: testID?.uuidString ?? "paired-computer"
        ]
    }
    enum Failure: Error { case notAvailable }
    func read() throws -> String? {
        var selection = query
        selection[kSecReturnData as String] = true
        selection[kSecMatchLimit as String] = kSecMatchLimitOne
        var value: CFTypeRef?
        let status = SecItemCopyMatching(selection as CFDictionary, &value)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let bytes = value as? Data,
              let string = String(data: bytes, encoding: .utf8) else { throw Failure.notAvailable }
        return string
    }
    func save(_ text: String) throws {
        let data = Data(text.utf8)
        guard !data.isEmpty, data.count <= 131072 else { throw Failure.notAvailable }
        let fields = [kSecValueData as String: data]
        var entry = query
        entry[kSecAttrLabel as String] = "Orca2 · Relay"
        entry[kSecValueData as String] = data
        var status = SecItemAdd(entry as CFDictionary, nil)
        if status == errSecDuplicateItem {
            status = SecItemUpdate(query as CFDictionary, fields as CFDictionary)
        }
        guard status == errSecSuccess else { throw Failure.notAvailable }
    }
    func remove() throws {
        let status = SecItemDelete(query as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw Failure.notAvailable }
    }
}

@MainActor
final class PairingHandler: NSObject, WKScriptMessageHandlerWithReply {
    private let entry: URL
    private let store: PairingKeychain
    private let queue = DispatchQueue(label: "local.hylxh999.orca2.keychain")
    init(entry: URL, store: PairingKeychain) {
        self.entry = entry
        self.store = store
    }
    func userContentController(_ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, message.webView?.url == entry,
              message.frameInfo.request.url == entry,
              let body = message.body as? [String: String], let action = body["action"] else {
            replyHandler(nil, "Access denied")
            return
        }
        queue.async { [store] in
            do {
                let result: String?
                switch action {
                case "read": result = try store.read()
                case "save":
                    guard let data = body["data"] else { throw PairingKeychain.Failure.notAvailable }
                    try store.save(data)
                    result = nil
                case "remove":
                    try store.remove()
                    result = nil
                default: throw PairingKeychain.Failure.notAvailable
                }
                DispatchQueue.main.async {
                    if let result { replyHandler(result, nil) } else { replyHandler(NSNull(), nil) }
                }
            } catch {
                DispatchQueue.main.async { replyHandler(nil, "Keychain unavailable") }
            }
        }
    }
}
