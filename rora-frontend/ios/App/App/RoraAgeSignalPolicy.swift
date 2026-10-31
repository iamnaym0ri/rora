import Foundation

/// Only the published age-signal-2026-10-29.2 fields cross the bridge. This
/// value is transient: no birthday, Apple account identifier or provider error
/// is collected, logged or stored here. The server decides the effective age.
enum RoraAgeSignalPolicy {
    enum Status: String { case shared, declined, unavailable, error }
    enum Provenance: String {
        case selfDeclared = "self_declared"
        case guardianDeclared = "guardian_declared"
        case verified, unknown
    }

    static func trustedDocument(_ document: URL?, local: URL?) -> Bool {
        guard let document, let local, let scheme = local.scheme, let host = local.host else { return false }
        return document.scheme == scheme && document.host == host && document.port == local.port
            && document.user == nil && document.password == nil
    }

    static func signal(status: Status, lower: Int? = nil, upper: Int? = nil,
                       provenance: Provenance = .unknown, observedAt: Date = Date(),
                       appVersion: String? = nil) -> [String: Any] {
        let boundsValid = [lower, upper].allSatisfy { $0 == nil || (0...130).contains($0!) }
            && (lower == nil || upper == nil || lower! <= upper!)
        let resultStatus: Status = status == .shared && !boundsValid ? .error : status
        var value: [String: Any] = [
            "platform": "ios", "source": "apple_declared_age_range",
            "status": resultStatus.rawValue,
            "observedAt": ISO8601DateFormatter().string(from: observedAt)
        ]
        if resultStatus == .shared {
            if let lower { value["lowerBound"] = lower }
            if let upper { value["upperBound"] = upper }
            value["provenance"] = provenance.rawValue
            // Sharing a range, communication limits, and significant-change
            // approval flags are not evidence of consent or its revocation.
            value["consentStatus"] = "unknown"
        }
        if let appVersion, !appVersion.isEmpty, appVersion.count <= 40 {
            value["appVersion"] = appVersion
        }
        return value
    }
}
