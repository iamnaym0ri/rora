import Foundation

/// What the notification service extension decides, kept free of UIKit and
/// Intents so fixtures can exercise it on any Mac (ios/App/Tests/
/// NotificationPlanFixtures, run by scripts/mobile/notificationPlan.test.mjs).
/// Notification contract v2, r5.

/// A v2 conversation push (section 5): string fields under "r".
struct RoraConversationPush: Equatable {
    let event: String
    let attachmentTag: String
    let group: String
    let count: Int
    let alerts: Bool
    let badge: Int?

    /// Nil for anything that is not a well-formed v2 conversation push,
    /// including every v1 push, which the extension leaves exactly as sent.
    init?(userInfo: [AnyHashable: Any]) {
        guard let fields = userInfo["r"] as? [String: Any], fields["v"] as? String == "2",
              let event = fields["e"] as? String, !event.isEmpty, event.count <= 128,
              let tag = fields["a"] as? String, !tag.isEmpty,
              fields["c"] as? String == "directMessages",
              let group = fields["g"] as? String, group.range(of: "^[0-9a-f]{32}$", options: .regularExpression) != nil,
              let count = (fields["n"] as? String).flatMap(Int.init), count >= 0
        else { return nil }
        self.event = event
        attachmentTag = tag
        self.group = group
        self.count = count
        alerts = fields["s"] as? String == "1"
        badge = (fields["b"] as? String).flatMap(Int.init).flatMap { $0 >= 0 ? $0 : nil }
    }
}

/// The display details answer (section 4).
struct RoraDisplayDetails: Equatable {
    enum Kind: String { case dm, group }
    let kind: Kind
    let unread: Int
    let title: String
    let body: String
    let hasAvatar: Bool
    let badge: Int?

    init?(json: Data) {
        guard let object = try? JSONSerialization.jsonObject(with: json) as? [String: Any],
              object["v"] as? Int == 2,
              let kind = (object["kind"] as? String).flatMap(Kind.init(rawValue:)),
              let unread = object["unread"] as? Int, unread >= 0,
              let text = object["text"] as? [String: Any],
              let title = (text["title"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines), !title.isEmpty,
              let body = (text["body"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines), !body.isEmpty
        else { return nil }
        self.kind = kind
        self.unread = unread
        self.title = String(title.prefix(120))
        self.body = String(body.prefix(200))
        hasAvatar = object["avatar"] as? Bool == true
        badge = (object["badge"] as? Int).flatMap { $0 >= 0 ? $0 : nil }
    }
}

enum RoraNotificationPlan {
    /// Details answering later than this are treated as unavailable (section 4).
    /// Each request is held to its limit from start to last byte, so details
    /// and avatar together stay well inside the roughly 30 s iOS gives.
    static let detailsTimeout: TimeInterval = 4
    static let avatarTimeout: TimeInterval = 4
    /// Section 4: "clients cap the read at 2 MB and 4 s".
    static let avatarMaxBytes = 2 * 1024 * 1024
    /// The details are a few hundred bytes of JSON; anything near this is not
    /// an answer to use, and is not read further.
    static let detailsMaxBytes = 64 * 1024

    enum Route: Equatable {
        /// Not a v2 conversation push: delivered exactly as sent.
        case asSent
        /// The push's own generic text, for the account on this phone (its
        /// tag matches a stored credential that has expired): its count,
        /// badge and sound, under the count-free category.
        case generic
        /// Cannot be authorized for the account now on this phone (r5 minimal
        /// fallback): another account's tag, no credential (never stored,
        /// dropped, cleared by a logout or account change, or not readable
        /// before the first unlock), or a credential left behind a clear.
        /// "Rora / You have new messages": no count, badge, sound or
        /// identity. iOS cannot withhold it without Apple's filtering
        /// entitlement, which this extension does not have.
        case minimal
        /// Fetch the details with this credential. The boundary read with it
        /// goes along: a revocation is recorded only if it is still the
        /// current one (RoraNotificationStore.forget).
        case fetch(RoraConversationPush, RoraNotificationCredential, RoraNotificationBoundary?)
    }

    static func route(userInfo: [AnyHashable: Any], reading: RoraNotificationReading, now: Date) -> Route {
        guard let push = RoraConversationPush(userInfo: userInfo) else { return .asSent }
        switch reading {
        case .unavailable, .absent:
            // Nothing to check the push's tag against. Before the first
            // unlock since the phone started the keychain cannot be read; a
            // push queued before a logout or an account change can still
            // arrive; so the payload's count, badge and sound may not be this
            // account's. Not broadened to get an alert out.
            return .minimal
        case .stored(let credential, let boundary):
            guard boundary?.ended != true, push.attachmentTag == credential.attachmentTag else { return .minimal }
            // Expired: generic until the next foreground registration refreshes it.
            guard credential.expiresAt > now else { return .generic }
            return .fetch(push, credential, boundary)
        }
    }

    /// Whether a push that was this account's when its work began still is.
    /// Checked again after the answers arrive, before donating the
    /// conversation and before completing, so a logout or account change in
    /// the meantime cannot bring a name, a picture or a count back.
    static func stillCurrent(_ push: RoraConversationPush, reading: RoraNotificationReading) -> Bool {
        switch reading {
        case .unavailable:
            // Readable when the work began; nothing says it changed.
            return true
        case .absent:
            // No credential now (r5: no credential is minimal). A protocol 1
            // registration carries no tag, so it cannot show that the account
            // stayed the same.
            return false
        case .stored(let credential, let boundary):
            return boundary?.ended != true && credential.attachmentTag == push.attachmentTag
        }
    }

    /// Whether a delivered conversation notification is known not to belong
    /// to the binding now on this phone, so the app removes it when it next
    /// runs (RoraStaleNotifications): every one after a clear or a revoke,
    /// and another binding's. Protocol 1 notifications (no `push`) and the
    /// current binding's stay; an unreadable keychain decides nothing.
    static func isStale(_ push: RoraConversationPush, reading: RoraNotificationReading) -> Bool {
        switch reading {
        case .unavailable: return false
        case .absent(let boundary): return boundary?.ended == true
        case .stored(let credential, let boundary):
            return boundary?.ended == true || push.attachmentTag != credential.attachmentTag
        }
    }

    enum DetailsOutcome: Equatable {
        case render(RoraDisplayDetails)
        /// Enrichment unavailable (credential_invalid or _expired, 429, 5xx,
        /// timeout, offline): the push's own generic text, count-free category.
        case generic
        /// Read on another device since (unread 0, r2): iOS cannot withdraw a
        /// delivered push without the filtering entitlement, so it shows the
        /// generic text without sound, with the server's newer badge if known.
        case genericSilent(badge: Int?)
        /// Not shown to this account (404 unavailable, which never says why):
        /// the minimal fallback (r5).
        case minimal
        /// The minimal fallback, and the stored credential is deleted: its
        /// binding was replaced (logout, account switch, revoke-all,
        /// deletion, restriction, downgrade).
        case minimalAndForget
    }

    /// The table in section 4. `status` is nil for no answer (timeout, offline).
    static func detailsOutcome(status: Int?, body: Data?) -> DetailsOutcome {
        guard let status else { return .generic }
        switch status {
        case 200:
            guard let body else { return .generic }
            if let read = readAnswer(body) { return .genericSilent(badge: read) }
            guard let details = RoraDisplayDetails(json: body), details.unread >= 1 else { return .generic }
            return .render(details)
        case 401:
            // credential_revoked forgets it; credential_expired and
            // credential_invalid only fall back.
            return errorCode(body) == "credential_revoked" ? .minimalAndForget : .generic
        case 404:
            return .minimal
        default:
            // 429, 503 and anything else.
            return .generic
        }
    }

    /// For a v2 answer with `unread: 0`, its badge (nil when unknown); nil for
    /// anything else.
    private static func readAnswer(_ body: Data) -> Int?? {
        guard let object = try? JSONSerialization.jsonObject(with: body) as? [String: Any],
              object["v"] as? Int == 2, object["unread"] as? Int == 0 else { return nil }
        return .some((object["badge"] as? Int).flatMap { $0 >= 0 ? $0 : nil })
    }

    enum AvatarOutcome: Equatable {
        case picture(Data)
        /// No picture to show (204, or the picture could not be used): the
        /// bundled Rora icon.
        case roraIcon
    }

    static func avatarOutcome(status: Int?, mimeType: String?, body: Data?) -> AvatarOutcome {
        guard status == 200, let body, !body.isEmpty, body.count <= avatarMaxBytes,
              let type = mimeType?.lowercased(),
              ["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"].contains(type)
        else { return .roraIcon }
        return .picture(body)
    }

    private static func errorCode(_ body: Data?) -> String? {
        guard let body, let object = try? JSONSerialization.jsonObject(with: body) as? [String: Any] else { return nil }
        return object["code"] as? String
    }
}

/// An answer read up to a byte limit. `body` is nil when the answer was
/// larger: it is then not used at all (the avatar falls back to the Rora icon,
/// the details to the generic text).
struct RoraBoundedAnswer: Equatable {
    let status: Int
    let mimeType: String?
    let body: Data?
}

enum RoraBoundedRead {
    /// One GET, read only as far as `limit` bytes, so an oversized answer is
    /// never held whole in the extension's small memory: a declared length
    /// over the limit ends the read at the headers, and a body that keeps
    /// coming ends at the first byte past the limit; the task is cancelled
    /// either way. Redirects are not followed. Nil when no answer came (the
    /// session's 4 s ran out, offline, cancelled).
    @available(iOS 15.0, macOS 12.0, *)
    static func get(_ request: URLRequest, limit: Int, session: URLSession) async -> RoraBoundedAnswer? {
        do {
            let (bytes, response) = try await session.bytes(for: request, delegate: RoraNoRedirects.shared)
            guard let http = response as? HTTPURLResponse else {
                bytes.task.cancel()
                return nil
            }
            if http.expectedContentLength > Int64(limit) {
                bytes.task.cancel()
                return RoraBoundedAnswer(status: http.statusCode, mimeType: http.mimeType, body: nil)
            }
            var body = Data()
            if http.expectedContentLength > 0 { body.reserveCapacity(Int(http.expectedContentLength)) }
            for try await byte in bytes {
                guard body.count < limit else {
                    bytes.task.cancel()
                    return RoraBoundedAnswer(status: http.statusCode, mimeType: http.mimeType, body: nil)
                }
                body.append(byte)
            }
            return RoraBoundedAnswer(status: http.statusCode, mimeType: http.mimeType, body: body)
        } catch {
            return nil
        }
    }
}
