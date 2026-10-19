import UIKit
import Capacitor

/// Link-only handoff. No files, arbitrary app schemes, network requests or
/// post bodies cross this bridge. The caller supplies an authorized share URL.
@objc(RoraSharePlugin)
public class RoraSharePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RoraSharePlugin"
    public let jsName = "RoraShare"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "share", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "copyLink", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openApp", returnType: CAPPluginReturnPromise)
    ]
    private var presentingShare = false
    private var openingApp = false

    private func authorizedLink(_ call: CAPPluginCall) -> URL? {
        guard let current = bridge?.webView?.url, let local = bridge?.config.localURL,
              current.scheme == local.scheme, current.host == local.host,
              current.port == local.port else {
            call.reject("Trusted app document required", "UNTRUSTED_DOCUMENT")
            return nil
        }
        guard let url = RoraSharePolicy.link(call.getString("url")) else {
            call.reject("This link could not be shared.", "INVALID_LINK")
            return nil
        }
        return url
    }

    @objc func share(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let url = self.authorizedLink(call) else { return }
            self.presentShare(url, call: call)
        }
    }

    // The same guarded sheet handles Share to and a failed social-app handoff.
    // A fallback does not create a second product share/count operation.
    private func presentShare(_ url: URL, call: CAPPluginCall, fallback: Bool = false) {
        guard !presentingShare, !openingApp,
              let presenter = bridge?.viewController,
              presenter.viewIfLoaded?.window != nil,
              presenter.presentedViewController == nil,
              presenter.view.window?.windowScene?.activationState == .foregroundActive else {
            call.reject("Close the other phone window and try again.", "PRESENTATION_BUSY")
            return
        }
        presentingShare = true
        let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        sheet.completionWithItemsHandler = { [weak self] _, completed, _, error in
            DispatchQueue.main.async {
                self?.presentingShare = false
                if error != nil {
                    call.reject("The share sheet could not finish. Try again.", "SHARE_FAILED")
                } else {
                    // Completion is the activity's acknowledgement, not
                    // proof that a recipient received or read anything.
                    var result: [String: Any] = ["completed": completed, "cancelled": !completed]
                    if fallback { result["destination"] = "share" }
                    call.resolve(result)
                }
            }
        }
        if let popover = sheet.popoverPresentationController {
            popover.sourceView = presenter.view
            popover.sourceRect = CGRect(x: presenter.view.bounds.midX,
                                        y: presenter.view.bounds.maxY - 1, width: 1, height: 1)
            popover.permittedArrowDirections = []
        }
        presenter.present(sheet, animated: true)
    }

    @objc func copyLink(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let url = self.authorizedLink(call) else { return }
            UIPasteboard.general.string = url.absoluteString
            call.resolve(["copied": true])
        }
    }

    /// For Instagram/TikTok/Discord the caller awaits copyLink, paints Rora's
    /// copy toast, then calls this method. X receives the link in its composer.
    @objc func openApp(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let url = self.authorizedLink(call) else { return }
            guard let destination = RoraSharePolicy.destination(call.getString("target"), link: url) else {
                call.reject("That app is not supported.", "INVALID_TARGET")
                return
            }
            guard !self.presentingShare, !self.openingApp,
                  let presenter = self.bridge?.viewController,
                  presenter.presentedViewController == nil,
                  presenter.viewIfLoaded?.window?.windowScene?.activationState == .foregroundActive else {
                call.reject("Close the other phone window and try again.", "PRESENTATION_BUSY")
                return
            }
            self.openingApp = true
            self.open(destination.appURLs, fallback: destination.fallback, link: url, call: call)
        }
    }

    private func open(_ candidates: [URL], fallback: RoraSharePolicy.Fallback, link: URL, call: CAPPluginCall) {
        guard let next = candidates.first else {
            switch fallback {
            case .shareSheet:
                openingApp = false
                presentShare(link, call: call, fallback: true)
            case .website(let website):
                UIApplication.shared.open(website, options: [:]) { opened in
                    DispatchQueue.main.async {
                        self.openingApp = false
                        if opened { call.resolve(["opened": true, "destination": "web"]) }
                        else { call.reject("Could not open the app or website. Try again.", "OPEN_FAILED") }
                    }
                }
            }
            return
        }
        let remaining = Array(candidates.dropFirst())
        guard UIApplication.shared.canOpenURL(next) else {
            open(remaining, fallback: fallback, link: link, call: call)
            return
        }
        UIApplication.shared.open(next, options: [:]) { opened in
            DispatchQueue.main.async {
                if opened {
                    self.openingApp = false
                    call.resolve(["opened": true, "destination": "app"])
                } else {
                    self.open(remaining, fallback: fallback, link: link, call: call)
                }
            }
        }
    }
}
