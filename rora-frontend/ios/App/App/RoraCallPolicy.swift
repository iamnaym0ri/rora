import Foundation

/// Pure boundaries shared by the WebKit gate and its host fixtures.
enum RoraCallPolicy {
    static func trusted(_ url: URL?, local: URL?) -> Bool {
        guard let url, let local, local.scheme == "capacitor", let host = local.host,
              url.scheme == local.scheme, url.host == host,
              url.port == nil, url.user == nil, url.password == nil else { return false }
        return true
    }

    static func captureAllowed(document: URL?, local: URL?, originScheme: String,
                               originHost: String, originPort: Int, mainFrame: Bool,
                               frameURL: URL?) -> Bool {
        trusted(document, local: local) && trusted(frameURL, local: local) && mainFrame
            && originScheme == local?.scheme && originHost == local?.host && originPort == 0
    }

    static func ringDuration(_ maxMs: Int?) -> TimeInterval {
        Double(min(35_000, max(1_000, maxMs ?? 35_000))) / 1_000
    }

    // A finite pattern also expires while the main queue is busy. No looping
    // player or resume-on-foreground can extend the incoming alert indefinitely.
    static func pulses(duration: TimeInterval) -> [(start: TimeInterval, duration: TimeInterval)] {
        stride(from: 0.0, to: duration, by: 2.0).map { ($0, min(0.9, duration - $0)) }
    }
}

enum RoraCapturePermission { case microphone, camera }
enum RoraCaptureStatus { case authorized, notDetermined, denied }

enum RoraCaptureAuthorization {
    /// Permission prompts are sequential; an asynchronous answer never grants
    /// capture to a different document or to a backgrounded app.
    static func request(_ permissions: [RoraCapturePermission],
                        valid: @escaping () -> Bool,
                        status: @escaping (RoraCapturePermission) -> RoraCaptureStatus,
                        prompt: @escaping (RoraCapturePermission, @escaping (Bool) -> Void) -> Void,
                        completion: @escaping (Bool) -> Void) {
        guard valid() else { completion(false); return }
        guard let next = permissions.first else { completion(true); return }
        let remaining = Array(permissions.dropFirst())
        let advance: (Bool) -> Void = { granted in
            guard granted, valid() else { completion(false); return }
            request(remaining, valid: valid, status: status, prompt: prompt, completion: completion)
        }
        switch status(next) {
        case .authorized: advance(true)
        case .denied: completion(false)
        case .notDetermined: prompt(next, advance)
        }
    }
}
