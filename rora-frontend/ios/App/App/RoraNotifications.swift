import Capacitor
import Intents
import UIKit
import UserNotifications

/// Conversation notifications (notification contract v2, r5, section 7): the
/// RoraDevice methods the page calls. The notification service extension
/// (RoraNotificationService) reads what setNotificationCredential stores.
extension RoraDevicePlugin {
    /// `notifications: 2` only when this build carries the extension and the
    /// shared credential storage works; otherwise 1, and the server keeps
    /// sending this phone the generic v1 notifications.
    @objc func notificationCapabilities(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.trusted(call) else { return }
            let installed = Bundle.main.builtInPlugInsURL.map {
                FileManager.default.fileExists(atPath: $0.appendingPathComponent("RoraNotificationService.appex").path)
            } ?? false
            let storage = RoraNotificationStore.storageWorks()
            call.resolve([
                "notifications": installed && storage ? 2 : 1,
                "extension": installed,
                "credentialStorage": storage,
            ])
        }
    }

    /// `registration.display` from the server, handed straight over (the page
    /// keeps no copy), with the registration's attachment tag.
    /// `{ credential: null }` (a protocol 1 registration) deletes what is stored.
    /// A credential for another binding than the one stored (a different tag)
    /// first clears everything the stored one showed (r5): a new tag is a new
    /// binding, even when the page could not know the previous account (a
    /// cold start after the session ended). So does any credential arriving
    /// while the boundary says revoked: the extension already deleted that
    /// binding's credential, so there is no tag left to compare, but what it
    /// showed has not been cleared yet.
    @objc func setNotificationCredential(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.trusted(call) else { return }
            if call.getString("credential") == nil {
                if RoraNotificationStore.dropCredential() { call.resolve() } else { call.reject("Notification credential not deleted") }
                return
            }
            guard let value = RoraNotificationCredential.validated(
                credential: call.getString("credential") ?? "",
                expiresAt: call.getString("expiresAt") ?? "",
                apiOrigin: call.getString("apiOrigin") ?? "",
                detailsPath: call.getString("detailsPath") ?? "",
                avatarPath: call.getString("avatarPath") ?? "",
                bindingPath: call.getString("bindingPath") ?? "",
                attachmentTag: call.getString("attachmentTag") ?? ""
            ) else {
                call.reject("Invalid notification credential")
                return
            }
            var replacing = RoraNotificationStore.boundary()?.state == .revoked
            if case .stored(let previous, _) = RoraNotificationStore.reading(), previous.attachmentTag != value.attachmentTag {
                replacing = true
            }
            if replacing {
                // Its keychain part is done when this returns, so nothing can
                // run between the clear and the adoption below.
                Self.clearEverything { _ in }
            }
            if RoraNotificationStore.adopt(value) { call.resolve() } else { call.reject("Notification credential not stored") }
        }
    }

    /// At logout, at every account change, at a restriction and when the
    /// binding is known to be revoked (never on a web-session 401/440 alone,
    /// r5): the credential goes, Rora's delivered notifications go (with the
    /// names and pictures they show), the icon badge clears, the
    /// conversations donated to iOS for those notifications are deleted, and
    /// no conversation counts as open. No picture is kept anywhere else.
    @objc func clearNotificationState(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.trusted(call) else { return }
            Self.clearEverything { cleared in call.resolve(["credentialCleared": cleared]) }
        }
    }

    /// After the web session ended (r5, section 8): does this installation's
    /// notification binding still hold? One GET to the binding route the
    /// registration named, with the stored credential, no cookie, 4 s; the
    /// credential never crosses the bridge. `revoked` clears everything here,
    /// before answering, so the cleanup never depends on the page staying
    /// alive. An answer about a binding replaced or cleared meanwhile changes
    /// nothing and reads `unknown`, so a late answer cannot clear the next
    /// account's.
    @objc func notificationBindingStatus(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.trusted(call) else { return }
            // Asked only once the web session has ended, when no conversation
            // can be on screen: a key the page could not withdraw (it was
            // replaced by the sign-in page first) must not keep silencing
            // that conversation while the app is in front.
            RoraForegroundPresentation.setActiveConversation(nil)
            // The extension already heard `credential_revoked` for this
            // binding: clear what it showed now, and say so.
            if RoraNotificationStore.boundary()?.state == .revoked {
                Self.clearEverything { _ in call.resolve(["status": RoraNotificationBinding.Status.revoked.rawValue]) }
                return
            }
            let asked: RoraNotificationCredential
            let generation: Int?
            switch RoraNotificationStore.reading() {
            case .unavailable:
                call.resolve(["status": RoraNotificationBinding.Status.unknown.rawValue]); return
            case .absent:
                call.resolve(["status": RoraNotificationBinding.Status.none.rawValue]); return
            case .stored(let credential, let boundary):
                // A credential left behind a clear belongs to no one.
                guard boundary?.ended != true else {
                    call.resolve(["status": RoraNotificationBinding.Status.none.rawValue]); return
                }
                asked = credential
                generation = boundary?.generation
            }
            guard let url = asked.bindingURL else {
                call.resolve(["status": RoraNotificationBinding.Status.unknown.rawValue]); return
            }
            var request = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData,
                                     timeoutInterval: RoraNotificationBinding.timeout)
            request.httpMethod = "GET"
            request.httpShouldHandleCookies = false
            request.setValue("Bearer \(asked.credential)", forHTTPHeaderField: "Authorization")
            request.setValue("application/json", forHTTPHeaderField: "Accept")
            let session = URLSession(configuration: Self.bindingSessionConfiguration(),
                                     delegate: RoraNoRedirects.shared, delegateQueue: nil)
            session.dataTask(with: request) { body, response, _ in
                session.finishTasksAndInvalidate()
                let status = RoraNotificationBinding.status(httpStatus: (response as? HTTPURLResponse)?.statusCode, body: body)
                DispatchQueue.main.async {
                    guard case .stored(let current, let boundary) = RoraNotificationStore.reading(), current == asked,
                          boundary?.generation == generation, boundary?.ended != true else {
                        call.resolve(["status": RoraNotificationBinding.Status.unknown.rawValue]); return
                    }
                    guard status == .revoked else { call.resolve(["status": status.rawValue]); return }
                    Self.clearEverything { _ in call.resolve(["status": status.rawValue]) }
                }
            }.resume()
        }
    }

    /// No cookie store, no cache, nothing waiting for a network: the binding
    /// check answers within its 4 s or reads `unknown`. With RoraNoRedirects
    /// as the session's delegate, a redirect is its own answer (`unknown`).
    private static func bindingSessionConfiguration() -> URLSessionConfiguration {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.httpCookieStorage = nil
        configuration.httpShouldSetCookies = false
        configuration.urlCache = nil
        configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
        configuration.timeoutIntervalForRequest = RoraNotificationBinding.timeout
        configuration.timeoutIntervalForResource = RoraNotificationBinding.timeout
        configuration.waitsForConnectivity = false
        return configuration
    }

    /// What clearNotificationState removes. The boundary goes first
    /// (RoraNotificationStore.clear), so an extension already enriching a push
    /// sees the account gone at its next check and cannot bring a name,
    /// picture or count back; then the delivered notifications, the badge and
    /// the donated conversations. The keychain part is done when this
    /// returns; `completion` follows the rest. Main thread.
    ///
    /// An extension that passed its last check just before the clear can
    /// still post, set a badge or donate after it (it runs for up to about
    /// 30 s). So the sweep runs again 5 s and 30 s later: stale notifications,
    /// the donations, and the badge unless the page has set one since
    /// (RoraBadgeFence). When a new binding was adopted meanwhile (an account
    /// change on this phone), the sweep still removes what is not the new
    /// binding's, and only the previous binding's donations are deleted.
    static func clearEverything(completion: @escaping (Bool) -> Void) {
        RoraForegroundPresentation.setActiveConversation(nil)
        var previousTag: String?
        if case .stored(let previous, _) = RoraNotificationStore.reading() { previousTag = previous.attachmentTag }
        let cleared = RoraNotificationStore.clear()
        RoraBadgeFence.cleared()
        UNUserNotificationCenter.current().removeAllDeliveredNotifications()
        let clearedGeneration = RoraNotificationStore.boundary()?.generation
        for delay in [5.0, 30.0] {
            DispatchQueue.main.asyncAfter(deadline: .now() + delay) {
                RoraStaleNotifications.sweep()
                if let boundary = RoraNotificationStore.boundary(), boundary.generation == clearedGeneration, boundary.ended {
                    INInteraction.deleteAll { _ in }
                } else if let previousTag {
                    INInteraction.delete(with: previousTag) { _ in }
                }
            }
        }
        applyBadge(0) { _ in
            INInteraction.deleteAll { _ in completion(cleared) }
        }
    }

    /// The app-icon badge from the server's authoritative total (0 clears).
    /// Reports the badge setting, since a switched-off badge shows nothing.
    @objc func setBadgeCount(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.trusted(call) else { return }
            guard let count = call.getInt("count"), count >= 0 else {
                call.reject("A count of 0 or more is required")
                return
            }
            RoraBadgeFence.pageSet()
            Self.applyBadge(min(count, 99_999)) { applied in
                UNUserNotificationCenter.current().getNotificationSettings { settings in
                    call.resolve(["applied": applied, "badgeSetting": Self.describe(settings.badgeSetting)])
                }
            }
        }
    }

    /// After this conversation was read here: its notification goes at once.
    @objc func clearConversationNotifications(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.trusted(call) else { return }
            guard let groupKey = Self.groupKey(call.getString("groupKey")) else {
                call.reject("A conversation key is required")
                return
            }
            let center = UNUserNotificationCenter.current()
            center.getDeliveredNotifications { delivered in
                let ids = delivered.filter { $0.request.content.threadIdentifier == groupKey }.map { $0.request.identifier }
                if !ids.isEmpty { center.removeDeliveredNotifications(withIdentifiers: ids) }
                call.resolve(["removed": ids.count])
            }
        }
    }

    /// The conversation open on screen (`null` when none): while the app is in
    /// front, its notifications are not presented. Which one is open is the
    /// page's decision; this only applies it.
    @objc func setActiveConversation(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.trusted(call) else { return }
            let raw = call.getString("groupKey")
            guard raw == nil || Self.groupKey(raw) != nil else {
                call.reject("Invalid conversation key")
                return
            }
            RoraForegroundPresentation.install(on: self.bridge)
            RoraForegroundPresentation.setActiveConversation(raw)
            call.resolve()
        }
    }

    private static func groupKey(_ value: String?) -> String? {
        guard let value, value.range(of: "^[0-9a-f]{32}$", options: .regularExpression) != nil else { return nil }
        return value
    }

    static func applyBadge(_ count: Int, completion: @escaping (Bool) -> Void) {
        if #available(iOS 16.0, *) {
            UNUserNotificationCenter.current().setBadgeCount(count) { error in completion(error == nil) }
        } else {
            DispatchQueue.main.async {
                UIApplication.shared.applicationIconBadgeNumber = count
                completion(true)
            }
        }
    }

    private static func describe(_ setting: UNNotificationSetting) -> String {
        switch setting {
        case .enabled: return "enabled"
        case .disabled: return "disabled"
        case .notSupported: return "notSupported"
        @unknown default: return "unknown"
        }
    }
}

/// Foreground presentation of pushes. Capacitor's NotificationRouter stays
/// the notification centre's delegate and routes pushes to the push plugin's
/// handler; this wraps that handler (the router holds it weakly, so the
/// wrapper is kept here). Every push still reaches the plugin first, so the
/// page hears it as before; only the banner, list entry and sound are
/// withheld for the conversation open on screen. Taps pass through unchanged,
/// and NativePlatformBridge stays their only owner.
final class RoraForegroundPresentation: NSObject, NotificationHandlerProtocol {
    private static let lock = NSLock()
    private static var active: String?
    private static var installed: RoraForegroundPresentation?

    private let wrapped: NotificationHandlerProtocol

    private init(wrapping handler: NotificationHandlerProtocol) {
        wrapped = handler
    }

    static func setActiveConversation(_ groupKey: String?) {
        lock.lock()
        active = groupKey
        lock.unlock()
    }

    private static var backgroundObserver: NSObjectProtocol?

    /// The page withdraws the open conversation when it is hidden and
    /// announces it again when visible (MessagesSection), but a page that is
    /// gone (its web content process ended, or it was replaced) cannot
    /// withdraw anything. Leaving the screen therefore forgets the key here
    /// too. Main thread, once at launch.
    static func observeBackground() {
        guard backgroundObserver == nil else { return }
        backgroundObserver = NotificationCenter.default.addObserver(forName: UIApplication.didEnterBackgroundNotification,
                                                                    object: nil, queue: .main) { _ in
            setActiveConversation(nil)
        }
    }

    /// Wraps the push plugin's handler once it exists; main thread.
    static func install(on bridge: CAPBridgeProtocol?) {
        guard let router = bridge?.notificationRouter, let current = router.pushNotificationHandler,
              !(current is RoraForegroundPresentation) else { return }
        let wrapper = RoraForegroundPresentation(wrapping: current)
        installed = wrapper
        router.pushNotificationHandler = wrapper
    }

    func willPresent(notification: UNNotification) -> UNNotificationPresentationOptions {
        let options = wrapped.willPresent(notification: notification)
        Self.lock.lock()
        let open = Self.active
        Self.lock.unlock()
        if let open, notification.request.content.threadIdentifier == open { return [] }
        return options
    }

    func didReceive(response: UNNotificationResponse) {
        wrapped.didReceive(response: response)
    }
}

enum RoraNotificationCategories {
    /// With previews hidden (Settings > Notifications > Show Previews), iOS
    /// shows a category's placeholder instead of a notification's text. Each
    /// count category's placeholder says how many messages there are, never
    /// whose (RoraNotificationCategory).
    static func register() {
        let categories = RoraNotificationCategory.placeholders.map { category in
            UNNotificationCategory(identifier: category.identifier, actions: [], intentIdentifiers: [],
                                   hiddenPreviewsBodyPlaceholder: category.text, options: [])
        }
        UNUserNotificationCenter.current().setNotificationCategories(Set(categories))
    }
}

/// Removes delivered conversation notifications that are known not to belong
/// to the account now on this phone: a push that arrived after a logout or an
/// account change (the extension already showed it minimal, without a name or
/// count), or one with another binding's tag (RoraNotificationPlan.isStale).
/// Runs whenever the app becomes active, which is the first moment it can;
/// iOS keeps whatever was shown until then. Protocol 1 notifications and the
/// current account's are left alone.
///
/// Also: a binding the extension learned was revoked is cleared here in full,
/// as at a logout; and while no binding is current, a badge the page has not
/// set since the clear goes back to 0 (an `aps.badge` from a late protocol 1
/// push cannot be told apart from the previous account's).
enum RoraStaleNotifications {
    private static var observer: NSObjectProtocol?

    static func install() {
        guard observer == nil else { return }
        observer = NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification,
                                                          object: nil, queue: .main) { _ in sweep() }
    }

    /// Main thread.
    static func sweep(completion: ((Int) -> Void)? = nil) {
        if RoraNotificationStore.boundary()?.state == .revoked {
            RoraDevicePlugin.clearEverything { _ in completion?(0) }
            return
        }
        let reading = RoraNotificationStore.reading()
        if RoraNotificationStore.boundary()?.ended == true, RoraBadgeFence.untouchedSinceClear {
            RoraDevicePlugin.applyBadge(0) { _ in }
        }
        let center = UNUserNotificationCenter.current()
        center.getDeliveredNotifications { delivered in
            let stale = delivered.filter { item in
                guard let push = RoraConversationPush(userInfo: item.request.content.userInfo) else { return false }
                return RoraNotificationPlan.isStale(push, reading: reading)
            }.map { $0.request.identifier }
            if !stale.isEmpty { center.removeDeliveredNotifications(withIdentifiers: stale) }
            completion?(stale.count)
        }
    }
}

/// Whether the page has set the icon badge since the last clear. A badge
/// nobody on this phone set while no binding is current can only be a late
/// push's, so the sweep may put it back to 0; one the page set (a signed-in
/// protocol 1 account's total) stays. Main thread; per process, so a fresh
/// launch counts as untouched until the page sets one.
enum RoraBadgeFence {
    private static var pageSetsSinceClear = 0

    static func cleared() { pageSetsSinceClear = 0 }
    static func pageSet() { pageSetsSinceClear += 1 }
    static var untouchedSinceClear: Bool { pageSetsSinceClear == 0 }
}
