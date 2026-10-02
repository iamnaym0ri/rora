import UIKit
import Capacitor

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = TrialBridgeViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

// Narrow trial-only system OAuth session. The bundled caller also validates the
// configured API origin; neither provider credentials nor cookies cross the bridge.
import AuthenticationServices

class TrialBridgeViewController: CAPBridgeViewController {
    // WKWebView refuses third-party cookies, and the session and CSRF cookies
    // come from the API host, so on capacitor://localhost login can never hold.
    // Serving the bundled document from the app host (RoraWebViewHost, set from
    // the release profile's RORA_LINK_HOST) puts it on the API's own site and
    // makes those cookies first-party. iOS only: Android keeps
    // capacitor.config.ts's hostname, and an empty value (the default build)
    // leaves Capacitor's configuration untouched.
    override func instanceDescriptor() -> InstanceDescriptor {
        let descriptor = super.instanceDescriptor()
        if let host = Bundle.main.object(forInfoDictionaryKey: "RoraWebViewHost") as? String, !host.isEmpty {
            descriptor.urlHostname = host
        }
        return descriptor
    }

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(TrialAuthPlugin())
        bridge?.registerPluginInstance(RoraDevicePlugin())
    }
}

@objc(TrialAuthPlugin)
public class TrialAuthPlugin: CAPPlugin, CAPBridgedPlugin, ASWebAuthenticationPresentationContextProviding {
    public let identifier = "TrialAuthPlugin"
    public let jsName = "TrialAuth"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise)]
    private var session: ASWebAuthenticationSession?

    @objc func open(_ call: CAPPluginCall) {
        guard session == nil, let value = call.getString("url"), let url = URL(string: value),
              url.scheme == "https", url.user == nil, url.password == nil,
              ["/rora/main/auth/google/start", "/rora/main/auth/discord/start", "/rora/main/auth/apple/start"].contains(url.path) else {
            call.reject("Invalid or concurrent sign-in"); return
        }
        DispatchQueue.main.async {
            self.session = ASWebAuthenticationSession(url: url, callbackURLScheme: "roratrial") { callback, error in
                self.session = nil
                guard error == nil, let callback = callback, callback.host == "oauth", callback.path == "/return" else {
                    call.reject("Sign-in cancelled or invalid callback"); return
                }
                call.resolve(["url": callback.absoluteString])
            }
            self.session?.presentationContextProvider = self
            self.session?.prefersEphemeralWebBrowserSession = true
            if self.session?.start() != true { self.session = nil; call.reject("Could not start system sign-in") }
        }
    }
    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        return bridge?.viewController?.view.window ?? UIWindow(frame: .zero)
    }
}


// Fixed operations only; no caller-supplied filesystem path or destination.
@objc(RoraDevicePlugin)
public class RoraDevicePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RoraDevicePlugin"
    public let jsName = "RoraDevice"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cleanupCaptures", returnType: CAPPluginReturnPromise)
    ]
    private func trusted(_ call: CAPPluginCall) -> Bool {
        // The bridge's own bundled document, whatever host it is configured with.
        guard let url = bridge?.webView?.url, let local = bridge?.config.localURL,
              url.scheme == local.scheme, url.host == local.host, url.port == nil else {
            call.reject("Trusted app document required"); return false
        }
        return true
    }
    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.trusted(call), let url = URL(string: UIApplication.openSettingsURLString) else { return }
            UIApplication.shared.open(url, options: [:]) { opened in
                if opened { call.resolve() } else { call.reject("Settings unavailable") }
            }
        }
    }
    @objc func cleanupCaptures(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.trusted(call) else { return }
            do {
                let root = URL(fileURLWithPath: NSTemporaryDirectory(), isDirectory: true)
                // Camera 8.0.2 writes photo-N.jpg here; library originals never live here.
                for file in try FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: nil) {
                    if file.lastPathComponent.range(of: "^photo-[0-9]+\\.jpg$", options: .regularExpression) != nil {
                        try FileManager.default.removeItem(at: file)
                    }
                }
                call.resolve()
            } catch { call.reject("Capture cleanup incomplete") }
        }
    }
}
