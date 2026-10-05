import Foundation
import Security

// RoraNotificationStore against the real keychain (securityd in the iOS
// Simulator), not a model: the matching the conditional writes rely on, and
// the boundary's conditional update as a compare-and-swap across processes.
//   kcprobe semantics            one process, step by step
//   kcprobe stress <n> <id>      n compare-and-swap increments of a counter item
//   kcprobe read-counter         the counter's generation

var failures = 0
var checks = 0
func expect(_ condition: @autoclosure () -> Bool, _ label: String) {
    checks += 1
    if !condition() { failures += 1; print("FAIL: \(label)") } else { print("ok: \(label)") }
}

let group = "9W8CN9V8NR.com.rorasocial.app.notifications"
RoraNotificationStore.accessGroup = group
let service = "rora.notifications.display"
let base: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service,
                           kSecAttrAccessGroup as String: group]
func item(_ account: String) -> [String: Any] { base.merging([kSecAttrAccount as String: account]) { $1 } }
func attributes(_ account: String) -> [String: Any]? {
    var query = item(account)
    query[kSecReturnAttributes as String] = true
    query[kSecMatchLimit as String] = kSecMatchLimitOne
    var out: CFTypeRef?
    return SecItemCopyMatching(query as CFDictionary, &out) == errSecSuccess ? out as? [String: Any] : nil
}
func wipe() {
    SecItemDelete(item("credential") as CFDictionary)
    SecItemDelete(item("boundary") as CFDictionary)
}

let now = Date().addingTimeInterval(86_400)
func credential(_ bearer: String, tag: String) -> RoraNotificationCredential {
    RoraNotificationCredential(credential: bearer, expiresAt: Date(timeIntervalSince1970: (now.timeIntervalSince1970).rounded()),
                               apiOrigin: "https://api.rorasocial.com", detailsPath: "/rora/main/push/display",
                               avatarPath: "/rora/main/push/display/avatar", bindingPath: "/rora/main/push/display/binding",
                               attachmentTag: tag)
}
let tagA = "0123456789abcdef0123456789abcdef", tagB = "fedcba9876543210fedcba9876543210"
let a = credential("rpd1.probe-a", tag: tagA), aReissued = credential("rpd1.probe-a-reissued", tag: tagA), b = credential("rpd1.probe-b", tag: tagB)

func state() -> (RoraNotificationCredential?, RoraNotificationBoundary?) {
    switch RoraNotificationStore.reading() {
    case .stored(let c, let bd): return (c, bd)
    case .absent(let bd): return (nil, bd)
    case .unavailable: return (nil, nil)
    }
}

let mode = CommandLine.arguments.dropFirst().first ?? "semantics"
switch mode {
case "semantics":
    wipe()
    expect(RoraNotificationStore.storageWorks(), "storage works in this access group")
    RoraNotificationStore.adopt(a)
    var (c, bd) = state()
    expect(c == a && bd?.state == .active, "adopt: A stored, boundary active")
    let credentialAttributes = attributes("credential")
    expect(credentialAttributes?[kSecAttrLabel as String] as? String == tagA, "credential item label is its tag")
    expect(credentialAttributes?[kSecAttrGeneric as String] as? Data == a.digest, "credential item generic is its digest")
    expect(attributes("boundary")?[kSecAttrLabel as String] as? String == String(bd!.generation), "boundary item label is its generation")

    // The revocation, unchanged since it was read: revoked, then deleted.
    RoraNotificationStore.forget(a, readWith: bd)
    (c, bd) = state()
    expect(c == nil && bd?.state == .revoked, "forget with the boundary read: A deleted, revoked")
    expect(RoraNotificationStore.mustClear(before: b, reading: RoraNotificationStore.reading()), "the next adoption clears first")

    // A late revocation after a reissue under the same tag (D4c), and after an
    // account change (D4b): the generation moved, nothing changes.
    wipe()
    RoraNotificationStore.adopt(a)
    let readWithA = state().1
    RoraNotificationStore.adopt(aReissued)
    RoraNotificationStore.forget(a, readWith: readWithA)
    (c, bd) = state()
    expect(c == aReissued && bd?.state == .active, "late revocation after a reissue: the reissue stays, active")
    RoraNotificationStore.clear()
    RoraNotificationStore.adopt(b)
    RoraNotificationStore.forget(a, readWith: readWithA)
    (c, bd) = state()
    expect(c == b && bd?.state == .active, "late revocation after an account change: B stays, active")

    // The two keychain calls forget relies on, one at a time.
    wipe()
    RoraNotificationStore.adopt(aReissued)
    var byOldDigest = item("credential")
    byOldDigest[kSecAttrLabel as String] = tagA
    byOldDigest[kSecAttrGeneric as String] = a.digest
    expect(SecItemDelete(byOldDigest as CFDictionary) == errSecItemNotFound, "delete by tag + another credential's digest matches nothing")
    expect(state().0 == aReissued, "the reissue is still stored")
    var byDigest = byOldDigest
    byDigest[kSecAttrGeneric as String] = aReissued.digest
    expect(SecItemDelete(byDigest as CFDictionary) == errSecSuccess, "delete by tag + its own digest removes it")
    RoraNotificationStore.adopt(a)
    let generation = state().1!.generation
    var stale = item("boundary")
    stale[kSecAttrLabel as String] = String(generation - 1)
    expect(SecItemUpdate(stale as CFDictionary, [kSecAttrComment as String: "x"] as CFDictionary) == errSecItemNotFound,
           "an update conditional on an older generation matches nothing")
    var current = item("boundary")
    current[kSecAttrLabel as String] = String(generation)
    expect(SecItemUpdate(current as CFDictionary, [kSecAttrComment as String: "x"] as CFDictionary) == errSecSuccess,
           "an update conditional on the current generation applies")

    // A credential stored before boundaries existed.
    wipe()
    RoraNotificationStore.adopt(a)
    SecItemDelete(item("boundary") as CFDictionary)
    RoraNotificationStore.forget(a, readWith: nil)
    (c, bd) = state()
    expect(c == nil && bd?.state == .revoked && bd?.generation == 1, "pre-boundary credential: boundary added as revoked, A deleted")
    RoraNotificationStore.adopt(a)
    SecItemDelete(item("credential") as CFDictionary)
    RoraNotificationStore.adopt(a)
    let before = state().1
    RoraNotificationStore.forget(a, readWith: nil)
    expect(state().0 == a && state().1 == before, "pre-boundary revocation when a boundary exists by now: the add fails, nothing changes")

    // Items written by the previous build: no digest, no generation label.
    wipe()
    let encoder = JSONEncoder(); encoder.dateEncodingStrategy = .iso8601
    SecItemAdd(item("credential").merging([kSecAttrLabel as String: tagA, kSecValueData as String: try! encoder.encode(a),
                                           kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]) { $1 } as CFDictionary, nil)
    SecItemAdd(item("boundary").merging([kSecValueData as String: try! encoder.encode(RoraNotificationBoundary(state: .active, generation: 9, at: Date())),
                                         kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly]) { $1 } as CFDictionary, nil)
    let legacy = state()
    RoraNotificationStore.forget(a, readWith: legacy.1)
    expect(state().0 == a && state().1 == legacy.1, "previous build's items: the revocation changes nothing it cannot condition")
    RoraNotificationStore.adopt(b)
    expect(state().0 == b && state().1?.state == .active && attributes("boundary")?[kSecAttrLabel as String] as? String == "10",
           "previous build's items: the next adoption writes the generation label")
    wipe()
    print("keychain semantics: \(checks - failures)/\(checks) passed")
    exit(failures == 0 ? 0 : 1)

case "stress":
    // Each process: read the counter's generation g, then update it only if
    // its label is still g (the extension's conditional mark). Every success
    // is an increment; across processes no two may succeed from the same g.
    let n = Int(CommandLine.arguments[2])!
    let me = CommandLine.arguments[3]
    var won = 0, lost = 0
    let counter = item("cas-counter")
    for _ in 0..<n {
        var query = counter
        query[kSecReturnAttributes as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &out) == errSecSuccess,
              let label = (out as? [String: Any])?[kSecAttrLabel as String] as? String, let g = Int(label) else { print("no counter"); exit(2) }
        var match = counter
        match[kSecAttrLabel as String] = String(g)
        let status = SecItemUpdate(match as CFDictionary, [kSecAttrLabel as String: String(g + 1),
                                                          kSecValueData as String: Data("\(me):\(g + 1)".utf8)] as CFDictionary)
        if status == errSecSuccess { won += 1 } else if status == errSecItemNotFound { lost += 1 } else { print("status \(status)"); exit(3) }
    }
    print("\(me) won \(won) lost \(lost)")

case "reset-counter":
    SecItemDelete(item("cas-counter") as CFDictionary)
    let status = SecItemAdd(item("cas-counter").merging([kSecAttrLabel as String: "0", kSecValueData as String: Data("start".utf8)]) { $1 } as CFDictionary, nil)
    print("counter reset \(status)")

case "read-counter":
    print("counter at \(attributes("cas-counter")?[kSecAttrLabel as String] as? String ?? "?")")
    SecItemDelete(item("cas-counter") as CFDictionary)

default:
    print("usage: kcprobe semantics | stress <n> <id> | reset-counter | read-counter")
}
