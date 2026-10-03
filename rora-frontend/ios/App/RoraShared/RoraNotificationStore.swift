import Foundation
import Security

/// The display credential for conversation notifications (notification
/// contract v2, r4, sections 4 and 7): a read-only bearer for the two display
/// routes, bound by the server to this installation, its attachment revision
/// and the account, valid for 30 days. The app stores it
/// (RoraDevice.setNotificationCredential) and clears it at every logout and
/// account change (RoraDevice.clearNotificationState); the notification
/// service extension reads it, and forgets it when the server says its
/// binding was revoked.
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

/// What the app last told the extension about the account binding. The
/// extension reads it beside the credential, so that a push arriving after
/// an explicit clear (logout, account change) is told apart from one that
/// arrives before the phone has been unlocked since it started, or after a
/// protocol 1 registration dropped the credential.
struct RoraNotificationBoundary: Codable, Equatable {
    enum State: String, Codable {
        /// A credential was stored for the account now signed in.
        case active
        /// Logout, account change or a revoked binding: pushes still on their
        /// way belong to no one on this phone.
        case cleared
    }
    let state: State
    let generation: Int
    let at: Date
}

/// What the shared keychain holds, as the extension can see it.
enum RoraNotificationReading: Equatable {
    /// Not readable yet: the phone has not been unlocked since it started.
    case unavailable
    /// No credential. The boundary, when one was ever written.
    case absent(RoraNotificationBoundary?)
    case stored(RoraNotificationCredential, RoraNotificationBoundary?)
}

/// The credential's keychain item and the boundary beside it, in an access
/// group the app and the extension share (`RoraKeychainGroup` in both
/// Info.plists, the same value as their `keychain-access-groups`
/// entitlement). Readable after the first unlock since boot, because a
/// notification can arrive while the phone is locked; never backed up or
/// moved to another device.
enum RoraNotificationStore {
    private static let service = "rora.notifications.display"
    private static let account = "credential"
    private static let boundaryAccount = "boundary"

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

    // MARK: - The app's side

    /// A protocol 2 registration: the credential, then the boundary that says
    /// it is current. In that order, so an extension reading in between can
    /// only take a current push for a stale one, never the reverse.
    @discardableResult
    static func adopt(_ value: RoraNotificationCredential) -> Bool {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        guard let data = try? encoder.encode(value),
              write(data, account: account, label: value.attachmentTag) else { return false }
        return mark(.active)
    }

    /// A protocol 1 registration (`{ credential: null }`): the credential goes,
    /// the boundary stays as it was. True when none is left.
    @discardableResult
    static func dropCredential() -> Bool {
        guard let request = query(account) else { return false }
        let status = SecItemDelete(request as CFDictionary)
        return status == errSecSuccess || status == errSecItemNotFound
    }

    /// Logout or account change: first the boundary (so an extension already
    /// at work sees it at its next check), then the credential.
    @discardableResult
    static func clear() -> Bool {
        let marked = mark(.cleared)
        return dropCredential() && marked
    }

    // MARK: - The extension's side

    static func reading() -> RoraNotificationReading {
        let credential = read(account)
        let boundary = read(boundaryAccount)
        if credential == .locked || boundary == .locked { return .unavailable }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        var known: RoraNotificationBoundary?
        if case .data(let data) = boundary { known = try? decoder.decode(RoraNotificationBoundary.self, from: data) }
        if case .data(let data) = credential, let value = try? decoder.decode(RoraNotificationCredential.self, from: data) {
            return .stored(value, known)
        }
        return .absent(known)
    }

    /// The server says this binding was replaced (`credential_revoked`). Only
    /// a credential still stored for that binding goes, so a late answer about
    /// an earlier account cannot remove the next one's.
    static func forget(attachmentTag: String) {
        guard var request = query(account) else { return }
        request[kSecAttrLabel as String] = attachmentTag
        if SecItemDelete(request as CFDictionary) == errSecSuccess { mark(.cleared) }
    }

    // MARK: -

    /// Whether the shared item can be written, read back and removed: one half
    /// of advertising `notifications: 2` (the extension being installed is the
    /// other). Uses its own item, so a stored credential is left alone.
    static func storageWorks() -> Bool {
        let probe = "probe"
        let marker = Data(UUID().uuidString.utf8)
        guard write(marker, account: probe), case .data(let back) = read(probe) else { return false }
        if let remove = query(probe) { SecItemDelete(remove as CFDictionary) }
        return back == marker
    }

    @discardableResult
    private static func mark(_ state: RoraNotificationBoundary.State) -> Bool {
        var generation = 0
        if case .data(let data) = read(boundaryAccount) {
            let decoder = JSONDecoder()
            decoder.dateDecodingStrategy = .iso8601
            generation = (try? decoder.decode(RoraNotificationBoundary.self, from: data))?.generation ?? 0
        }
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        guard let data = try? encoder.encode(RoraNotificationBoundary(state: state, generation: generation + 1, at: Date())) else { return false }
        return write(data, account: boundaryAccount)
    }

    private enum Item: Equatable {
        case data(Data)
        case missing
        case locked
    }

    private static func read(_ account: String) -> Item {
        guard var request = query(account) else { return .missing }
        request[kSecReturnData as String] = true
        request[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        switch SecItemCopyMatching(request as CFDictionary, &item) {
        case errSecSuccess: return (item as? Data).map(Item.data) ?? .missing
        case errSecInteractionNotAllowed: return .locked
        default: return .missing
        }
    }

    private static func write(_ data: Data, account: String, label: String? = nil) -> Bool {
        guard let match = query(account) else { return false }
        var update: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        if let label { update[kSecAttrLabel as String] = label }
        var status = SecItemUpdate(match as CFDictionary, update as CFDictionary)
        if status == errSecItemNotFound {
            status = SecItemAdd(match.merging(update) { $1 } as CFDictionary, nil)
        }
        return status == errSecSuccess
    }
}

/// Conversation notification categories. With previews hidden, iOS shows only
/// the category's placeholder, so the unread count lives in the category: one
/// per count 1-9 and one for "9+", worded like the server's generic text
/// (contract section 5). Apple's `%u` counts the notifications in a thread,
/// and Rora keeps one per conversation, so it cannot stand in for the count.
/// The app registers them at launch; the extension picks one per push.
enum RoraNotificationCategory {
    /// No count: an alert that cannot show one truthfully (a stale push, or
    /// a conversation read elsewhere since).
    static let conversation = "rora.conversation"

    static func forUnread(_ count: Int) -> String {
        switch count {
        case ..<1: return conversation
        case 1...9: return "\(conversation).\(count)"
        default: return "\(conversation).9plus"
        }
    }

    static let placeholders: [(identifier: String, text: String)] =
        [(conversation, "You have new messages"), (forUnread(1), "You have 1 new message")]
        + (2...9).map { (forUnread($0), "You have \($0) new messages") }
        + [(forUnread(10), "You have 9+ new messages")]
}
