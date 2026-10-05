import Foundation
import Security

// The app and the notification service extension write the same keychain
// items from two processes (notification contract v2, r5). These fixtures run
// RoraNotificationStore's own code for both sides on two threads, against an
// in-memory keychain with SecItem's matching (each call atomic; an update or a
// delete applies to the items matching every attribute of its query), and let
// a scheduler choose which side's keychain call goes next at every step, so
// every interleaving of the two is run. Compiled with
// RoraShared/RoraNotificationStore.swift and
// RoraNotificationService/NotificationPlan.swift by
// scripts/mobile/notificationPlan.test.mjs; no phone, network or server.
//
// The same scenarios also run against the previous algorithm (forget by tag,
// then mark revoked unconditionally; the adoption decided from two separate
// reads), which must fail: D4b (revoked left beside a newly adopted
// credential) and D4c (a reissue under the same tag deleted by a late
// revocation of the one before).

var failures = 0
var checks = 0
func expect(_ condition: @autoclosure () -> Bool, _ label: String) {
    checks += 1
    if !condition() {
        failures += 1
        print("FAIL: \(label)")
    }
}

// MARK: - A scheduler that runs every interleaving

final class Interleaver {
    private let condition = NSCondition()
    private var waiting = Set<Int>()
    private var finished = Set<Int>()
    private var granted: Int?
    private var actors = 0

    /// Every keychain call from an actor thread waits here for its turn. Calls
    /// from the main thread (setting up, checking) are not scheduled.
    func turn<T>(_ call: () -> T) -> T {
        guard let me = Thread.current.threadDictionary["rora.actor"] as? Int else { return call() }
        condition.lock()
        waiting.insert(me)
        condition.broadcast()
        while granted != me { condition.wait() }
        waiting.remove(me)
        condition.unlock()
        let result = call()
        condition.lock()
        granted = nil
        condition.broadcast()
        condition.unlock()
        return result
    }

    /// Runs the actors concurrently. At each step every unfinished actor is
    /// waiting at a keychain call; the one `prefix` names goes, then the
    /// lowest-numbered. Returns the step-by-step choices and alternatives.
    func run(_ bodies: [() -> Void], prefix: [Int]) -> [(chosen: Int, ready: [Int])] {
        condition.lock()
        waiting = []
        finished = []
        granted = nil
        actors = bodies.count
        condition.unlock()
        for (id, body) in bodies.enumerated() {
            Thread {
                Thread.current.threadDictionary["rora.actor"] = id
                body()
                self.condition.lock()
                self.finished.insert(id)
                self.condition.broadcast()
                self.condition.unlock()
            }.start()
        }
        var trace: [(chosen: Int, ready: [Int])] = []
        condition.lock()
        while true {
            while granted != nil || waiting.count + finished.count < actors { condition.wait() }
            if finished.count == actors { break }
            let ready = waiting.sorted()
            let step = trace.count
            let chosen = step < prefix.count && ready.contains(prefix[step]) ? prefix[step] : ready[0]
            trace.append((chosen, ready))
            granted = chosen
            condition.broadcast()
        }
        condition.unlock()
        return trace
    }

    /// Every schedule exactly once (depth first over the choices).
    func everySchedule(_ makeRun: () -> [() -> Void], _ check: () -> Void) -> Int {
        var pending: [[Int]] = [[]]
        var runs = 0
        while let prefix = pending.popLast() {
            let trace = run(makeRun(), prefix: prefix)
            runs += 1
            check()
            for step in prefix.count..<trace.count {
                for other in trace[step].ready where other != trace[step].chosen {
                    pending.append(trace[..<step].map(\.chosen) + [other])
                }
            }
        }
        return runs
    }
}

let interleaver = Interleaver()

// MARK: - An in-memory keychain with SecItem's matching

final class MemoryKeychain: RoraKeychain {
    private let lock = NSLock()
    private var items: [[String: Any]] = []
    private static let control: Set<String> = [kSecReturnData as String, kSecMatchLimit as String]
    private static let identity = [kSecClass, kSecAttrService, kSecAttrAccount, kSecAttrAccessGroup].map { $0 as String }

    private static func same(_ a: Any?, _ b: Any?) -> Bool {
        switch (a, b) {
        case (nil, nil): return true
        case let (a?, b?): return (a as AnyObject).isEqual(b)
        default: return false
        }
    }

    private static func matches(_ item: [String: Any], _ query: [String: Any]) -> Bool {
        query.allSatisfy { key, value in control.contains(key) || same(item[key], value) }
    }

    private func locked<T>(_ body: () -> T) -> T {
        interleaver.turn {
            lock.lock()
            defer { lock.unlock() }
            return body()
        }
    }

    func reset(_ seed: [[String: Any]] = []) {
        lock.lock()
        items = seed
        lock.unlock()
    }

    func copy(_ query: [String: Any]) -> (status: OSStatus, data: Data?) {
        locked {
            guard let item = items.first(where: { Self.matches($0, query) }) else { return (errSecItemNotFound, nil) }
            return (errSecSuccess, item[kSecValueData as String] as? Data)
        }
    }

    func update(_ query: [String: Any], _ attributes: [String: Any]) -> OSStatus {
        locked {
            let hits = items.indices.filter { Self.matches(items[$0], query) }
            guard !hits.isEmpty else { return errSecItemNotFound }
            for index in hits { items[index].merge(attributes) { $1 } }
            return errSecSuccess
        }
    }

    func add(_ attributes: [String: Any]) -> OSStatus {
        locked {
            let duplicate = items.contains { item in Self.identity.allSatisfy { Self.same(item[$0], attributes[$0]) } }
            guard !duplicate else { return errSecDuplicateItem }
            items.append(attributes)
            return errSecSuccess
        }
    }

    func delete(_ query: [String: Any]) -> OSStatus {
        locked {
            let before = items.count
            items.removeAll { Self.matches($0, query) }
            return items.count < before ? errSecSuccess : errSecItemNotFound
        }
    }
}

let keychain = MemoryKeychain()
RoraNotificationStore.keychain = keychain
RoraNotificationStore.accessGroup = "9W8CN9V8NR.com.rorasocial.app.notifications"

// MARK: - Fixtures

let tagA = "0123456789abcdef0123456789abcdef"
let tagB = "fedcba9876543210fedcba9876543210"
let now = Date(timeIntervalSince1970: 1_790_000_000)
func credential(_ bearer: String, tag: String) -> RoraNotificationCredential {
    RoraNotificationCredential(credential: bearer, expiresAt: now.addingTimeInterval(86_400), apiOrigin: "https://api.rorasocial.com",
                               detailsPath: "/rora/main/push/display", avatarPath: "/rora/main/push/display/avatar",
                               bindingPath: "/rora/main/push/display/binding", attachmentTag: tag)
}
let credentialA = credential("rpd1.account-a", tag: tagA)
let credentialB = credential("rpd1.account-b", tag: tagB)
let reissueA = credential("rpd1.account-a-reissued", tag: tagA)

func push(for tag: String) -> [AnyHashable: Any] {
    ["aps": ["alert": ["title": "Rora", "body": "You have 1 new message"], "mutable-content": 1],
     "r": ["v": "2", "e": "9001", "a": tag, "c": "directMessages", "g": "221d4689dd4b807b1fe3d619f93ebcc0", "n": "1", "s": "1"]]
}

/// A stored, current credential A, as an adoption by this build leaves it.
func seedCurrentA() {
    keychain.reset()
    RoraNotificationStore.adopt(credentialA)
}

/// As a build before this change left it: no digest on the credential, no
/// generation label on the boundary.
func seedLegacyA() {
    let encoder = JSONEncoder()
    encoder.dateEncodingStrategy = .iso8601
    let base: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "rora.notifications.display",
                               kSecAttrAccessGroup as String: RoraNotificationStore.accessGroup!]
    keychain.reset([
        base.merging([kSecAttrAccount as String: "credential", kSecAttrLabel as String: tagA,
                      kSecValueData as String: try! encoder.encode(credentialA)]) { $1 },
        base.merging([kSecAttrAccount as String: "boundary",
                      kSecValueData as String: try! encoder.encode(RoraNotificationBoundary(state: .active, generation: 7, at: now))]) { $1 },
    ])
}

func finalState() -> (credential: RoraNotificationCredential?, boundary: RoraNotificationBoundary?) {
    switch RoraNotificationStore.reading() {
    case .stored(let value, let boundary): return (value, boundary)
    case .absent(let boundary): return (nil, boundary)
    case .unavailable: return (nil, nil)
    }
}

// MARK: - The two sides, as the code runs them

/// The extension: a push for A's tag arrives and the details request goes out
/// with the credential it read. The server has revoked A, so a request made
/// with A answers `credential_revoked` (NotificationService.enrich,
/// `.minimalAndForget`); one made with a credential adopted since (a reissue)
/// is answered for that one, which is not revoked.
func extensionHearsRevoked(for tag: String, forget: @escaping (RoraNotificationCredential, RoraNotificationBoundary?) -> Void) -> () -> Void {
    {
        let reading = RoraNotificationStore.reading()
        guard case .fetch(_, let stored, let boundary) = RoraNotificationPlan.route(userInfo: push(for: tag), reading: reading, now: now),
              stored == credentialA else { return }
        forget(stored, boundary)
    }
}

/// The app: a registration hands over `value` (setNotificationCredential).
/// `cleared` records whether it cleared what the binding before showed.
final class Flag { var value = false }
func appAdopts(_ value: RoraNotificationCredential, cleared: Flag, decide: @escaping (RoraNotificationCredential) -> Bool) -> () -> Void {
    {
        if decide(value) {
            cleared.value = true
            RoraNotificationStore.clear()
        }
        RoraNotificationStore.adopt(value)
    }
}

let currentForget: (RoraNotificationCredential, RoraNotificationBoundary?) -> Void = { RoraNotificationStore.forget($0, readWith: $1) }
let currentDecide: (RoraNotificationCredential) -> Bool = { RoraNotificationStore.mustClear(before: $0, reading: RoraNotificationStore.reading()) }

// The previous algorithm, rebuilt from the same keychain calls.
let previousForget: (RoraNotificationCredential, RoraNotificationBoundary?) -> Void = { stored, _ in
    let base: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "rora.notifications.display",
                               kSecAttrAccessGroup as String: RoraNotificationStore.accessGroup!]
    let byTag = base.merging([kSecAttrAccount as String: "credential", kSecAttrLabel as String: stored.attachmentTag]) { $1 }
    guard keychain.delete(byTag) == errSecSuccess else { return }
    let boundaryItem = base.merging([kSecAttrAccount as String: "boundary"]) { $1 }
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .iso8601
    let encoder = JSONEncoder()
    encoder.dateEncodingStrategy = .iso8601
    let read = keychain.copy(boundaryItem.merging([kSecReturnData as String: true]) { $1 })
    let generation = read.data.flatMap { try? decoder.decode(RoraNotificationBoundary.self, from: $0) }?.generation ?? 0
    let revoked = try! encoder.encode(RoraNotificationBoundary(state: .revoked, generation: generation + 1, at: now))
    if keychain.update(boundaryItem, [kSecValueData as String: revoked]) == errSecItemNotFound {
        _ = keychain.add(boundaryItem.merging([kSecValueData as String: revoked]) { $1 })
    }
}
let previousDecide: (RoraNotificationCredential) -> Bool = { value in
    var replacing = RoraNotificationStore.boundary()?.state == .revoked
    if case .stored(let previous, _) = RoraNotificationStore.reading(), previous.attachmentTag != value.attachmentTag { replacing = true }
    return replacing
}

// MARK: - Scenarios

struct Outcome {
    var runs = 0
    var violations: [String] = []
}

/// Runs every interleaving of `sides` from `seed` and checks each final state.
func explore(_ seed: @escaping () -> Void, _ sides: @escaping () -> [() -> Void],
             _ check: @escaping () -> String?) -> Outcome {
    var outcome = Outcome()
    outcome.runs = interleaver.everySchedule({ seed(); return sides() }) {
        if let problem = check(), !outcome.violations.contains(problem) { outcome.violations.append(problem) }
    }
    return outcome
}

func adoptWhileRevoking(_ adopted: RoraNotificationCredential, forget: @escaping (RoraNotificationCredential, RoraNotificationBoundary?) -> Void,
                        decide: @escaping (RoraNotificationCredential) -> Bool, seed: @escaping () -> Void = seedCurrentA) -> Outcome {
    let cleared = Flag()
    return explore(seed, {
        cleared.value = false
        return [extensionHearsRevoked(for: tagA, forget: forget), appAdopts(adopted, cleared: cleared, decide: decide)]
    }) {
        let state = finalState()
        if state.credential != adopted { return "the adopted credential is not what is stored" }
        if state.boundary?.state != .active { return "the boundary is \(state.boundary.map { $0.state.rawValue } ?? "missing") beside the adopted credential" }
        if adopted.attachmentTag != tagA && !cleared.value { return "another binding was adopted without clearing what A showed" }
        return nil
    }
}

// D4b: the app adopts another account's binding while the extension hears
// that A's was revoked.
let switchNow = adoptWhileRevoking(credentialB, forget: currentForget, decide: currentDecide)
expect(switchNow.violations.isEmpty, "account change during a revocation: every interleaving ends with B current and A cleared \(switchNow.violations)")
expect(switchNow.runs > 100, "account change during a revocation: \(switchNow.runs) interleavings run")
let switchBefore = adoptWhileRevoking(credentialB, forget: previousForget, decide: previousDecide)
expect(switchBefore.violations.contains { $0.hasPrefix("the boundary is revoked") },
       "previous algorithm: some interleaving leaves revoked beside B (D4b reproduced) \(switchBefore.violations)")

// D4c: a reissue under the same tag (protocol downgrade, then upgrade) while
// a late revocation of the credential before it arrives.
let reissueNow = adoptWhileRevoking(reissueA, forget: currentForget, decide: currentDecide)
expect(reissueNow.violations.isEmpty, "reissue under the same tag during a revocation: every interleaving keeps the reissue \(reissueNow.violations)")
let reissueBefore = adoptWhileRevoking(reissueA, forget: previousForget, decide: previousDecide)
expect(reissueBefore.violations.contains("the adopted credential is not what is stored"),
       "previous algorithm: some interleaving deletes the reissue (D4c reproduced) \(reissueBefore.violations)")

// Items left by the previous build (no digest, no generation label): the
// extension changes nothing it cannot condition, the app's adoption is whole.
let legacySwitch = adoptWhileRevoking(credentialB, forget: currentForget, decide: currentDecide, seed: seedLegacyA)
expect(legacySwitch.violations.isEmpty, "previous build's items, account change during a revocation: B current, A cleared \(legacySwitch.violations)")
seedLegacyA()
extensionHearsRevoked(for: tagA, forget: currentForget)()
let legacyAlone = finalState()
expect(legacyAlone.credential == credentialA && legacyAlone.boundary?.state == .active,
       "previous build's items, revocation alone: nothing changed (the push itself is minimal; the app's binding check clears)")

// The revocation alone: revoked, credential gone, so the app clears next.
seedCurrentA()
extensionHearsRevoked(for: tagA, forget: currentForget)()
let alone = finalState()
expect(alone.credential == nil && alone.boundary?.state == .revoked, "revocation alone: credential deleted, boundary revoked")
expect(RoraNotificationStore.mustClear(before: credentialB, reading: RoraNotificationStore.reading()), "after it, the next adoption clears first")

// A credential stored before boundaries existed: the revocation adds the
// boundary only if none appeared meanwhile.
keychain.reset()
let encoder = JSONEncoder()
encoder.dateEncodingStrategy = .iso8601
RoraNotificationStore.adopt(credentialA)
let preBoundary: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "rora.notifications.display",
                                  kSecAttrAccount as String: "boundary", kSecAttrAccessGroup as String: RoraNotificationStore.accessGroup!]
_ = keychain.delete(preBoundary)
let noBoundary = explore({
    keychain.reset()
    RoraNotificationStore.adopt(credentialA)
    _ = keychain.delete(preBoundary)
}, {
    [extensionHearsRevoked(for: tagA, forget: currentForget), appAdopts(credentialB, cleared: Flag(), decide: currentDecide)]
}) {
    let state = finalState()
    return state.credential == credentialB && state.boundary?.state == .active ? nil : "pre-boundary credential: B not current"
}
expect(noBoundary.violations.isEmpty, "pre-boundary credential, account change during a revocation: B current \(noBoundary.violations)")

// Logout during a revocation: whatever the order, nothing is left stored
// and the binding has ended.
let logout = explore(seedCurrentA, {
    [extensionHearsRevoked(for: tagA, forget: currentForget), { RoraNotificationStore.clear() }]
}) {
    let state = finalState()
    return state.credential == nil && state.boundary?.ended == true ? nil : "logout during a revocation left \(String(describing: state))"
}
expect(logout.violations.isEmpty, "logout during a revocation: nothing stored, binding ended \(logout.violations)")

// The app's sweep (or binding check) during a revocation: it clears when it
// sees revoked; otherwise the mark is still there for its next run.
let sweep = explore(seedCurrentA, {
    [extensionHearsRevoked(for: tagA, forget: currentForget), {
        if RoraNotificationStore.boundary()?.state == .revoked { RoraNotificationStore.clear() }
    }]
}) {
    let state = finalState()
    return state.credential == nil && state.boundary?.ended == true ? nil : "sweep during a revocation left \(String(describing: state))"
}
expect(sweep.violations.isEmpty, "sweep during a revocation: credential gone, binding ended \(sweep.violations)")

// Two pushes hear the revocation at once (two extension instances).
let twice = explore(seedCurrentA, {
    [extensionHearsRevoked(for: tagA, forget: currentForget), extensionHearsRevoked(for: tagA, forget: currentForget)]
}) {
    let state = finalState()
    return state.credential == nil && state.boundary?.state == .revoked ? nil : "two revocations left \(String(describing: state))"
}
expect(twice.violations.isEmpty, "two revocations at once: credential gone, revoked once \(twice.violations)")

let total = [switchNow, switchBefore, reissueNow, reissueBefore, legacySwitch, noBoundary, logout, sweep, twice].map(\.runs).reduce(0, +)
print("interleavings: account change \(switchNow.runs), reissue \(reissueNow.runs), previous build's items \(legacySwitch.runs), pre-boundary \(noBoundary.runs), logout \(logout.runs), sweep \(sweep.runs), two revocations \(twice.runs); previous algorithm \(switchBefore.runs + reissueBefore.runs); total \(total)")
print("notification store races: \(checks - failures)/\(checks) passed")
exit(failures == 0 ? 0 : 1)
