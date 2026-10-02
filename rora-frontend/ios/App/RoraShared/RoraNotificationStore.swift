import Foundation
import Security

/// The display credential for conversation notifications (notification
/// contract v2, r1, sections 4 and 7): a read-only bearer for the two display
/// routes, bound by the server to this installation, its attachment revision
/// and the account, valid for 30 days. The app stores it
/// (RoraDevice.setNotificationCredential) and deletes it at every logout and
/// account change (RoraDevice.clearNotificationState); the notification
/// service extension reads it, and deletes it when the server says it was
/// revoked.
///
/// Compiled into both targets. Foundation and Security only.
struct RoraNotificationCredential: Codable, Equatable {
    let credential: String
    let expiresAt: Date
    let apiOrigin: String
    let detailsPath: String
    let avatarPath: String
    let attachmentTag: String

    /// Everything the page hands over is checked before it is stored: a bearer
    /// of the issued form, an https origin with nothing after the host (the
    /// bearer is never sent anywhere else), the two route shapes and a 32-hex
    /// attachment tag.
    static func validated(credential: String, expiresAt: String, apiOrigin: String,
                          detailsPath: String, avatarPath: String, attachmentTag: String) -> RoraNotificationCredential? {
        guard credential.hasPrefix("rpd1."), credential.count <= 4096,
              credential.unicodeScalars.allSatisfy({ (33...126).contains($0.value) }),
              let expiry = parseDate(expiresAt),
              let origin = URLComponents(string: apiOrigin), origin.scheme == "https",
              let host = origin.host, !host.isEmpty, origin.user == nil, origin.password == nil,
              origin.path.isEmpty || origin.path == "/", origin.query == nil, origin.fragment == nil,
              isRoute(detailsPath), isRoute(avatarPath),
              attachmentTag.range(of: "^[0-9a-f]{32}$", options: .regularExpression) != nil
        else { return nil }
        let port = origin.port.map { ":\($0)" } ?? ""
        return RoraNotificationCredential(credential: credential, expiresAt: expiry,
                                          apiOrigin: "https://\(host.lowercased())\(port)",
                                          detailsPath: detailsPath, avatarPath: avatarPath,
                                          attachmentTag: attachmentTag)
    }

    /// The details or avatar route for one event. The event id is encoded
    /// strictly (URLQueryItem would leave "&" and "=" as they are).
    func url(_ path: String, event: String) -> URL? {
        let unreserved = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")
        guard let encoded = event.addingPercentEncoding(withAllowedCharacters: unreserved) else { return nil }
        return URL(string: "\(apiOrigin)\(path)?e=\(encoded)")
    }

    private static func isRoute(_ path: String) -> Bool {
        path.count <= 200 && path.range(of: "^(/[A-Za-z0-9_-]+)+$", options: .regularExpression) != nil
    }

    static func parseDate(_ value: String) -> Date? {
        let precise = ISO8601DateFormatter()
        precise.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return precise.date(from: value) ?? ISO8601DateFormatter().date(from: value)
    }
}

/// The credential's one keychain item, in an access group the app and the
/// extension share (`RoraKeychainGroup` in both Info.plists, the same value
/// as their `keychain-access-groups` entitlement). Readable after the first
/// unlock since boot, because a notification can arrive while the phone is
/// locked; never backed up or moved to another device. Before that first
/// unlock the extension cannot read it and shows the generic notification.
enum RoraNotificationStore {
    private static let service = "rora.notifications.display"
    private static let account = "credential"

    static var accessGroup: String? {
        guard let group = Bundle.main.object(forInfoDictionaryKey: "RoraKeychainGroup") as? String,
              !group.isEmpty, !group.contains("$(") else { return nil }
        return group
    }

    private static func query(_ account: String) -> [String: Any]? {
        guard let group = accessGroup else { return nil }
        return [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
            kSecAttrAccessGroup as String: group,
        ]
    }

    @discardableResult
    static func save(_ value: RoraNotificationCredential) -> Bool {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        guard let data = try? encoder.encode(value) else { return false }
        return write(data, account: account)
    }

    /// Nil when nothing is stored, or when it cannot be read yet (before the
    /// first unlock since boot).
    static func load() -> RoraNotificationCredential? {
        guard var request = query(account) else { return nil }
        request[kSecReturnData as String] = true
        request[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        guard SecItemCopyMatching(request as CFDictionary, &item) == errSecSuccess, let data = item as? Data else { return nil }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        return try? decoder.decode(RoraNotificationCredential.self, from: data)
    }

    /// True when no credential is left.
    @discardableResult
    static func delete() -> Bool {
        guard let request = query(account) else { return false }
        let status = SecItemDelete(request as CFDictionary)
        return status == errSecSuccess || status == errSecItemNotFound
    }

    /// Whether the shared item can be written, read back and removed: one half
    /// of advertising `notifications: 2` (the extension being installed is the
    /// other). Uses its own item, so a stored credential is left alone.
    static func storageWorks() -> Bool {
        let probe = "probe"
        let marker = Data(UUID().uuidString.utf8)
        guard write(marker, account: probe), var request = query(probe) else { return false }
        request[kSecReturnData as String] = true
        request[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        let readBack = SecItemCopyMatching(request as CFDictionary, &item) == errSecSuccess && (item as? Data) == marker
        if let remove = query(probe) { SecItemDelete(remove as CFDictionary) }
        return readBack
    }

    private static func write(_ data: Data, account: String) -> Bool {
        guard let match = query(account) else { return false }
        let update: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        var status = SecItemUpdate(match as CFDictionary, update as CFDictionary)
        if status == errSecItemNotFound {
            status = SecItemAdd(match.merging(update) { $1 } as CFDictionary, nil)
        }
        return status == errSecSuccess
    }
}

/// The category of every conversation notification. Its hidden-preview
/// wording is generic (the app registers it at launch); the extension sets it.
enum RoraNotificationCategory {
    static let conversation = "rora.conversation"
}
