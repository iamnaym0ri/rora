import UIKit
import Capacitor
import DeclaredAgeRange

/// Matches Android's existing RoraAgeSignals.read() -> { signal } adapter.
/// All network reporting, account-generation checks and lowest-age rules stay
/// in the existing client/server contract. No provider values are cached here.
@objc(RoraAgeSignalsPlugin)
public class RoraAgeSignalsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RoraAgeSignalsPlugin"
    public let jsName = "RoraAgeSignals"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise)
    ]
    private var reading = false

    private func trustedDocument() -> Bool {
        RoraAgeSignalPolicy.trustedDocument(bridge?.webView?.url, local: bridge?.config.localURL)
    }

    @objc func read(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.trustedDocument() else {
                call.reject("Trusted app document required", "UNTRUSTED_DOCUMENT")
                return
            }
            guard !self.reading, let presenter = self.bridge?.viewController,
                  presenter.viewIfLoaded?.window != nil,
                  presenter.presentedViewController == nil,
                  presenter.view.window?.windowScene?.activationState == .foregroundActive else {
                call.reject("Close the other phone window and try again.", "PRESENTATION_BUSY")
                return
            }
            guard #available(iOS 26.0, *) else {
                self.resolve(call, status: .unavailable)
                return
            }
            self.reading = true
            Task { @MainActor in
                defer { self.reading = false }
                do {
                    // Do not use isEligibleForAgeFeatures as availability: it
                    // describes region-specific regulatory features, not the
                    // availability of an ordinary age-range request.
                    let answer = try await AgeRangeService.shared.requestAgeRange(ageGates: 16, 18, in: presenter)
                    guard self.trustedDocument(), presenter.viewIfLoaded?.window != nil,
                          presenter.view.window?.windowScene?.activationState == .foregroundActive else {
                        call.reject("The app window changed. Try again.", "PRESENTATION_CHANGED")
                        return
                    }
                    switch answer {
                    case .declinedSharing:
                        self.resolve(call, status: .declined)
                    case .sharing(let range):
                        self.resolve(call, status: .shared, lower: range.lowerBound, upper: range.upperBound,
                                     provenance: Self.provenance(range.ageRangeDeclaration))
                    @unknown default:
                        self.resolve(call, status: .error)
                    }
                } catch AgeRangeService.Error.notAvailable {
                    self.resolve(call, status: .unavailable)
                } catch {
                    // Never expose the provider error or turn it into an age.
                    self.resolve(call, status: .error)
                }
            }
        }
    }

    private func resolve(_ call: CAPPluginCall, status: RoraAgeSignalPolicy.Status,
                         lower: Int? = nil, upper: Int? = nil,
                         provenance: RoraAgeSignalPolicy.Provenance = .unknown) {
        guard trustedDocument() else {
            call.reject("Trusted app document required", "UNTRUSTED_DOCUMENT")
            return
        }
        call.resolve(["signal": RoraAgeSignalPolicy.signal(status: status, lower: lower, upper: upper,
            provenance: provenance, appVersion: Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String)])
    }

    @available(iOS 26.0, *)
    private static func provenance(_ declaration: AgeRangeService.AgeRangeDeclaration?) -> RoraAgeSignalPolicy.Provenance {
        guard let declaration else { return .unknown }
        if #available(iOS 26.2, *) {
            switch declaration {
            case .selfDeclared: return .selfDeclared
            case .guardianDeclared: return .guardianDeclared
            case .checkedByOtherMethod, .guardianCheckedByOtherMethod,
                 .governmentIDChecked, .guardianGovernmentIDChecked,
                 .paymentChecked, .guardianPaymentChecked: return .verified
            @unknown default: return .unknown
            }
        }
        switch declaration {
        case .selfDeclared: return .selfDeclared
        case .guardianDeclared: return .guardianDeclared
        default: return .unknown
        }
    }
}
