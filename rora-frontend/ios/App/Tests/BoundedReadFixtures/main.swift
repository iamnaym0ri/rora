import Foundation
import Network

// The extension's bounded read (RoraBoundedRead, contract r5 §4: "clients cap
// the read at 2 MB and 4 s") against a real HTTP server on this Mac's
// loopback, through URLSession as the extension configures it. An answer over
// the limit must end the read early, not after the whole body: the server
// counts what it managed to send before the reader hung up, and the process's
// peak memory must not grow by the body's size. The previous whole-body read
// runs last, as the reference that does grow. Compiled with
// RoraShared/RoraNotificationStore.swift and
// RoraNotificationService/NotificationPlan.swift by
// scripts/mobile/notificationPlan.test.mjs.

var failures = 0
var checks = 0
func expect(_ condition: @autoclosure () -> Bool, _ label: String) {
    checks += 1
    if !condition() {
        failures += 1
        print("FAIL: \(label)")
    }
}

let mib = 1024 * 1024
let limit = RoraNotificationPlan.avatarMaxBytes

/// What each path answers. `declared` sends a Content-Length; without it the
/// body ends when the connection closes.
struct Route {
    let status: Int
    let type: String
    let size: Int
    let declared: Bool
    var location: String? = nil
}

final class Server {
    private let listener: NWListener
    private let queue = DispatchQueue(label: "bounded-read-server")
    private let lock = NSLock()
    private var sent: [String: Int] = [:]
    let routes: [String: Route]

    init(routes: [String: Route]) throws {
        self.routes = routes
        let parameters = NWParameters.tcp
        parameters.requiredLocalEndpoint = NWEndpoint.hostPort(host: "127.0.0.1", port: .any)
        listener = try NWListener(using: parameters)
        listener.newConnectionHandler = { [weak self] connection in self?.serve(connection) }
    }

    var port: UInt16 {
        let ready = DispatchSemaphore(value: 0)
        listener.stateUpdateHandler = { if case .ready = $0 { ready.signal() } }
        listener.start(queue: queue)
        ready.wait()
        return listener.port!.rawValue
    }

    func bytesSent(_ path: String) -> Int {
        lock.lock()
        defer { lock.unlock() }
        return sent[path] ?? 0
    }

    private func serve(_ connection: NWConnection) {
        connection.start(queue: queue)
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65_536) { [weak self] data, _, _, _ in
            guard let self, let data, let request = String(data: data, encoding: .utf8),
                  let path = request.split(separator: " ").dropFirst().first.map(String.init),
                  let route = self.routes[path] else { connection.cancel(); return }
            var head = "HTTP/1.1 \(route.status) X\r\nContent-Type: \(route.type)\r\nConnection: close\r\n"
            if route.declared { head += "Content-Length: \(route.size)\r\n" }
            if let location = route.location { head += "Location: \(location)\r\n" }
            head += "\r\n"
            connection.send(content: Data(head.utf8), completion: .contentProcessed { _ in })
            self.stream(path, remaining: route.size, on: connection)
        }
    }

    /// The body in 64 KiB pieces, each sent when the previous one was taken,
    /// so the count stops where the reader stopped reading.
    private func stream(_ path: String, remaining: Int, on connection: NWConnection) {
        guard remaining > 0 else {
            connection.send(content: nil, contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { _ in connection.cancel() })
            return
        }
        let piece = min(remaining, 65_536)
        connection.send(content: Data(repeating: 0x5A, count: piece), completion: .contentProcessed { [weak self] error in
            guard let self else { return }
            guard error == nil else { connection.cancel(); return }
            self.lock.lock()
            self.sent[path, default: 0] += piece
            self.lock.unlock()
            self.stream(path, remaining: remaining - piece, on: connection)
        })
    }
}

/// The extension's session (NotificationService.session()).
func extensionSession() -> URLSession {
    let configuration = URLSessionConfiguration.ephemeral
    configuration.httpCookieStorage = nil
    configuration.httpShouldSetCookies = false
    configuration.urlCache = nil
    configuration.requestCachePolicy = .reloadIgnoringLocalCacheData
    configuration.timeoutIntervalForRequest = RoraNotificationPlan.avatarTimeout
    configuration.timeoutIntervalForResource = RoraNotificationPlan.avatarTimeout
    configuration.waitsForConnectivity = false
    return URLSession(configuration: configuration)
}

func peakMemory() -> Int {
    var usage = rusage()
    getrusage(RUSAGE_SELF, &usage)
    return Int(usage.ru_maxrss) // bytes on macOS
}

let huge = 256 * mib
let server = try Server(routes: [
    "/small": Route(status: 200, type: "image/png", size: 1000, declared: true),
    "/exact": Route(status: 200, type: "image/jpeg", size: limit, declared: true),
    "/exact-undeclared": Route(status: 200, type: "image/jpeg", size: limit, declared: false),
    "/one-over-undeclared": Route(status: 200, type: "image/jpeg", size: limit + 1, declared: false),
    "/huge-declared": Route(status: 200, type: "image/png", size: huge, declared: true),
    "/huge-undeclared": Route(status: 200, type: "image/png", size: huge, declared: false),
    "/details-huge": Route(status: 200, type: "application/json", size: 8 * mib, declared: false),
    "/redirect": Route(status: 302, type: "text/plain", size: 0, declared: true, location: "/small"),
    "/reference": Route(status: 200, type: "image/png", size: 64 * mib, declared: true),
])
let origin = "http://127.0.0.1:\(server.port)"

func read(_ path: String, limit: Int = limit) async -> (RoraBoundedAnswer?, TimeInterval) {
    let session = extensionSession()
    defer { session.invalidateAndCancel() }
    let started = Date()
    var request = URLRequest(url: URL(string: origin + path)!)
    request.setValue("Bearer rpd1.fixture", forHTTPHeaderField: "Authorization")
    let answer = await RoraBoundedRead.get(request, limit: limit, session: session)
    return (answer, Date().timeIntervalSince(started))
}

if #available(macOS 12.0, *) {
    let memoryAtStart = peakMemory()

    let (small, _) = await read("/small")
    expect(small?.status == 200 && small?.body?.count == 1000 && small?.mimeType == "image/png", "a small picture is read whole")
    expect(RoraNotificationPlan.avatarOutcome(status: small?.status, mimeType: small?.mimeType, body: small?.body) == .picture(small!.body!),
           "and used")

    let (exact, _) = await read("/exact")
    expect(exact?.body?.count == limit, "exactly 2 MB, declared: read whole")
    let (exactUndeclared, _) = await read("/exact-undeclared")
    expect(exactUndeclared?.body?.count == limit, "exactly 2 MB, no length: read whole")
    let (oneOver, _) = await read("/one-over-undeclared")
    expect(oneOver != nil && oneOver?.body == nil, "one byte over 2 MB, no length: not used")
    expect(RoraNotificationPlan.avatarOutcome(status: oneOver?.status, mimeType: oneOver?.mimeType, body: oneOver?.body) == .roraIcon,
           "and the Rora icon is shown")

    let (declared, declaredTime) = await read("/huge-declared")
    expect(declared?.status == 200 && declared?.body == nil, "256 MB declared: stopped at the headers, not used")
    let declaredSent = server.bytesSent("/huge-declared")

    let (undeclared, undeclaredTime) = await read("/huge-undeclared")
    expect(undeclared?.status == 200 && undeclared?.body == nil, "256 MB with no length: stopped past 2 MB, not used")
    let undeclaredSent = server.bytesSent("/huge-undeclared")

    let (details, _) = await read("/details-huge", limit: RoraNotificationPlan.detailsMaxBytes)
    expect(details != nil && details?.body == nil, "8 MB of details: stopped past 64 KiB")
    expect(RoraNotificationPlan.detailsOutcome(status: details?.status, body: details?.body) == .generic, "and the generic text is shown")

    let (redirect, _) = await read("/redirect")
    expect(redirect?.status == 302 && redirect?.body?.isEmpty == true, "a redirect is not followed: the 302 is the answer")

    let memoryAfterBounded = peakMemory()
    // Loopback is fast and the kernel buffers some of what is sent, so the
    // server gets a few megabytes out before the hang-up reaches it; the
    // whole body would be 256 MB.
    expect(declaredSent < 32 * mib, "the declared read ended early: the server sent \(declaredSent / 1024) KiB of 256 MiB")
    expect(undeclaredSent < 32 * mib, "the undeclared read ended early: the server sent \(undeclaredSent / 1024) KiB of 256 MiB")
    expect(memoryAfterBounded - memoryAtStart < 48 * mib,
           "peak memory grew \((memoryAfterBounded - memoryAtStart) / mib) MiB over all bounded reads (a whole 256 MB body would be 256 MiB)")

    // The reference: the previous whole-body read of a 64 MB picture.
    let session = extensionSession()
    var request = URLRequest(url: URL(string: origin + "/reference")!)
    request.setValue("Bearer rpd1.fixture", forHTTPHeaderField: "Authorization")
    let (wholeBody, _) = try await session.data(for: request, delegate: RoraNoRedirects.shared)
    session.invalidateAndCancel()
    let memoryAfterWhole = peakMemory()
    expect(wholeBody.count == 64 * mib && RoraNotificationPlan.avatarOutcome(status: 200, mimeType: "image/png", body: wholeBody) == .roraIcon,
           "reference: the previous read took all 64 MB before refusing it")
    expect(memoryAfterWhole - memoryAfterBounded >= 48 * mib,
           "reference: and peak memory grew \((memoryAfterWhole - memoryAfterBounded) / mib) MiB (the check above can see it)")

    print(String(format: "bounded read: 256 MB declared ended in %.3f s after %d KiB sent; undeclared in %.3f s after %d KiB sent; peak memory +%d MiB bounded, +%d MiB for the 64 MB reference",
                 declaredTime, declaredSent / 1024, undeclaredTime, undeclaredSent / 1024,
                 (memoryAfterBounded - memoryAtStart) / mib, (memoryAfterWhole - memoryAfterBounded) / mib))
} else {
    expect(false, "needs macOS 12")
}

print("bounded read fixtures: \(checks - failures)/\(checks) passed")
exit(failures == 0 ? 0 : 1)
