import Foundation

/// What the notification service extension decides, kept free of UIKit and
/// Intents so fixtures can exercise it on any Mac (ios/App/Tests/
/// NotificationPlanFixtures, run by scripts/mobile/notificationPlan.test.mjs).
/// Notification contract v2, r4.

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
    /// The extension's total budget for one notification, of the roughly 30 s
    /// iOS gives it; each request also has its own limit below.
    static let budget: TimeInterval = 25
    /// Details answering later than this are treated as unavailable (section 4).
    static let detailsTimeout: TimeInterval = 4
    static let avatarTimeout: TimeInterval = 4
    static let avatarMaxBytes = 2 * 1024 * 1024

    enum Route: Equatable {
        /// Not a v2 conversation push: delivered exactly as sent.
        case asSent
        /// The push's own generic text, for the account on this phone: its
        /// count, badge and sound (the credential is missing, expired or not
        /// yet readable).
        case generic
        /// Known not to belong to the account now on this phone: another
        /// account's tag, or an explicit clear since (logout, account change,
        /// a revoked binding). The minimal alert: no count, badge, sound or
        /// identity. iOS cannot withhold it without Apple's filtering
        /// entitlement, which this extension does not have.
        case stale
        /// Fetch the details with this credential.
        case fetch(RoraConversationPush, RoraNotificationCredential)
    }

    static func route(userInfo: [AnyHashable: Any], reading: RoraNotificationReading, now: Date) -> Route {
        guard let push = RoraConversationPush(userInfo: userInfo) else { return .asSent }
        switch reading {
        case .unavailable:
            // Before the first unlock since the phone started, nothing can be
            // checked. The server only sends to the binding it holds, so this
            // is most likely the account on the phone: generic, as sent.
            return .generic
        case .absent(let boundary):
            return boundary?.state == .cleared ? .stale : .generic
        case .stored(let credential, let boundary):
            guard boundary?.state != .cleared, push.attachmentTag == credential.attachmentTag else { return .stale }
            // Expired: generic until the next foreground registration refreshes it.
            guard credential.expiresAt > now else { return .generic }
            return .fetch(push, credential)
        }
    }

    /// Whether a push that was this account's when its work began still is.
    /// Checked again after the answers arrive, before donating the
    /// conversation and before completing, so a logout or account change in
    /// the meantime cannot bring a name, a picture or a count back.
    static func stillCurrent(_ push: RoraConversationPush, reading: RoraNotificationReading) -> Bool {
        switch reading {
        case .unavailable:
            return true
        case .absent(let boundary):
            // Dropped by a protocol 1 registration (same account) or cleared.
            return boundary?.state != .cleared
        case .stored(let credential, let boundary):
            return boundary?.state != .cleared && credential.attachmentTag == push.attachmentTag
        }
    }

    enum DetailsOutcome: Equatable {
        case render(RoraDisplayDetails)
        case generic
        /// Read on another device since (unread 0, r2): iOS cannot withdraw a
        /// delivered push without the filtering entitlement, so it shows the
        /// generic text without sound, with the server's newer badge if known.
        case genericSilent(badge: Int?)
        /// Generic, and the stored credential is deleted: its binding was
        /// replaced (logout, account switch, revoke-all, deletion, downgrade).
        case genericAndForget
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
            return errorCode(body) == "credential_revoked" ? .genericAndForget : .generic
        default:
            // 404 unavailable (never says why), 429, 503 and anything else.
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
