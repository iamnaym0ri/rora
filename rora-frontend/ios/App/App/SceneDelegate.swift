import UIKit
import Capacitor
import WebKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = TrialBridgeViewController()

        // Capacitor retains cold URLs until the bridge's first viewDidAppear.
        // Install that observer before making the window visible: UIKit may
        // deliver the first appearance while makeKeyAndVisible is running.
        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
        window?.makeKeyAndVisible()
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
        if let webView, let original = webView.uiDelegate, let local = bridge?.config.localURL {
            let capture = RoraMediaCaptureDelegate(original: original, localURL: local)
            mediaCaptureDelegate = capture
            webView.uiDelegate = capture
        }
        bridge?.registerPluginInstance(TrialAuthPlugin())
        let device = RoraDevicePlugin()
        bridge?.registerPluginInstance(device)
        callPageObservation = webView?.observe(\.isLoading, options: [.new]) { [weak self, weak device] webView, _ in
            if webView.isLoading {
                self?.mediaCaptureDelegate?.invalidate()
                device?.callDevice.stop()
            }
        }
        bridge?.registerPluginInstance(RoraSharePlugin())
        bridge?.registerPluginInstance(RoraAgeSignalsPlugin())
        // Observe the actual main-frame URL, including same-document router
        // navigation, without replacing Capacitor's navigation/scroll delegates.
        mainScrollObservation = webView?.observe(\.url, options: [.initial, .new]) { [weak self] webView, _ in
            self?.updateMainScrollPolicy(webView)
        }
        applyTextSize(initial: true)
        textSizeObserver = NotificationCenter.default.addObserver(
            forName: UIContentSizeCategory.didChangeNotification, object: nil, queue: .main
        ) { [weak self] _ in
            self?.applyTextSize(initial: false)
        }
    }

    private var mainScrollObservation: NSKeyValueObservation?
    private var mediaCaptureDelegate: RoraMediaCaptureDelegate?
    private var callPageObservation: NSKeyValueObservation?
    private var scrollEnabledBeforeMain: Bool?
    private var mainOriginObservation: NSKeyValueObservation?

    private func updateMainScrollPolicy(_ webView: WKWebView) {
        guard let localURL = bridge?.config.localURL else { return }
        let holdsOrigin = RoraMainScrollPolicy.holdsOuterOrigin(
            url: webView.url, localURL: localURL, isPhone: UIDevice.current.userInterfaceIdiom == .phone)
        if holdsOrigin {
            if scrollEnabledBeforeMain == nil {
                scrollEnabledBeforeMain = webView.scrollView.isScrollEnabled
            }
            // Main and phone Verses own DOM scrollports. CSS overflow containment
            // alone does not disable WKWebView's outer native scroll view.
            // This touches only that outer view, not nested overflow views,
            // text-selection recognizers, focus, keyboard insets or delegates.
            webView.scrollView.isScrollEnabled = false
            holdMainScrollOrigin(webView.scrollView)
        } else if let previous = scrollEnabledBeforeMain {
            mainOriginObservation = nil
            webView.scrollView.isScrollEnabled = previous
            scrollEnabledBeforeMain = nil
        }
    }

    // B4-R-IOS-01. A real tap into a Main field (Reader composer, Create
    // address/description) does not go through focus({preventScroll:true}):
    // WebKit's own keyboard/focus handling adds the keyboard as a bottom
    // inset and then pans this disabled outer view to reveal the field,
    // which moved the whole page, header included (measured on R2: offset
    // 0 -> 388, bottom inset 388, isScrollEnabled false, inset behaviour never).
    // The inset stays: it is what makes visualViewport report the keyboard,
    // and the web surfaces must fit themselves into that visual viewport
    // (useKeyboardInset). Only the pan is undone. This outer view has one
    // valid position, its rest origin, so any programmatic move away from it
    // is put back synchronously, in the same run-loop turn and before it is
    // drawn. Inner DOM scrollports are separate scroll views and keep their
    // own reveal. B6 extends the same hold to phone Verse routes (measured
    // search/discussion pan: 37/388 points). Leaving the held routes releases
    // the observation and restores the original native scroll-enabled state.
    private func holdMainScrollOrigin(_ scrollView: UIScrollView) {
        guard mainOriginObservation == nil else { return }
        mainOriginObservation = scrollView.observe(\.contentOffset, options: [.initial, .new]) { scrollView, _ in
            let inset = scrollView.adjustedContentInset
            let rest = CGPoint(x: -inset.left, y: -inset.top)
            if scrollView.contentOffset != rest {
                scrollView.setContentOffset(rest, animated: false)
            }
        }
    }

    // Settings > Accessibility > Display & Text Size > Larger Text, for the
    // web content (RoraTextSize). At the default size nothing is injected, so
    // the page renders exactly as designed; another size is applied before the
    // first paint of every later document (the last script added wins) and to
    // the live page at once.
    private var textSizePercent = 100
    private var textSizeObserver: NSObjectProtocol?

    private func applyTextSize(initial: Bool) {
        let percent = RoraTextSize.percent(for: UIApplication.shared.preferredContentSizeCategory)
        guard percent != textSizePercent else { return }
        textSizePercent = percent
        let source = RoraTextSize.script(percent)
        webView?.configuration.userContentController.addUserScript(
            WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        if !initial { webView?.evaluateJavaScript(source, completionHandler: nil) }
    }

    // The launch screen (LaunchScreen.storyboard) is the start screen itself:
    // the star and "Rora" on black, the image Android's launch screen shows
    // (SplashMark). The bundled page paints that same start screen once it has
    // loaded, and until it has, a copy of the launch screen covers the
    // WebView, so the hand-over has no blank or white frame. The page reports
    // its start screen drawn (RoraDevice.startScreenShown, as on Android) and
    // the cover fades out over it; if that never comes, the cover lifts after
    // 2.5 s. The WebView is black too, not the system background (white in
    // light mode), for the moments before a document paints.
    private var launchCover: UIView?

    override func viewDidLoad() {
        super.viewDidLoad()
        webView?.isOpaque = false
        webView?.backgroundColor = .black
        webView?.scrollView.backgroundColor = .black

        let cover = UIView(frame: view.bounds)
        cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        cover.backgroundColor = .black
        let mark = UIImageView(image: UIImage(named: "SplashMark"))
        mark.contentMode = .scaleAspectFit
        mark.translatesAutoresizingMaskIntoConstraints = false
        cover.addSubview(mark)
        // As in LaunchScreen.storyboard: 288 points square, centred on the
        // whole screen, where the start screen centres the star and wordmark.
        NSLayoutConstraint.activate([
            mark.widthAnchor.constraint(equalToConstant: 288),
            mark.heightAnchor.constraint(equalToConstant: 288),
            mark.centerXAnchor.constraint(equalTo: cover.centerXAnchor),
            mark.centerYAnchor.constraint(equalTo: cover.centerYAnchor),
        ])
        view.addSubview(cover)
        launchCover = cover
        DispatchQueue.main.asyncAfter(deadline: .now() + 2.5) { [weak self] in
            self?.startScreenShown()
        }
    }

    func startScreenShown() {
        guard let cover = launchCover else { return }
        launchCover = nil
        UIView.animate(withDuration: 0.15, animations: { cover.alpha = 0 }, completion: { _ in
            cover.removeFromSuperview()
        })
    }
}

/// iOS text size for Rora's web content. WKWebView does not apply the system
/// text size to web text (Android's WebView follows the system font scale by
/// itself), so the page's text is scaled with WebKit's text-size-adjust, the
/// mechanism Capacitor's text-zoom plugin uses on iOS: text grows and the
/// layout reflows around it; pictures and spacing stay as designed. The
/// default size (Large, 17 pt body) is 100 %, which leaves the page untouched.
/// The scale is held to Android's font-scale range, 85-200 %: beyond 200 %
/// the phone layouts stop being usable, and 200 % is what WCAG asks for.
enum RoraTextSize {
    static let defaultBodyPoints: CGFloat = 17
    static let range: ClosedRange<Int> = 85...200

    static func percent(for category: UIContentSizeCategory) -> Int {
        let traits = UITraitCollection(preferredContentSizeCategory: category)
        return percent(bodyPoints: UIFont.preferredFont(forTextStyle: .body, compatibleWith: traits).pointSize)
    }

    static func percent(bodyPoints: CGFloat) -> Int {
        let value = Int((bodyPoints / defaultBodyPoints * 100).rounded())
        return min(max(value, range.lowerBound), range.upperBound)
    }

    /// 100 % clears the inline value, so the stylesheet's own setting applies
    /// again, exactly as with no adjustment at all. Then `rora:text-scale`
    /// tells the page (platform/textScale.js) to measure the size text is now
    /// drawn at and mark or unmark its larger-text layout. The page measures
    /// once when it starts, so the event only matters for a live change.
    static func script(_ percent: Int) -> String {
        let value = percent == 100 ? "" : "\(percent)%"
        return "document.documentElement.style.webkitTextSizeAdjust='\(value)';"
            + "window.dispatchEvent(new Event('rora:text-scale'));"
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
    let callDevice = RoraCallDevice()
    public let identifier = "RoraDevicePlugin"
    public let jsName = "RoraDevice"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cleanupCaptures", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startScreenShown", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "networkPathStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setIncomingRing", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setCallAudio", returnType: CAPPluginReturnPromise),
        // Conversation notifications (RoraNotifications.swift).
        CAPPluginMethod(name: "notificationCapabilities", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setNotificationCredential", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearNotificationState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "notificationBindingStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setBadgeCount", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearConversationNotifications", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setActiveConversation", returnType: CAPPluginReturnPromise)
    ]
    func trusted(_ call: CAPPluginCall) -> Bool {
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
    @objc func networkPathStatus(_ call: CAPPluginCall) {
        let started = DispatchTime.now().uptimeNanoseconds
        DispatchQueue.main.async {
            guard self.trusted(call) else { return }
            RoraNetworkPath.read { unavailable in
                DispatchQueue.main.async {
                    guard self.trusted(call) else { return }
                    // A stalled UI/bridge queue cannot promote an old result
                    // to fresh offline evidence. Unknown always stays false.
                    let fresh = DispatchTime.now().uptimeNanoseconds - started < 1_000_000_000
                    call.resolve(["noNetworkPath": fresh && unavailable])
                }
            }
        }
    }
    // The page has drawn its start screen (scripts/mobile/startScreen.mjs), so
    // the launch cover over the WebView can go.
    @objc func startScreenShown(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.trusted(call) else { return }
            (self.bridge?.viewController as? TrialBridgeViewController)?.startScreenShown()
            call.resolve()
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
