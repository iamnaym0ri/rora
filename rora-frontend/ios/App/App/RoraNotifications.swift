import Capacitor
import Intents
import UIKit
import UserNotifications

/// Conversation notifications (notification contract v2, r1, section 7): the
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
                attachmentTag: call.getString("attachmentTag") ?? ""
            ) else {
                call.reject("Invalid notification credential")
                return
            }
            if RoraNotificationStore.adopt(value) { call.resolve() } else { call.reject("Notification credential not stored") }
        }
    }

    /// At logout and at every account change: the credential goes, Rora's
    /// delivered notifications go (with the names and pictures they show),
    /// the icon badge clears, the conversations donated to iOS for those
    /// notifications are deleted, and no conversation counts as open. No
    /// picture is kept anywhere else.
    @objc func clearNotificationState(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.trusted(call) else { return }
            RoraForegroundPresentation.setActiveConversation(nil)
            // The boundary goes first (RoraNotificationStore.clear), so an
            // extension already enriching a push sees the account gone at its
            // next check and cannot bring a name, picture or count back.
            let cleared = RoraNotificationStore.clear()
            UNUserNotificationCenter.current().removeAllDeliveredNotifications()
            Self.applyBadge(0) { _ in
                INInteraction.deleteAll { _ in
                    call.resolve(["credentialCleared": cleared])
                }
            }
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

    private static func applyBadge(_ count: Int, completion: @escaping (Bool) -> Void) {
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
/// count), or one with another binding's tag. Runs whenever the app becomes
/// active, which is the first moment it can; iOS keeps whatever was shown
/// until then. Protocol 1 notifications and the current account's are left
/// alone.
enum RoraStaleNotifications {
    private static var observer: NSObjectProtocol?

    static func install() {
        guard observer == nil else { return }
        observer = NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification,
                                                          object: nil, queue: .main) { _ in sweep() }
    }

    static func sweep(completion: ((Int) -> Void)? = nil) {
        let reading = RoraNotificationStore.reading()
        let center = UNUserNotificationCenter.current()
        center.getDeliveredNotifications { delivered in
            let stale = delivered.filter { item in
                guard let push = RoraConversationPush(userInfo: item.request.content.userInfo) else { return false }
                switch reading {
                case .unavailable: return false
                case .absent(let boundary): return boundary?.state == .cleared
                case .stored(let credential, let boundary):
                    return boundary?.state == .cleared || push.attachmentTag != credential.attachmentTag
                }
            }.map { $0.request.identifier }
            if !stale.isEmpty { center.removeDeliveredNotifications(withIdentifiers: stale) }
            completion?(stale.count)
        }
    }
}
