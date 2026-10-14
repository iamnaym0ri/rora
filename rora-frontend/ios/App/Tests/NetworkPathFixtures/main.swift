import Foundation
import Network

var checks = 0
var failures = 0
func expect(_ condition: @autoclosure () -> Bool, _ label: String) {
    checks += 1
    if !condition() { failures += 1; print("FAIL: \(label)") }
}

if #available(macOS 11.0, iOS 14.2, *) {
    expect(roraPathProvesUnavailable(.unsatisfied, reason: .notAvailable), "current no-path observation")
    expect(!roraPathProvesUnavailable(.satisfied, reason: .notAvailable), "available path is not offline")
    expect(!roraPathProvesUnavailable(.requiresConnection, reason: .notAvailable), "requiresConnection is uncertain")
    for reason in [NWPath.UnsatisfiedReason.cellularDenied, .wifiDenied, .localNetworkDenied] {
        expect(!roraPathProvesUnavailable(.unsatisfied, reason: reason), "permission/policy denial is uncertain")
    }
    if #available(macOS 14.0, iOS 17.0, *) {
        expect(!roraPathProvesUnavailable(.unsatisfied, reason: .vpnInactive), "inactive VPN is uncertain")
    }
}

final class FakePath: RoraNetworkPathObserving {
    private let lock = NSLock()
    private var handler: ((Bool) -> Void)?
    private var cancellations = 0
    private var starts = 0
    let events: [(Int, Bool)]
    init(_ events: [(Int, Bool)]) { self.events = events }
    var update: ((Bool) -> Void)? {
        get { lock.lock(); defer { lock.unlock() }; return handler }
        set { lock.lock(); handler = newValue; lock.unlock() }
    }
    var cancelCount: Int { lock.lock(); defer { lock.unlock() }; return cancellations }
    var startCount: Int { lock.lock(); defer { lock.unlock() }; return starts }
    func start(queue: DispatchQueue) {
        lock.lock(); starts += 1; lock.unlock()
        // Intentionally retain an already-delivered callback: cancellation must
        // also make an in-flight late/duplicate callback harmless.
        let callback = update
        for (delay, value) in events {
            queue.asyncAfter(deadline: .now() + .milliseconds(delay)) { callback?(value) }
        }
    }
    func cancel() { lock.lock(); cancellations += 1; lock.unlock() }
}

final class Outcome {
    private let lock = NSLock()
    private var values: [Bool] = []
    let done = DispatchSemaphore(value: 0)
    func add(_ value: Bool) { lock.lock(); values.append(value); lock.unlock(); done.signal() }
    var received: [Bool] { lock.lock(); defer { lock.unlock() }; return values }
}

func exercise(_ label: String, _ events: [(Int, Bool)], timeout: Int, expected: Bool) {
    let path = FakePath(events), outcome = Outcome()
    RoraNetworkPath.observe(path, timeoutMilliseconds: timeout, completion: outcome.add)
    expect(outcome.done.wait(timeout: .now() + 1.5) == .success, "\(label): bounded completion")
    Thread.sleep(forTimeInterval: 0.065)
    expect(outcome.received == [expected], "\(label): exactly one correct result")
    expect(path.cancelCount == 1, "\(label): monitor canceled once")
    expect(path.update == nil, "\(label): observer handler released")
    expect(path.startCount == 1, "\(label): one fresh monitor")
}

exercise("available", [(0, false)], timeout: 30, expected: false)
exercise("no path", [(0, true)], timeout: 30, expected: true)
exercise("duplicate callback", [(0, true), (3, false), (40, true)], timeout: 30, expected: true)
exercise("silent/uninitialized", [], timeout: 20, expected: false)
exercise("late no-path observation", [(40, true)], timeout: 10, expected: false)
exercise("expired deadline", [(0, true)], timeout: 0, expected: false)

let first = FakePath([(0, true)]), second = FakePath([])
let firstResult = Outcome(), secondResult = Outcome()
RoraNetworkPath.observe(first, timeoutMilliseconds: 20, completion: firstResult.add)
RoraNetworkPath.observe(second, timeoutMilliseconds: 20, completion: secondResult.add)
expect(firstResult.done.wait(timeout: .now() + 1) == .success, "concurrent first completes")
expect(secondResult.done.wait(timeout: .now() + 1) == .success, "concurrent second completes")
expect(firstResult.received == [true] && secondResult.received == [false], "concurrent results remain isolated")
expect(first.cancelCount == 1 && second.cancelCount == 1, "concurrent monitors both cleaned")

let silent = FakePath([]), capped = Outcome(), started = DispatchTime.now()
RoraNetworkPath.observe(silent, timeoutMilliseconds: 5_000, completion: capped.add)
expect(capped.done.wait(timeout: .now() + 1.2) == .success, "large requested timeout is bounded")
let elapsed = Double(DispatchTime.now().uptimeNanoseconds - started.uptimeNanoseconds) / 1_000_000_000
expect(elapsed < 1.0 && capped.received == [false], "unknown resolves within one second in this run")
expect(silent.cancelCount == 1 && silent.update == nil, "timeout cleans monitor and handler")

// Read-only real OS observation on the Mac, never a simulated device verdict.
let actual = Outcome()
RoraNetworkPath.read(completion: actual.add)
expect(actual.done.wait(timeout: .now() + 1.2) == .success, "real NWPathMonitor bounded smoke check")
expect(actual.received.count == 1, "real monitor resolves once")
print("network path fixtures: \(checks - failures)/\(checks) passed")
exit(failures == 0 ? 0 : 1)
