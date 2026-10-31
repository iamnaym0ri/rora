import Foundation

var checks = 0
func check(_ condition: @autoclosure () -> Bool, _ label: String) {
    precondition(condition(), label)
    checks += 1
}
let now = Date(timeIntervalSince1970: 1_793_404_800)
let local = URL(string: "capacitor://app.rorasocial.com")!
check(RoraAgeSignalPolicy.trustedDocument(URL(string: "capacitor://app.rorasocial.com/settings"), local: local), "same bundled origin")
for url in [nil, URL(string: "https://app.rorasocial.com"), URL(string: "capacitor://app.rorasocial.com.evil.test"),
            URL(string: "capacitor://app.rorasocial.com:444"), URL(string: "capacitor://user:pass@app.rorasocial.com")] {
    check(!RoraAgeSignalPolicy.trustedDocument(url, local: local), "untrusted document refused")
}
let bands: [(Int?, Int?)] = [(nil, 15), (16, 17), (18, nil), (nil, nil)]
var signals: [[String: Any]] = []
for (lower, upper) in bands {
    let s = RoraAgeSignalPolicy.signal(status: .shared, lower: lower, upper: upper,
                                     provenance: .guardianDeclared, observedAt: now, appVersion: "1.0.0")
    check(s["status"] as? String == "shared", "range retained")
    check(s["lowerBound"] as? Int == lower && s["upperBound"] as? Int == upper, "nullable bounds unmodified")
    check(s["consentStatus"] as? String == "unknown", "sharing does not infer consent")
    check(s["provenance"] as? String == "guardian_declared", "provenance retained")
    signals.append(s)
}
for status in [RoraAgeSignalPolicy.Status.declined, .unavailable, .error] {
    let s = RoraAgeSignalPolicy.signal(status: status, lower: 18, upper: 30, provenance: .verified, observedAt: now)
    check(s["status"] as? String == status.rawValue, "unavailability/choice/error kept distinct")
    check(s["lowerBound"] == nil && s["upperBound"] == nil && s["provenance"] == nil, "non-shared results never contain an age")
    signals.append(s)
}
for (lower, upper) in [(-1, 15), (18, 17), (131, 132)] {
    let s = RoraAgeSignalPolicy.signal(status: .shared, lower: lower, upper: upper, observedAt: now)
    check(s["status"] as? String == "error" && s["lowerBound"] == nil && s["upperBound"] == nil, "invalid ranges fail without a band")
    signals.append(s)
}
for provenance in [RoraAgeSignalPolicy.Provenance.selfDeclared, .guardianDeclared, .verified, .unknown] {
    let s = RoraAgeSignalPolicy.signal(status: .shared, lower: 16, upper: 17, provenance: provenance, observedAt: now)
    check(s["provenance"] as? String == provenance.rawValue, "wire provenance")
    signals.append(s)
}
check(RoraAgeSignalPolicy.signal(status: .error, appVersion: String(repeating: "x", count: 41))["appVersion"] == nil, "oversize version omitted")
for s in signals {
    check(s["platform"] as? String == "ios" && s["source"] as? String == "apple_declared_age_range", "provider fixed")
    check(ISO8601DateFormatter().date(from: s["observedAt"] as! String) == now, "timestamp valid")
}
if CommandLine.arguments.count > 1 {
    try JSONSerialization.data(withJSONObject: signals, options: [.prettyPrinted, .sortedKeys]).write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
}
print("AgeSignalFixtures: \(checks) checks passed")
