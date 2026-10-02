import Foundation
import ImageIO
import Intents
import UserNotifications
import os

/// Rora's notification service extension (notification contract v2, r3).
///
/// A v2 conversation push arrives with the generic text ("You have 3 new
/// messages") and no name, picture or message in the payload. Here the phone
/// asks Rora for the conversation's name, wording and picture with the
/// installation's display credential, and shows them as a communication
/// notification. Whenever that cannot finish (no credential, another
/// account's push, expired or revoked, offline, slow, refused, out of time)
/// the generic notification is delivered as sent: a notification is never
/// lost over its details. Every other push (payload v1) passes through
/// untouched.
///
/// The content handler runs exactly once, with the best content available;
/// work still running after that is ignored. Nothing is cached on disk: the
/// picture travels inside the delivered notification. Logs carry outcomes
/// only, never the credential, the event, the conversation key or a URL.
final class NotificationService: UNNotificationServiceExtension {
    private static let log = Logger(subsystem: "com.rorasocial.app.notifications", category: "service")
    /// The hidden-preview text lives on this category (AppDelegate registers it).
    static let category = RoraNotificationCategory.conversation

    private let lock = NSLock()
    private var contentHandler: ((UNNotificationContent) -> Void)?
    private var delivered: UNNotificationContent?
    private var work: Task<Void, Never>?

    override func didReceive(_ request: UNNotificationRequest,
                             withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
        lock.lock()
        self.contentHandler = contentHandler
        delivered = request.content
        lock.unlock()

        switch RoraNotificationPlan.route(userInfo: request.content.userInfo,
                                          credential: RoraNotificationStore.load(), now: Date()) {
        case .asSent:
            finish(request.content, outcome: "as sent")
        case .generic(let dropBadge):
            finish(Self.generic(request.content, dropBadge: dropBadge),
                   outcome: dropBadge ? "generic: another account" : "generic: no usable credential")
        case .fetch(let push, let credential):
            let original = request.content
            let task = Task {
                let (content, outcome) = await Self.enrich(original, push: push, credential: credential)
                self.finish(content, outcome: outcome)
            }
            lock.lock()
            work = task
            lock.unlock()
        }
    }

    override func serviceExtensionTimeWillExpire() {
        // Out of time: the generic notification the push carried.
        lock.lock()
        let fallback = delivered
        work?.cancel()
        lock.unlock()
        if let fallback { finish(Self.generic(fallback, dropBadge: false), outcome: "generic: out of time") }
    }

    private func finish(_ content: UNNotificationContent, outcome: String) {
        lock.lock()
        let handler = contentHandler
        contentHandler = nil
        lock.unlock()
        guard let handler else { return }
        Self.log.info("notification: \(outcome, privacy: .public)")
        handler(content)
    }

    /// A v2 push's own generic text, under the category whose hidden-preview
    /// wording is generic too.
    private static func generic(_ content: UNNotificationContent, dropBadge: Bool) -> UNNotificationContent {
        guard let copy = content.mutableCopy() as? UNMutableNotificationContent else { return content }
        copy.categoryIdentifier = category
        if dropBadge { copy.badge = nil }
        return copy
    }

    // MARK: - Details

    private static func enrich(_ original: UNNotificationContent, push: RoraConversationPush,
                               credential: RoraNotificationCredential) async -> (UNNotificationContent, String) {
        guard let detailsURL = credential.url(credential.detailsPath, event: push.event) else {
            return (generic(original, dropBadge: false), "generic: no details route")
        }
        let session = Self.session()
        defer { session.invalidateAndCancel() }

        let answer = await get(detailsURL, credential: credential, timeout: RoraNotificationPlan.detailsTimeout, session: session)
        let details: RoraDisplayDetails
        switch RoraNotificationPlan.detailsOutcome(status: answer?.status, body: answer?.body) {
        case .render(let value):
            details = value
        case .genericSilent(let badge):
            guard let quiet = generic(original, dropBadge: false).mutableCopy() as? UNMutableNotificationContent else {
                return (generic(original, dropBadge: false), "generic: read elsewhere")
            }
            quiet.sound = nil
            if let badge { quiet.badge = NSNumber(value: badge) }
            return (quiet, "generic, silent: read elsewhere")
        case .genericAndForget:
            RoraNotificationStore.delete()
            return (generic(original, dropBadge: false), "generic: credential revoked")
        case .generic:
            return (generic(original, dropBadge: false), "generic: details \(answer.map { String($0.status) } ?? "unanswered")")
        }
        guard !Task.isCancelled else { return (generic(original, dropBadge: false), "generic: cancelled") }

        var picture: Data?
        var pictureOutcome = "none"
        if details.hasAvatar, let avatarURL = credential.url(credential.avatarPath, event: push.event) {
            let avatar = await get(avatarURL, credential: credential, timeout: RoraNotificationPlan.avatarTimeout, session: session)
            if case .picture(let bytes) = RoraNotificationPlan.avatarOutcome(status: avatar?.status, mimeType: avatar?.mimeType, body: avatar?.body) {
                picture = thumbnail(bytes)
            }
            pictureOutcome = picture == nil ? "icon" : "picture"
        }
        // A group has no sender picture (r2); a DM without one shows the Rora icon.
        let image = details.kind == .group ? nil : (picture.map(INImage.init(imageData:)) ?? roraIcon())

        guard let content = original.mutableCopy() as? UNMutableNotificationContent else {
            return (generic(original, dropBadge: false), "generic: content not copyable")
        }
        content.title = details.title
        content.body = details.body
        content.categoryIdentifier = category
        if let badge = details.badge { content.badge = NSNumber(value: badge) }
        // The payload's thread-id (the conversation key) and, for a quiet
        // update, its passive level and missing sound stay as sent.

        // A group is shown as the conversation itself, never as its latest
        // sender (owner, 2026-10-02): the "sender" here is the conversation.
        let handle = INPersonHandle(value: push.group, type: .unknown)
        let sender = INPerson(personHandle: handle, nameComponents: nil, displayName: details.title,
                              image: image, contactIdentifier: nil, customIdentifier: push.group)
        let intent = INSendMessageIntent(recipients: nil, outgoingMessageType: .outgoingMessageText, content: nil,
                                         speakableGroupName: nil, conversationIdentifier: push.group,
                                         serviceName: nil, sender: sender, attachments: nil)
        let interaction = INInteraction(intent: intent, response: nil)
        interaction.direction = .incoming
        do {
            try await interaction.donate()
        } catch {
            log.info("notification: donation refused")
        }
        do {
            let communication = try content.updating(from: intent)
            return (communication, "\(details.kind.rawValue) details, \(pictureOutcome)")
        } catch {
            // Without the communication style (capability missing): the same
            // name and wording, without the picture.
            return (content, "\(details.kind.rawValue) details, plain")
        }
    }

    private struct Answer {
        let status: Int
        let mimeType: String?
        let body: Data
    }

    /// One bounded GET with the display credential: no cookie, no cache.
    private static func get(_ url: URL, credential: RoraNotificationCredential, timeout: TimeInterval,
                            session: URLSession) async -> Answer? {
        var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: timeout)
        request.httpMethod = "GET"
        request.httpShouldHandleCookies = false
        request.setValue("Bearer \(credential.credential)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json, image/*", forHTTPHeaderField: "Accept")
        do {
            let (body, response) = try await session.data(for: request)
            guard let http = response as? HTTPURLResponse else { return nil }
            return Answer(status: http.statusCode, mimeType: http.mimeType, body: body)
        } catch {
            return nil
        }
    }

    private static func session() -> URLSession {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpCookieStorage = nil
        configuration.httpShouldSetCookies = false
        configuration.urlCache = nil
        configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
        configuration.timeoutIntervalForRequest = RoraNotificationPlan.detailsTimeout
        configuration.timeoutIntervalForResource = RoraNotificationPlan.budget
        configuration.waitsForConnectivity = false
        return URLSession(configuration: configuration)
    }

    /// The picture at notification size, decoded with ImageIO's downsampling
    /// so a large photo never has to fit whole in the extension's memory.
    /// Nil when the bytes are not an image.
    private static func thumbnail(_ bytes: Data) -> Data? {
        guard let source = CGImageSourceCreateWithData(bytes as CFData, nil),
              let image = CGImageSourceCreateThumbnailAtIndex(source, 0, [
                  kCGImageSourceCreateThumbnailFromImageAlways: true,
                  kCGImageSourceCreateThumbnailWithTransform: true,
                  kCGImageSourceThumbnailMaxPixelSize: 256,
              ] as CFDictionary)
        else { return nil }
        let output = NSMutableData()
        guard let destination = CGImageDestinationCreateWithData(output, "public.png" as CFString, 1, nil) else { return nil }
        CGImageDestinationAddImage(destination, image, nil)
        return CGImageDestinationFinalize(destination) ? output as Data : nil
    }

    /// The Rora icon (scripts/mobile/brandAssets.mjs) for a conversation
    /// without a picture of its own.
    private static func roraIcon() -> INImage? {
        guard let url = Bundle.main.url(forResource: "RoraIcon", withExtension: "png"),
              let data = try? Data(contentsOf: url) else { return nil }
        return INImage(imageData: data)
    }
}
