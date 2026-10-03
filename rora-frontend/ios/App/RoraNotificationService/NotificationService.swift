import Foundation
import ImageIO
import Intents
import UserNotifications
import os

/// Rora's notification service extension (notification contract v2, r5).
///
/// A v2 conversation push arrives with the generic text ("You have 3 new
/// messages") and no name, picture or message in the payload. Here the phone
/// asks Rora for the conversation's name, wording and picture with the
/// installation's display credential, and shows them as a communication
/// notification. Every other push (payload v1) passes through untouched.
///
/// What a v2 push becomes:
/// - **Enriched:** the details answered for the account on this phone, under
///   the category for their current unread count.
/// - **Generic, as sent:** enrichment could not finish for this account's own
///   push (expired credential, offline, slow, refused): the push's own text,
///   count, badge and sound, under the count-free category. A notification is
///   never lost over its details.
/// - **Minimal:** the push cannot be authorized for the account now on this
///   phone (another account's tag; no credential, including before the first
///   unlock; a logout, account change or revoked binding since; `404`).
///   "Rora / You have new messages", with no count, badge, sound, picture or
///   identity. iOS shows it anyway: withholding it needs Apple's filtering
///   entitlement, which this extension does not have.
///
/// The account binding is checked when the push arrives and again after the
/// answers, before donating the conversation and before completing, so a
/// logout in the meantime cannot bring a name, a picture or a count back.
/// The content handler runs exactly once; work still running after that is
/// ignored. Nothing is cached on disk. Logs carry outcomes only, never the
/// credential, the event, the conversation key or a URL.
final class NotificationService: UNNotificationServiceExtension {
    private static let log = Logger(subsystem: "com.rorasocial.app.notifications", category: "service")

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

        let original = request.content
        switch RoraNotificationPlan.route(userInfo: original.userInfo, reading: RoraNotificationStore.reading(), now: Date()) {
        case .asSent:
            finish(original, outcome: "as sent")
        case .generic:
            finish(Self.generic(original), outcome: "generic: credential expired")
        case .minimal:
            finish(Self.minimal(original), outcome: "minimal: not authorized for this account")
        case .fetch(let push, let credential):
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
        // Out of time: the generic notification the push carried, unless it
        // stopped being this account's meanwhile.
        lock.lock()
        let original = delivered
        work?.cancel()
        lock.unlock()
        guard let original else { return }
        if let push = RoraConversationPush(userInfo: original.userInfo),
           !RoraNotificationPlan.stillCurrent(push, reading: RoraNotificationStore.reading()) {
            finish(Self.minimal(original), outcome: "minimal: out of time, no longer this account's")
        } else {
            finish(Self.generic(original), outcome: "generic: out of time")
        }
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

    // MARK: - Content

    /// The push's own generic text. Badge, sound and level stay as sent; the
    /// category is the count-free one, since the payload's count (the one the
    /// server put in `aps.category`) may be stale by now. v1 pushes never
    /// come here.
    private static func generic(_ content: UNNotificationContent) -> UNNotificationContent {
        guard let copy = content.mutableCopy() as? UNMutableNotificationContent else { return content }
        copy.categoryIdentifier = RoraNotificationCategory.conversation
        return copy
    }

    /// For a push that belongs to no one on this phone now. Built fresh, so
    /// nothing of the original's text, count, badge, sound or attachments
    /// survives. The data stays, and the app checks it against the current
    /// account before a tap goes anywhere.
    private static func minimal(_ original: UNNotificationContent) -> UNNotificationContent {
        let content = UNMutableNotificationContent()
        content.title = "Rora"
        content.body = "You have new messages"
        content.userInfo = original.userInfo
        content.threadIdentifier = original.threadIdentifier
        content.categoryIdentifier = RoraNotificationCategory.conversation
        content.sound = nil
        content.badge = nil
        if #available(iOS 15.0, *) {
            content.interruptionLevel = .passive
            content.relevanceScore = 0
        }
        return content
    }

    private static func stillCurrent(_ push: RoraConversationPush) -> Bool {
        RoraNotificationPlan.stillCurrent(push, reading: RoraNotificationStore.reading())
    }

    // MARK: - Details

    private static func enrich(_ original: UNNotificationContent, push: RoraConversationPush,
                               credential: RoraNotificationCredential) async -> (UNNotificationContent, String) {
        guard let detailsURL = credential.url(credential.detailsPath, event: push.event) else {
            return (generic(original), "generic: no details route")
        }
        let session = Self.session()
        defer { session.invalidateAndCancel() }

        let answer = await get(detailsURL, credential: credential, timeout: RoraNotificationPlan.detailsTimeout, session: session)
        let details: RoraDisplayDetails
        switch RoraNotificationPlan.detailsOutcome(status: answer?.status, body: answer?.body) {
        case .render(let value):
            details = value
        case .genericSilent(let badge):
            guard stillCurrent(push) else { return (minimal(original), "minimal: cleared during details") }
            guard let quiet = original.mutableCopy() as? UNMutableNotificationContent else {
                return (generic(original), "generic: read elsewhere")
            }
            // Read on another device since: no count to show and nothing to
            // sound; the server's newer total when it knows one.
            quiet.categoryIdentifier = RoraNotificationCategory.conversation
            quiet.sound = nil
            if let badge { quiet.badge = NSNumber(value: badge) }
            return (quiet, "generic, silent: read elsewhere")
        case .minimalAndForget:
            RoraNotificationStore.forget(attachmentTag: credential.attachmentTag)
            return (minimal(original), "minimal: credential revoked")
        case .minimal:
            return (minimal(original), "minimal: details unavailable")
        case .generic:
            guard stillCurrent(push) else { return (minimal(original), "minimal: cleared during details") }
            return (generic(original), "generic: details \(answer.map { String($0.status) } ?? "unanswered")")
        }
        guard !Task.isCancelled else { return (generic(original), "generic: cancelled") }
        guard stillCurrent(push) else { return (minimal(original), "minimal: cleared during details") }

        var picture: Data?
        var pictureOutcome = "none"
        if details.kind == .dm, details.hasAvatar, let avatarURL = credential.url(credential.avatarPath, event: push.event) {
            let avatar = await get(avatarURL, credential: credential, timeout: RoraNotificationPlan.avatarTimeout, session: session)
            if case .picture(let bytes) = RoraNotificationPlan.avatarOutcome(status: avatar?.status, mimeType: avatar?.mimeType, body: avatar?.body) {
                picture = thumbnail(bytes)
            }
            pictureOutcome = picture == nil ? "icon" : "picture"
        }
        // A group has no sender picture (r2); a DM without one shows the Rora icon.
        let image = details.kind == .group ? nil : (picture.map(INImage.init(imageData:)) ?? roraIcon())

        guard let content = original.mutableCopy() as? UNMutableNotificationContent else {
            return (generic(original), "generic: content not copyable")
        }
        content.title = details.title
        content.body = details.body
        content.categoryIdentifier = RoraNotificationCategory.forUnread(details.unread)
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

        // Nothing identifying is handed to iOS for an account that has gone.
        guard stillCurrent(push) else { return (minimal(original), "minimal: cleared before donation") }
        let interaction = INInteraction(intent: intent, response: nil)
        interaction.direction = .incoming
        do {
            try await interaction.donate()
        } catch {
            log.info("notification: donation refused")
        }
        let enriched: UNNotificationContent
        let outcome: String
        do {
            enriched = try content.updating(from: intent)
            outcome = "\(details.kind.rawValue) details, \(pictureOutcome)"
        } catch {
            // Without the communication style (capability missing): the same
            // name and wording, without the picture.
            enriched = content
            outcome = "\(details.kind.rawValue) details, plain"
        }
        guard stillCurrent(push) else {
            // The account went while the conversation was being donated: the
            // app's clear may already have deleted the donations, so this
            // one goes here.
            try? await INInteraction.delete(with: [interaction.identifier])
            return (minimal(original), "minimal: cleared before completion")
        }
        return (enriched, outcome)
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
            let (body, response) = try await session.data(for: request, delegate: NoRedirects.shared)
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
        // Per request, from start to the last byte: a slow answer that keeps
        // trickling cannot hold the notification past its 4 s.
        configuration.timeoutIntervalForResource = RoraNotificationPlan.detailsTimeout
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

/// The bearer goes to the pinned route only: a redirect is not followed (the
/// answer is the redirect itself, which reads as unavailable).
private final class NoRedirects: NSObject, URLSessionTaskDelegate {
    static let shared = NoRedirects()

    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}
