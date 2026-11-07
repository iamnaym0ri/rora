import AVFoundation
import UIKit
import WebKit

/// Intercepts only capture. All other optional WKUIDelegate messages still go
/// to Capacitor (dialogs, new windows, etc.); navigation/scroll delegates stay put.
final class RoraMediaCaptureDelegate: NSObject, WKUIDelegate {
    private let original: WKUIDelegate
    private let localURL: URL
    private var generation = 0

    func invalidate() { generation &+= 1 }

    init(original: WKUIDelegate, localURL: URL) {
        self.original = original
        self.localURL = localURL
    }

    override func responds(to selector: Selector!) -> Bool {
        super.responds(to: selector) || original.responds(to: selector)
    }

    override func forwardingTarget(for selector: Selector!) -> Any? {
        original.responds(to: selector) ? original : super.forwardingTarget(for: selector)
    }

    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        guard webView.window?.windowScene?.activationState == .foregroundActive else {
            decisionHandler(.deny); return
        }
        let document = webView.url
        let ticket = generation
        let permissions: [RoraCapturePermission]
        switch type {
        case .microphone: permissions = [.microphone]
        case .camera: permissions = [.camera]
        case .cameraAndMicrophone: permissions = [.microphone, .camera]
        @unknown default: decisionHandler(.deny); return
        }
        RoraCaptureAuthorization.request(permissions, valid: { [weak self, weak webView, localURL] in
            guard let self, self.generation == ticket, let webView, !webView.isLoading,
                  let scene = webView.window?.windowScene,
                  scene.activationState == .foregroundActive || scene.activationState == .foregroundInactive,
                  webView.url == document else { return false }
            // foregroundInactive permits the system permission prompt itself;
            // background/unattached never does. Re-check the requesting origin.
            return RoraCallPolicy.captureAllowed(document: webView.url, local: localURL,
                originScheme: origin.protocol, originHost: origin.host, originPort: origin.port,
                mainFrame: frame.isMainFrame, frameURL: frame.request.url)
        }, status: { permission in
            switch AVCaptureDevice.authorizationStatus(for: permission == .camera ? .video : .audio) {
            case .authorized: return .authorized
            case .notDetermined: return .notDetermined
            default: return .denied
            }
        }, prompt: { permission, answer in
            AVCaptureDevice.requestAccess(for: permission == .camera ? .video : .audio) { granted in
                DispatchQueue.main.async { answer(granted) }
            }
        }, completion: { granted in
            decisionHandler(granted ? .grant : .deny)
        })
    }
}
