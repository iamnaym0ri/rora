import Foundation
import Network

// A point-in-time signal for the shared classifier, never a verdict that an API
// is reachable. No endpoints, interfaces or identifiers cross the bridge.
@available(iOS 14.2, macOS 11.0, *)
func roraPathProvesUnavailable(_ status: NWPath.Status, reason: NWPath.UnsatisfiedReason) -> Bool {
    // Permission/policy denials and requiresConnection are uncertainty, not
    // proof that the person's device has no usable network path.
    status == .unsatisfied && reason == .notAvailable
}

protocol RoraNetworkPathObserving: AnyObject {
    var update: ((Bool) -> Void)? { get set }
    func start(queue: DispatchQueue)
    func cancel()
}

private final class RoraSystemNetworkPath: RoraNetworkPathObserving {
    private let monitor = NWPathMonitor()
    var update: ((Bool) -> Void)?

    func start(queue: DispatchQueue) {
        // Do not read currentPath before the monitor's first OS observation.
        monitor.pathUpdateHandler = { [weak self] path in
            let unavailable: Bool
            if #available(iOS 14.2, macOS 11.0, *) {
                unavailable = roraPathProvesUnavailable(path.status, reason: path.unsatisfiedReason)
            } else {
                unavailable = false
            }
            self?.update?(unavailable)
        }
        monitor.start(queue: queue)
    }

    func cancel() {
        monitor.pathUpdateHandler = nil
        monitor.cancel()
    }
}

enum RoraNetworkPath {
    // Leave room for the bridge to resolve within the shared one-second budget.
    static let observationMilliseconds = 900

    static func read(completion: @escaping (Bool) -> Void) {
        observe(RoraSystemNetworkPath(), completion: completion)
    }

    // Internal seam exercises the same deadline, race and cleanup logic without
    // changing device settings or depending on a real outage.
    static func observe(_ observer: RoraNetworkPathObserving,
                        timeoutMilliseconds: Int = observationMilliseconds,
                        completion: @escaping (Bool) -> Void) {
        RoraNetworkPathRead(observer: observer,
                            timeoutMilliseconds: min(observationMilliseconds, max(0, timeoutMilliseconds)),
                            completion: completion).start()
    }
}

private final class RoraNetworkPathRead {
    private let observer: RoraNetworkPathObserving
    private let queue = DispatchQueue(label: "com.rorasocial.network-path")
    private let deadline: DispatchTime
    private var completion: ((Bool) -> Void)?
    private var timeout: DispatchWorkItem?

    init(observer: RoraNetworkPathObserving, timeoutMilliseconds: Int,
         completion: @escaping (Bool) -> Void) {
        self.observer = observer
        self.deadline = .now() + .milliseconds(timeoutMilliseconds)
        self.completion = completion
    }

    func start() {
        queue.async {
            // Serialize completion with the timeout even if an observer calls
            // back from another queue. Stale/late observations cannot win.
            self.observer.update = { [self] unavailable in
                queue.async { self.finish(unavailable && DispatchTime.now() < self.deadline) }
            }
            let timeout = DispatchWorkItem { self.finish(false) }
            self.timeout = timeout
            self.queue.asyncAfter(deadline: self.deadline, execute: timeout)
            self.observer.start(queue: self.queue)
        }
    }

    private func finish(_ unavailable: Bool) {
        guard let completion else { return }
        self.completion = nil
        observer.update = nil
        observer.cancel()
        timeout?.cancel()
        timeout = nil
        completion(unavailable)
    }
}
