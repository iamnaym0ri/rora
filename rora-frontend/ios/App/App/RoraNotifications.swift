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
    @objc func setNotificationCredential(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.trusted(call) else { return }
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
            if RoraNotificationStore.save(value) { call.resolve() } else { call.reject("Notification credential not stored") }
        }
    }

    /// At logout and at every account change: the credential goes, Rora's
    /// delivered notifications go (with the names and pictures they show),
    /// the icon badge clears, and the conversations donated to iOS for those
    /// notifications are deleted. No picture is kept anywhere else.
    @objc func clearNotificationState(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.trusted(call) else { return }
            let cleared = RoraNotificationStore.delete()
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

enum RoraNotificationCategories {
    /// With previews hidden (Settings > Notifications > Show Previews), iOS
    /// shows a category's placeholder instead of a notification's text. A
    /// conversation's says only that there are messages, never whose.
    static func register() {
        let conversation = UNNotificationCategory(identifier: RoraNotificationCategory.conversation,
                                                  actions: [], intentIdentifiers: [],
                                                  hiddenPreviewsBodyPlaceholder: "You have new messages",
                                                  options: [])
        UNUserNotificationCenter.current().setNotificationCategories([conversation])
    }
}
