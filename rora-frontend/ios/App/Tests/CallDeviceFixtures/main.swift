import Foundation

var count = 0
func check(_ value: @autoclosure () -> Bool, _ label: String) {
    precondition(value(), label)
    count += 1
}
let local = URL(string: "capacitor://app.rorasocial.com")!
let doc = URL(string: "capacitor://app.rorasocial.com/main/messages")!
check(RoraCallPolicy.captureAllowed(document: doc, local: local, originScheme: "capacitor",
    originHost: "app.rorasocial.com", originPort: 0, mainFrame: true, frameURL: doc), "bundled main frame")
for bad in ["https://app.rorasocial.com/main", "capacitor://elsewhere.example/main",
            "capacitor://app.rorasocial.com.attacker.example/main", "capacitor://app.rorasocial.com:443/main",
            "capacitor://user@app.rorasocial.com/main", "file:///main", "about:blank"] {
    let url = URL(string: bad)!
    check(!RoraCallPolicy.captureAllowed(document: url, local: local, originScheme: "capacitor",
        originHost: "app.rorasocial.com", originPort: 0, mainFrame: true, frameURL: doc), "bad document \(bad)")
    check(!RoraCallPolicy.captureAllowed(document: doc, local: local, originScheme: "capacitor",
        originHost: "app.rorasocial.com", originPort: 0, mainFrame: true, frameURL: url), "bad frame \(bad)")
}
for (scheme, host, port, main) in [("https", "app.rorasocial.com", 0, true),
    ("capacitor", "elsewhere.example", 0, true), ("capacitor", "app.rorasocial.com", 99, true),
    ("capacitor", "app.rorasocial.com", 0, false)] {
    check(!RoraCallPolicy.captureAllowed(document: doc, local: local, originScheme: scheme,
        originHost: host, originPort: port, mainFrame: main, frameURL: doc), "origin or subframe denied")
}
check(!RoraCallPolicy.trusted(nil, local: local), "missing document denied")
check(!RoraCallPolicy.trusted(doc, local: nil), "missing config denied")
check(!RoraCallPolicy.trusted(URL(string: "https://app.rorasocial.com"),
    local: URL(string: "https://app.rorasocial.com")), "remote origin is not bundled")

// Fake permissions exercise the production authorization sequence, including
// delayed answers after navigation/background and refusal before another prompt.
var asked: [RoraCapturePermission] = []
var answers: [Bool] = []
var valid = true
var pending: ((Bool) -> Void)?
func begin(_ permissions: [RoraCapturePermission], _ status: @escaping (RoraCapturePermission) -> RoraCaptureStatus) {
    RoraCaptureAuthorization.request(permissions, valid: { valid }, status: status,
        prompt: { kind, answer in asked.append(kind); pending = answer }, completion: { answers.append($0) })
}
begin([.microphone, .camera], { _ in .notDetermined })
check(asked == [.microphone] && answers.isEmpty, "microphone first, camera not requested yet")
pending?(true)
check(asked == [.microphone, .camera] && answers.isEmpty, "camera follows microphone approval")
pending?(true)
check(answers == [true], "both system approvals required")
asked = []; answers = []; pending = nil
begin([.microphone, .camera], { _ in .notDetermined })
pending?(false)
check(asked == [.microphone] && answers == [false], "denied microphone does not ask for camera")
asked = []; answers = []; pending = nil
begin([.microphone, .camera], { $0 == .camera ? .denied : .authorized })
check(asked.isEmpty && answers == [false], "denied/restricted does not re-prompt")
answers = []; valid = false
begin([.microphone], { _ in .notDetermined })
check(asked.isEmpty && answers == [false], "untrusted/background request cannot prompt")
answers = []; valid = true
begin([.microphone, .camera], { _ in .notDetermined })
valid = false
pending?(true)
check(asked == [.microphone] && answers == [false], "stale permission answer never grants or asks again")
answers = []; asked = []; valid = true
begin([.microphone], { _ in .authorized })
check(answers == [true] && asked.isEmpty, "voice never asks for camera")
answers = []
begin([.camera], { _ in .authorized })
check(answers == [true] && asked.isEmpty, "camera-only is allowed after system permission")

for (input, expected) in [(nil, 35.0), (-1, 1.0), (0, 1.0), (1000, 1.0), (35000, 35.0), (60000, 35.0), (Int.max, 35.0)] as [(Int?, Double)] {
    let duration = RoraCallPolicy.ringDuration(input)
    check(duration == expected, "bounded ring \(String(describing: input))")
    let pulses = RoraCallPolicy.pulses(duration: duration)
    check(!pulses.isEmpty && pulses.allSatisfy { $0.start >= 0 && $0.duration > 0 && $0.start + $0.duration <= duration },
          "finite hardware pattern ends within budget")
}
print("PASS \(count) capture/ring boundary assertions (host fixtures; no device claim)")
