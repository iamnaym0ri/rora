import CryptoKit
import Foundation
import Security

/// The display credential for conversation notifications (notification
/// contract v2, r5, sections 4 and 7): a read-only bearer for the three display
/// routes, bound by the server to this installation, its attachment revision
/// and the account, valid for 30 days. The app stores it
/// (RoraDevice.setNotificationCredential), asks whether its binding still
/// holds after the web session ends (RoraDevice.notificationBindingStatus) and
/// clears it at logout, at an account change and when the binding is revoked
/// (RoraDevice.clearNotificationState); the notification service extension
/// reads it, and forgets it when the server says its binding was revoked.
///
/// Compiled into both targets. Foundation, Security and CryptoKit only.
struct RoraNotificationCredential: Codable, Equatable {
    /// The contract's routes, pinned: the bearer is sent to these and nowhere
    /// else, whatever a page hands over.
    static let detailsRoute = "/rora/main/push/display"
    static let avatarRoute = "/rora/main/push/display/avatar"
    static let bindingRoute = "/rora/main/push/display/binding"

    let credential: String
    let expiresAt: Date
    let apiOrigin: String
    let detailsPath: String
    let avatarPath: String
    /// r5. Nil when the registration came through a page older than r5 (no
    /// `bindingPath`), and in a credential stored before r5: nothing is
    /// derived, and the binding check answers `unknown`.
    let bindingPath: String?
    let attachmentTag: String

    /// Everything the page hands over is checked before it is stored: a bearer
    /// of the issued form, an https origin with nothing after the host (the
    /// bearer is never sent anywhere else), the contract's routes exactly
    /// (`bindingPath` may be absent) and a 32-hex attachment tag.
    static func validated(credential: String, expiresAt: String, apiOrigin: String,
                          detailsPath: String, avatarPath: String, bindingPath: String = "",
                          attachmentTag: String) -> RoraNotificationCredential? {
        guard credential.hasPrefix("rpd1."), credential.count <= 4096,
              credential.unicodeScalars.allSatisfy({ (33...126).contains($0.value) }),
              let expiry = parseDate(expiresAt),
              let origin = URLComponents(string: apiOrigin), origin.scheme == "https",
              let host = origin.host, !host.isEmpty, origin.user == nil, origin.password == nil,
              origin.path.isEmpty || origin.path == "/", origin.query == nil, origin.fragment == nil,
              detailsPath == detailsRoute, avatarPath == avatarRoute,
              bindingPath.isEmpty || bindingPath == bindingRoute,
              attachmentTag.range(of: "^[0-9a-f]{32}$", options: .regularExpression) != nil
        else { return nil }
        let port = origin.port.map { ":\($0)" } ?? ""
        return RoraNotificationCredential(credential: credential, expiresAt: expiry,
                                          apiOrigin: "https://\(host.lowercased())\(port)",
                                          detailsPath: detailsPath, avatarPath: avatarPath,
                                          bindingPath: bindingPath.isEmpty ? nil : bindingPath,
                                          attachmentTag: attachmentTag)
    }

    /// The details or avatar route for one event. The event id is encoded
    /// strictly (URLQueryItem would leave "&" and "=" as they are).
    func url(_ path: String, event: String) -> URL? {
        let unreserved = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")
        guard let encoded = event.addingPercentEncoding(withAllowedCharacters: unreserved) else { return nil }
        return URL(string: "\(apiOrigin)\(path)?e=\(encoded)")
    }

    /// The binding route (r5), or nil when the registration did not name it.
    var bindingURL: URL? {
        bindingPath.flatMap { URL(string: "\(apiOrigin)\($0)") }
    }

    /// Names this exact credential among others with the same tag (a
    /// reissue under an unchanged attachment revision keeps the tag). Stored
    /// beside it in the keychain, so a revocation removes only the credential
    /// it was about. A digest, never the bearer itself.
    var digest: Data {
        Data(SHA256.hash(data: Data(credential.utf8)))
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
        /// Logout, account change or a revoked binding, and the app has
        /// cleared what that binding showed: pushes still on their way belong
        /// to no one on this phone.
        case cleared
        /// The extension learned that the binding was revoked
        /// (`credential_revoked`) and forgot its credential; the app has not
        /// yet cleared what that binding showed (badge, delivered
        /// notifications, donated conversations). It does at its next chance
        /// (RoraStaleNotifications, notificationBindingStatus), then marks
        /// `cleared`. An older build reading this reads no boundary.
        case revoked
    }
    let state: State
    let generation: Int
    let at: Date

    /// The binding has ended on this phone (cleared, or revoked and about to be).
    var ended: Bool { state != .active }
}

/// What the shared keychain holds, as the extension can see it.
enum RoraNotificationReading: Equatable {
    /// Not readable yet: the phone has not been unlocked since it started.
    case unavailable
    /// No credential. The boundary, when one was ever written.
    case absent(RoraNotificationBoundary?)
    case stored(RoraNotificationCredential, RoraNotificationBoundary?)
}

/// The keychain calls the store makes. Each is atomic, as SecItem's are: an
/// update or a delete applies to the items that match every attribute of its
/// query at that moment, which is what the extension's conditional writes
/// (RoraNotificationStore.forget) rely on. The phone uses SecItem; fixtures
/// run the app's and the extension's steps in every order against an
/// in-memory keychain with the same matching (Tests/NotificationStoreRaces).
protocol RoraKeychain {
    func copy(_ query: [String: Any]) -> (status: OSStatus, data: Data?)
    func update(_ query: [String: Any], _ attributes: [String: Any]) -> OSStatus
    func add(_ attributes: [String: Any]) -> OSStatus
    func delete(_ query: [String: Any]) -> OSStatus
}

struct RoraSystemKeychain: RoraKeychain {
    func copy(_ query: [String: Any]) -> (status: OSStatus, data: Data?) {
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        return (status, item as? Data)
    }

    func update(_ query: [String: Any], _ attributes: [String: Any]) -> OSStatus {
        SecItemUpdate(query as CFDictionary, attributes as CFDictionary)
    }

    func add(_ attributes: [String: Any]) -> OSStatus {
        SecItemAdd(attributes as CFDictionary, nil)
    }

    func delete(_ query: [String: Any]) -> OSStatus {
        SecItemDelete(query as CFDictionary)
    }
}

/// The credential's keychain item and the boundary beside it, in an access
/// group the app and the extension share (`RoraKeychainGroup` in both
/// Info.plists, the same value as their `keychain-access-groups`
/// entitlement). Readable after the first unlock since boot, because a
/// notification can arrive while the phone is locked; never backed up or
/// moved to another device.
///
/// Attributes that let a write be conditional: the credential item carries its
/// attachment tag (label) and its digest (generic); the boundary item carries
/// its generation (label).
enum RoraNotificationStore {
    private static let service = "rora.notifications.display"
    private static let account = "credential"
    private static let boundaryAccount = "boundary"

    /// Replaced only by fixtures.
    static var keychain: RoraKeychain = RoraSystemKeychain()

    static var accessGroup: String? = {
        guard let group = Bundle.main.object(forInfoDictionaryKey: "RoraKeychainGroup") as? String,
              !group.isEmpty, !group.contains("$(") else { return nil }
        return group
    }()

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
              write(data, account: account, label: value.attachmentTag, generic: value.digest) else { return false }
        return mark(.active)
    }

    /// Whether adopting `value` must first clear what the binding before it
    /// showed (r5): a credential for another binding (a different tag), and
    /// any credential while the boundary says revoked (the extension deleted
    /// that binding's credential, so no tag is left to compare, but what it
    /// showed has not been cleared yet). Decided from one reading: the
    /// extension marks `revoked` before it deletes, so a revocation landing
    /// meanwhile is seen either way, as the old tag or as the mark.
    static func mustClear(before value: RoraNotificationCredential, reading: RoraNotificationReading) -> Bool {
        switch reading {
        case .unavailable:
            return false
        case .absent(let boundary):
            return boundary?.state == .revoked
        case .stored(let previous, let boundary):
            return boundary?.state == .revoked || previous.attachmentTag != value.attachmentTag
        }
    }

    /// A protocol 1 registration (`{ credential: null }`): the credential goes,
    /// the boundary stays as it was. True when none is left.
    @discardableResult
    static func dropCredential() -> Bool {
        guard let request = query(account) else { return false }
        let status = keychain.delete(request)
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

    /// The boundary is read before and after the credential: the app writes
    /// them as a pair (clear: boundary then credential; adopt: credential then
    /// boundary), so a boundary that changed in between means the pair was
    /// caught mid-write. Read again; if it keeps changing, report no
    /// credential, which every caller treats as not this account's.
    static func reading() -> RoraNotificationReading {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        var latest: RoraNotificationBoundary?
        for _ in 0..<3 {
            let before = read(boundaryAccount)
            let credential = read(account)
            let boundary = read(boundaryAccount)
            if credential == .locked || boundary == .locked || before == .locked { return .unavailable }
            var known: RoraNotificationBoundary?
            if case .data(let data) = boundary { known = try? decoder.decode(RoraNotificationBoundary.self, from: data) }
            latest = known
            guard before == boundary else { continue }
            if case .data(let data) = credential, let value = try? decoder.decode(RoraNotificationCredential.self, from: data) {
                return .stored(value, known)
            }
            return .absent(known)
        }
        return .absent(latest)
    }

    /// The boundary as last written (nil when never written or unreadable).
    static func boundary() -> RoraNotificationBoundary? {
        guard case .data(let data) = read(boundaryAccount) else { return nil }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        return try? decoder.decode(RoraNotificationBoundary.self, from: data)
    }

    /// The server says this credential's binding was replaced
    /// (`credential_revoked`). The extension heard it about `credential`, read
    /// together with `boundary`, and acts only while neither has changed since,
    /// so a late answer about one binding can never end the next one:
    ///
    /// 1. The boundary becomes `revoked`, only if it is still the one read with
    ///    the credential: one keychain update conditional on its generation
    ///    (or, for a credential stored before boundaries existed, an add that
    ///    fails if any boundary exists). Every adoption and clear by the app
    ///    writes a new generation, so after one of them nothing is marked.
    /// 2. Then the credential goes, only if it is still this exact one: a
    ///    delete matching its tag and digest. A credential adopted since, even
    ///    a reissue under the same tag, stays.
    ///
    /// The app clears what the binding showed at its next chance
    /// (RoraStaleNotifications, notificationBindingStatus), and an adoption
    /// that lands between the two steps sees `revoked` and clears first
    /// (mustClear). Items written by an earlier build carry no generation or
    /// digest; nothing is changed for them, and the push stays minimal.
    static func forget(_ credential: RoraNotificationCredential, readWith boundary: RoraNotificationBoundary?) {
        guard markRevoked(ifStill: boundary), var request = query(account) else { return }
        request[kSecAttrLabel as String] = credential.attachmentTag
        request[kSecAttrGeneric as String] = credential.digest
        _ = keychain.delete(request)
    }

    // MARK: -

    /// Whether the shared item can be written, read back and removed: one half
    /// of advertising `notifications: 2` (the extension being installed is the
    /// other). Uses its own item, so a stored credential is left alone.
    static func storageWorks() -> Bool {
        let probe = "probe"
        let marker = Data(UUID().uuidString.utf8)
        guard write(marker, account: probe), case .data(let back) = read(probe) else { return false }
        if let remove = query(probe) { _ = keychain.delete(remove) }
        return back == marker
    }

    /// The app's boundary writes, each a new generation. The app is the only
    /// writer apart from the extension's conditional `revoked`.
    @discardableResult
    private static func mark(_ state: RoraNotificationBoundary.State) -> Bool {
        var generation = 0
        if case .data(let data) = read(boundaryAccount) {
            generation = decodeBoundary(data)?.generation ?? 0
        }
        guard let data = encodeBoundary(state, generation: generation + 1) else { return false }
        return write(data, account: boundaryAccount, label: String(generation + 1))
    }

    private static func markRevoked(ifStill boundary: RoraNotificationBoundary?) -> Bool {
        guard var match = query(boundaryAccount) else { return false }
        let generation = (boundary?.generation ?? 0) + 1
        guard let data = encodeBoundary(.revoked, generation: generation) else { return false }
        let attributes: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrLabel as String: String(generation),
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        guard let boundary else {
            return keychain.add(match.merging(attributes) { $1 }) == errSecSuccess
        }
        match[kSecAttrLabel as String] = String(boundary.generation)
        return keychain.update(match, attributes) == errSecSuccess
    }

    private static func encodeBoundary(_ state: RoraNotificationBoundary.State, generation: Int) -> Data? {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        return try? encoder.encode(RoraNotificationBoundary(state: state, generation: generation, at: Date()))
    }

    private static func decodeBoundary(_ data: Data) -> RoraNotificationBoundary? {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        return try? decoder.decode(RoraNotificationBoundary.self, from: data)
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
        let answer = keychain.copy(request)
        switch answer.status {
        case errSecSuccess: return answer.data.map(Item.data) ?? .missing
        case errSecInteractionNotAllowed: return .locked
        default: return .missing
        }
    }

    private static func write(_ data: Data, account: String, label: String? = nil, generic: Data? = nil) -> Bool {
        guard let match = query(account) else { return false }
        var update: [String: Any] = [
            kSecValueData as String: data,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
        ]
        if let label { update[kSecAttrLabel as String] = label }
        if let generic { update[kSecAttrGeneric as String] = generic }
        var status = keychain.update(match, update)
        if status == errSecItemNotFound {
            status = keychain.add(match.merging(update) { $1 })
        }
        return status == errSecSuccess
    }
}

/// Whether this installation's notification binding still holds after the web
/// session ended (contract r5, `GET /push/display/binding`, section 4). Only a
/// positive answer moves anything: `revoked` clears, everything unknown keeps.
enum RoraNotificationBinding {
    enum Status: String {
        /// The binding holds: keep the credential and the notifications.
        case active
        /// The credential is older than 30 days: keep the enrollment; the
        /// next registration (it needs a session) refreshes it.
        case expired
        /// Logout, account change, device revoke, revoke-all, password
        /// change, deletion, restriction or downgrade: clear.
        case revoked
        /// No credential stored: nothing to check.
        case none
        /// Offline, timeout, 429, 5xx, `credential_invalid`, no binding route,
        /// or an answer about a binding replaced meanwhile: change nothing.
        case unknown
    }

    /// One request, answered within this or `unknown` (section 7).
    static let timeout: TimeInterval = 4

    /// The table in section 4. `status` is nil for no answer (timeout, offline).
    static func status(httpStatus: Int?, body: Data?) -> Status {
        let object = body.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }
        switch httpStatus {
        case 200:
            return object?["v"] as? Int == 2 && object?["status"] as? String == "active" ? .active : .unknown
        case 401:
            switch object?["code"] as? String {
            case "credential_revoked": return .revoked
            case "credential_expired": return .expired
            default: return .unknown
            }
        default:
            return .unknown
        }
    }
}

/// The display credential goes to the pinned route only: a redirect is not
/// followed, by the extension's details and avatar requests or by the app's
/// binding check. The answer is then the redirect itself, which reads as
/// unavailable (`unknown` for the binding check, generic for the extension).
final class RoraNoRedirects: NSObject, URLSessionTaskDelegate {
    static let shared = RoraNoRedirects()

    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

/// Conversation notification categories (contract r5, section 7). With
/// previews hidden, iOS shows only the category's placeholder, so the unread
/// count lives in the category: one per count 1-9 and one for "9+", worded
/// like the server's generic text. The server puts the one for `n` in
/// `aps.category`; the extension re-sets it from the details' current unread
/// count, and every fallback uses the count-free one, since the payload's
/// count may be stale or not this account's. Apple's `%u` counts the
/// notifications in a thread, and Rora keeps one per conversation, so it
/// cannot stand in for the count. The app registers them at launch.
enum RoraNotificationCategory {
    /// No count: an alert that cannot show one truthfully (any fallback, or
    /// a conversation read elsewhere since).
    static let conversation = "rora.conversation"

    static func forUnread(_ count: Int) -> String {
        switch count {
        case ..<1: return conversation
        case 1...9: return "\(conversation).n\(count)"
        default: return "\(conversation).n9plus"
        }
    }

    static let placeholders: [(identifier: String, text: String)] =
        [(conversation, "You have new messages"), (forUnread(1), "You have 1 new message")]
        + (2...9).map { (forUnread($0), "You have \($0) new messages") }
        + [(forUnread(10), "You have 9+ new messages")]
}
