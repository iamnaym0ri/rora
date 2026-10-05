import Foundation

// Fixtures for the notification service extension's decisions (notification
// contract v2, r5). Compiled together with RoraShared/RoraNotificationStore.swift
// and RoraNotificationService/NotificationPlan.swift (all three listed in
// scripts/mobile/notificationPlan.test.mjs) and run on a Mac by test:mobile; nothing
// here needs a phone, a network or the server.

var failures = 0
var checks = 0
func expect(_ condition: @autoclosure () -> Bool, _ label: String) {
    checks += 1
    if !condition() {
        failures += 1
        print("FAIL: \(label)")
    }
}

func push(_ fields: [String: Any]) -> [AnyHashable: Any] {
    ["aps": ["alert": ["title": "Rora", "body": "You have 3 new messages"], "mutable-content": 1], "r": fields]
}
let tag = "0123456789abcdef0123456789abcdef"
let group = "fedcba9876543210fedcba9876543210"
let v2: [String: Any] = ["v": "2", "e": "evt_1", "a": tag, "c": "directMessages", "g": group, "n": "3", "s": "1", "b": "7"]
let now = Date(timeIntervalSince1970: 1_790_000_000)

func credential(tag: String = tag, expires: Date = now.addingTimeInterval(86_400),
                bindingPath: String? = "/rora/main/push/display/binding") -> RoraNotificationCredential {
    RoraNotificationCredential(credential: "rpd1.fixture", expiresAt: expires, apiOrigin: "https://api.rorasocial.com",
                               detailsPath: "/rora/main/push/display", avatarPath: "/rora/main/push/display/avatar",
                               bindingPath: bindingPath, attachmentTag: tag)
}
func json(_ object: Any) -> Data { try! JSONSerialization.data(withJSONObject: object) }

// ── The payload ─────────────────────────────────────────────────────────
let parsed = RoraConversationPush(userInfo: push(v2))
expect(parsed?.event == "evt_1" && parsed?.count == 3 && parsed?.alerts == true && parsed?.badge == 7, "v2 push parses")
// Contract r5, Appendix A, exactly as the server's builder produces it (aps.category included).
let appendixA = try! JSONSerialization.jsonObject(with: Data("""
{"aps":{"alert":{"title":"Rora","body":"You have 3 new messages"},"sound":"default","thread-id":"221d4689dd4b807b1fe3d619f93ebcc0","badge":7,"mutable-content":1,"interruption-level":"active","category":"rora.conversation.n3"},"r":{"v":"2","e":"9001","a":"a1b2c3d4e5f60718293a4b5c6d7e8f90","c":"directMessages","g":"221d4689dd4b807b1fe3d619f93ebcc0","n":"3","s":"1","b":"7"}}
""".utf8)) as! [AnyHashable: Any]
let fromServer = RoraConversationPush(userInfo: appendixA)
expect(fromServer?.event == "9001" && fromServer?.count == 3 && fromServer?.badge == 7 && fromServer?.alerts == true, "r5 Appendix A payload parses")
expect(((appendixA["aps"] as? [String: Any])?["category"] as? String) == RoraNotificationCategory.forUnread(3), "server's aps.category is a registered count category")
let appendixQuiet = try! JSONSerialization.jsonObject(with: Data("""
{"aps":{"alert":{"title":"Rora","body":"You have 9+ new messages"},"thread-id":"221d4689dd4b807b1fe3d619f93ebcc0","mutable-content":1,"interruption-level":"passive","category":"rora.conversation.n9plus"},"r":{"v":"2","e":"9002","a":"a1b2c3d4e5f60718293a4b5c6d7e8f90","c":"directMessages","g":"221d4689dd4b807b1fe3d619f93ebcc0","n":"12","s":"0"}}
""".utf8)) as! [AnyHashable: Any]
let quietFromServer = RoraConversationPush(userInfo: appendixQuiet)
expect(quietFromServer?.count == 12 && quietFromServer?.alerts == false && quietFromServer?.badge == nil, "r5 Appendix A quiet payload parses, badge unknown")
expect(((appendixQuiet["aps"] as? [String: Any])?["category"] as? String) == RoraNotificationCategory.forUnread(12), "server's 9+ aps.category is the registered 9+ category")
expect(RoraConversationPush(userInfo: push(v2.merging(["s": "0"]) { $1 }))?.alerts == false, "s 0 is a quiet update")
expect(RoraConversationPush(userInfo: push(v2.filter { $0.key != "b" }))?.badge == nil, "no b: badge unknown, not 0")
expect(RoraConversationPush(userInfo: push(v2.merging(["b": "-1"]) { $1 }))?.badge == nil, "negative b ignored")
expect(RoraConversationPush(userInfo: push(v2.merging(["v": "1"]) { $1 })) == nil, "v1 is not a conversation push")
expect(RoraConversationPush(userInfo: push(v2.merging(["g": "not-hex"]) { $1 })) == nil, "bad conversation key refused")
expect(RoraConversationPush(userInfo: push(v2.merging(["c": "inbox"]) { $1 })) == nil, "other category refused")
expect(RoraConversationPush(userInfo: push(v2.filter { $0.key != "e" })) == nil, "missing event refused")
expect(RoraConversationPush(userInfo: ["aps": ["alert": "x"]]) == nil, "no r at all")

// ── Before fetching: the account binding as the extension reads it ─────
let at = Date(timeIntervalSince1970: 1_790_000_000)
let active = RoraNotificationBoundary(state: .active, generation: 4, at: at)
let cleared = RoraNotificationBoundary(state: .cleared, generation: 5, at: at)
let revoked = RoraNotificationBoundary(state: .revoked, generation: 6, at: at)
let otherTag = String(repeating: "a", count: 32)
let route = { (reading: RoraNotificationReading) in RoraNotificationPlan.route(userInfo: push(v2), reading: reading, now: now) }
expect(RoraNotificationPlan.route(userInfo: push(v2.merging(["v": "1"]) { $1 }), reading: .stored(credential(), active), now: now) == .asSent, "v1 delivered as sent")
expect(RoraNotificationPlan.route(userInfo: push(v2.merging(["v": "1"]) { $1 }), reading: .absent(cleared), now: now) == .asSent, "v1 delivered as sent even after a clear")
expect(route(.unavailable) == .minimal, "keychain not readable yet (before first unlock): minimal, nothing to check the tag against")
expect(route(.absent(nil)) == .minimal, "never stored (no credential): minimal")
expect(route(.absent(active)) == .minimal, "dropped by a protocol 1 registration (no credential): minimal")
expect(route(.absent(cleared)) == .minimal, "explicitly cleared (logout, account change): minimal")
expect(route(.stored(credential(tag: otherTag), active)) == .minimal, "another account's tag: minimal")
expect(route(.stored(credential(), cleared)) == .minimal, "credential left behind a clear: minimal")
expect(route(.stored(credential(expires: now), active)) == .generic, "expired, same account: generic as sent")
expect(route(.stored(credential(expires: now), cleared)) == .minimal, "expired but cleared since: minimal")
expect(route(.stored(credential(tag: otherTag, expires: now), active)) == .minimal, "expired and another account's tag: minimal")
if case .fetch(let p0, let c0, _) = route(.stored(credential(), nil)), case .fetch(let p1, let c1, _) = route(.stored(credential(), active)) {
    expect(p0 == p1 && c0 == c1, "a credential stored before boundaries existed counts as active")
} else { expect(false, "a credential stored before boundaries existed counts as active") }
if case .fetch(let p, let c, let b) = route(.stored(credential(), active)) {
    expect(p.event == "evt_1" && c.attachmentTag == tag, "current account: fetch")
    expect(b == active, "the boundary read with the credential goes along (a revocation is conditional on it)")
} else { expect(false, "current account: fetch") }
if case .fetch(_, _, let b) = route(.stored(credential(), nil)) {
    expect(b == nil, "a credential stored before boundaries existed: fetch, no boundary to condition on")
} else { expect(false, "pre-boundary credential: fetch") }

// ── Adopting a credential (setNotificationCredential): clear first? ──────
let otherBinding = credential(tag: otherTag)
let mustClear = { (reading: RoraNotificationReading) in RoraNotificationStore.mustClear(before: credential(), reading: reading) }
expect(mustClear(.stored(otherBinding, active)), "another binding's credential stored: clear what it showed first")
expect(!mustClear(.stored(credential(), active)), "same binding (same tag), active: no clear")
expect(mustClear(.stored(credential(), revoked)), "same tag but the extension marked it revoked (before deleting): clear first")
expect(mustClear(.stored(otherBinding, revoked)), "revoked beside another binding's credential: clear first")
expect(mustClear(.absent(revoked)), "revoked and deleted by the extension: no tag to compare, clear first")
expect(!mustClear(.absent(cleared)), "already cleared (logout): nothing left to clear")
expect(!mustClear(.absent(active)), "dropped by a protocol 1 registration: nothing stored to clear")
expect(!mustClear(.absent(nil)), "never stored: nothing to clear")
expect(!mustClear(.stored(credential(), nil)), "pre-boundary credential, same tag: no clear")
expect(mustClear(.stored(otherBinding, nil)), "pre-boundary credential, another tag: clear first")
expect(!mustClear(.unavailable), "unreadable: decides nothing")

// ── The credential's digest (a revocation removes only that credential) ──
let reissued = RoraNotificationCredential(credential: "rpd1.reissued", expiresAt: now.addingTimeInterval(86_400),
                                          apiOrigin: "https://api.rorasocial.com", detailsPath: "/rora/main/push/display",
                                          avatarPath: "/rora/main/push/display/avatar",
                                          bindingPath: "/rora/main/push/display/binding", attachmentTag: tag)
expect(credential().digest.count == 32, "digest: SHA-256, 32 bytes")
expect(credential().digest == credential().digest, "digest: stable for one credential")
expect(credential().digest != reissued.digest && credential().attachmentTag == reissued.attachmentTag,
       "a reissue under the same tag has another digest")
expect(!credential().digest.elementsEqual(Data("rpd1.fixture".utf8)), "the digest is not the bearer")

// ── Rechecked after the answers, before donating and before completing ──
let started = RoraConversationPush(userInfo: push(v2))!
expect(RoraNotificationPlan.stillCurrent(started, reading: .stored(credential(), active)), "unchanged: still current")
expect(!RoraNotificationPlan.stillCurrent(started, reading: .absent(cleared)), "logout meanwhile: no longer current")
expect(!RoraNotificationPlan.stillCurrent(started, reading: .stored(credential(tag: otherTag), active)), "another account signed in meanwhile: no longer current")
expect(!RoraNotificationPlan.stillCurrent(started, reading: .stored(credential(), cleared)), "cleared meanwhile: no longer current")
expect(!RoraNotificationPlan.stillCurrent(started, reading: .absent(active)), "credential dropped meanwhile (no tag to prove the account): no longer current")
expect(!RoraNotificationPlan.stillCurrent(started, reading: .absent(nil)), "credential gone, no boundary: no longer current")
expect(!RoraNotificationPlan.stillCurrent(started, reading: .absent(revoked)), "extension learned of a revocation meanwhile: no longer current")
expect(!RoraNotificationPlan.stillCurrent(started, reading: .stored(credential(), revoked)), "revoked boundary beside a credential: no longer current")
expect(RoraNotificationPlan.stillCurrent(started, reading: .unavailable), "unreadable meanwhile: nothing says it changed")

// ── A revoked binding (the extension heard credential_revoked) ──────────
expect(route(.absent(revoked)) == .minimal, "revoked, credential forgotten: minimal")
expect(route(.stored(credential(), revoked)) == .minimal, "revoked beside a credential: minimal")
expect(revoked.ended && cleared.ended && !active.ended, "cleared and revoked end the binding; active does not")
let boundaryCoder = JSONEncoder(); boundaryCoder.dateEncodingStrategy = .iso8601
let boundaryDecoder = JSONDecoder(); boundaryDecoder.dateDecodingStrategy = .iso8601
expect((try? boundaryDecoder.decode(RoraNotificationBoundary.self, from: boundaryCoder.encode(revoked))) == revoked, "revoked boundary round-trips")
expect((try? boundaryDecoder.decode(RoraNotificationBoundary.self, from: Data(#"{"state":"cleared","generation":19,"at":"2026-10-03T17:26:00Z"}"#.utf8)))?.state == .cleared, "a boundary written by round 2 still reads")

// ── The app's stale sweep (RoraStaleNotifications) ──────────────────────
let stale = { (reading: RoraNotificationReading) in RoraNotificationPlan.isStale(started, reading: reading) }
expect(!stale(.stored(credential(), active)), "current binding's notification: kept")
expect(stale(.stored(credential(tag: otherTag), active)), "another binding's notification: removed")
expect(stale(.absent(cleared)), "after a clear: removed")
expect(stale(.absent(revoked)), "after a revocation: removed")
expect(stale(.stored(credential(), cleared)), "credential left behind a clear: removed")
expect(!stale(.absent(active)), "protocol 1 drop, binding not ended: kept (nothing says it is another account's)")
expect(!stale(.absent(nil)), "never stored: kept")
expect(!stale(.unavailable), "unreadable: kept")

// ── Hidden-preview count categories (contract r5 §7: the server's names) ─
expect(RoraNotificationCategory.forUnread(0) == "rora.conversation", "no count: the count-free category")
expect(RoraNotificationCategory.forUnread(1) == "rora.conversation.n1", "1: rora.conversation.n1")
expect(RoraNotificationCategory.forUnread(2) == "rora.conversation.n2", "2: rora.conversation.n2")
expect(RoraNotificationCategory.forUnread(9) == "rora.conversation.n9", "9: rora.conversation.n9")
expect(RoraNotificationCategory.forUnread(10) == "rora.conversation.n9plus", "10: rora.conversation.n9plus")
expect(RoraNotificationCategory.forUnread(9999) == "rora.conversation.n9plus", "9999: rora.conversation.n9plus")
let placeholders = Dictionary(uniqueKeysWithValues: RoraNotificationCategory.placeholders.map { ($0.identifier, $0.text) })
let r5CategoryNames: Set<String> = Set(["rora.conversation", "rora.conversation.n9plus"] + (1...9).map { "rora.conversation.n\($0)" })
expect(Set(placeholders.keys) == r5CategoryNames, "exactly the eleven r5 category ids are registered")
expect(placeholders.count == 11, "11 bounded categories")
expect(placeholders[RoraNotificationCategory.forUnread(1)] == "You have 1 new message", "singular wording")
expect(placeholders[RoraNotificationCategory.forUnread(3)] == "You have 3 new messages", "plural wording")
expect(placeholders[RoraNotificationCategory.forUnread(12)] == "You have 9+ new messages", "9+ wording")
expect(placeholders[RoraNotificationCategory.conversation] == "You have new messages", "count-free wording")
expect(placeholders.values.allSatisfy { !$0.contains("%") && !$0.contains("@") }, "no format specifiers, no identity")

// ── Display details (contract section 4) ────────────────────────────────
let dm: [String: Any] = ["v": 2, "kind": "dm", "unread": 3,
                         "text": ["title": "leahspikes", "body": "sent you 3 new messages"],
                         "lock": ["title": "Rora", "body": "You have 3 new messages"], "avatar": true, "badge": 7]
if case .render(let d) = RoraNotificationPlan.detailsOutcome(status: 200, body: json(dm)) {
    expect(d.kind == .dm && d.unread == 3 && d.title == "leahspikes" && d.body == "sent you 3 new messages" && d.hasAvatar && d.badge == 7, "200: DM details")
} else { expect(false, "200: DM details") }
var groupAnswer = dm
groupAnswer["kind"] = "group"; groupAnswer["avatar"] = false; groupAnswer["badge"] = NSNull()
groupAnswer["text"] = ["title": "Group conversation", "body": "9+ new messages"]
if case .render(let d) = RoraNotificationPlan.detailsOutcome(status: 200, body: json(groupAnswer)) {
    expect(d.kind == .group && d.title == "Group conversation" && !d.hasAvatar && d.badge == nil, "200: group details, badge unknown")
} else { expect(false, "200: group details") }
let read: [String: Any] = ["v": 2, "kind": "dm", "unread": 0, "text": NSNull(), "lock": NSNull(), "avatar": false, "badge": 4]
expect(RoraNotificationPlan.detailsOutcome(status: 200, body: json(read)) == .genericSilent(badge: 4), "200 unread 0: generic without sound, newer badge")
var readUnknown = read; readUnknown["badge"] = NSNull()
expect(RoraNotificationPlan.detailsOutcome(status: 200, body: json(readUnknown)) == .genericSilent(badge: nil), "200 unread 0, badge unknown: badge left alone")
var readWithText = dm; readWithText["unread"] = 0
expect(RoraNotificationPlan.detailsOutcome(status: 200, body: json(readWithText)) == .genericSilent(badge: 7), "200 unread 0 with text: still silent")
var wrongVersion = dm; wrongVersion["v"] = 3
expect(RoraNotificationPlan.detailsOutcome(status: 200, body: json(wrongVersion)) == .generic, "unknown version: generic")
var noTitle = dm; noTitle["text"] = ["title": "  ", "body": "sent you 3 new messages"]
expect(RoraNotificationPlan.detailsOutcome(status: 200, body: json(noTitle)) == .generic, "blank title: generic")
expect(RoraNotificationPlan.detailsOutcome(status: 200, body: Data("<html>".utf8)) == .generic, "not JSON: generic")
expect(RoraNotificationPlan.detailsOutcome(status: 404, body: json(["code": "unavailable"])) == .minimal, "404: minimal (r5)")
expect(RoraNotificationPlan.detailsOutcome(status: 404, body: nil) == .minimal, "404 without a body: minimal")
expect(RoraNotificationPlan.detailsOutcome(status: 401, body: json(["code": "credential_expired"])) == .generic, "401 expired: generic")
expect(RoraNotificationPlan.detailsOutcome(status: 401, body: json(["code": "credential_revoked"])) == .minimalAndForget, "401 revoked: minimal and forget (r5)")
expect(RoraNotificationPlan.detailsOutcome(status: 401, body: nil) == .generic, "401 without a code: generic, kept")
expect(RoraNotificationPlan.detailsOutcome(status: 401, body: json(["code": "credential_invalid"])) == .generic, "401 invalid: generic, kept")
expect(RoraNotificationPlan.detailsOutcome(status: 429, body: nil) == .generic, "429: generic")
expect(RoraNotificationPlan.detailsOutcome(status: 503, body: nil) == .generic, "5xx: generic")
expect(RoraNotificationPlan.detailsOutcome(status: nil, body: nil) == .generic, "no answer (timeout, offline): generic")

// ── Avatar ──────────────────────────────────────────────────────────────
let small = Data(repeating: 1, count: 1000)
expect(RoraNotificationPlan.avatarOutcome(status: 200, mimeType: "image/jpeg", body: small) == .picture(small), "200 picture")
expect(RoraNotificationPlan.avatarOutcome(status: 204, mimeType: nil, body: Data()) == .roraIcon, "204: Rora icon")
expect(RoraNotificationPlan.avatarOutcome(status: 200, mimeType: "text/html", body: small) == .roraIcon, "not an image: Rora icon")
expect(RoraNotificationPlan.avatarOutcome(status: 200, mimeType: "image/png", body: Data(count: 2 * 1024 * 1024 + 1)) == .roraIcon, "over 2 MB: Rora icon")
expect(RoraNotificationPlan.avatarOutcome(status: 401, mimeType: "image/png", body: small) == .roraIcon, "401: Rora icon")
expect(RoraNotificationPlan.avatarOutcome(status: nil, mimeType: nil, body: nil) == .roraIcon, "no answer: Rora icon")

// ── The binding check (contract r5 §4, §7) ─────────────────────────────
typealias Binding = RoraNotificationBinding
expect(Binding.status(httpStatus: 200, body: json(["v": 2, "status": "active", "expiresAt": "2026-11-01T00:00:00.000Z"])) == .active, "200 active: active")
expect(Binding.status(httpStatus: 200, body: json(["v": 3, "status": "active"])) == .unknown, "200 unknown version: unknown")
expect(Binding.status(httpStatus: 200, body: json(["v": 2, "status": "revoked"])) == .unknown, "200 not active: unknown, never revoked")
expect(Binding.status(httpStatus: 200, body: Data("<html>".utf8)) == .unknown, "200 not JSON: unknown")
expect(Binding.status(httpStatus: 200, body: nil) == .unknown, "200 empty: unknown")
expect(Binding.status(httpStatus: 401, body: json(["code": "credential_revoked"])) == .revoked, "401 revoked: revoked")
expect(Binding.status(httpStatus: 401, body: json(["code": "credential_expired"])) == .expired, "401 expired: expired (keep the enrollment)")
expect(Binding.status(httpStatus: 401, body: json(["code": "credential_invalid"])) == .unknown, "401 invalid: unknown, change nothing")
expect(Binding.status(httpStatus: 401, body: json(["code": "not_authenticated"])) == .unknown, "a web-session 401 code: unknown, never a boundary")
expect(Binding.status(httpStatus: 401, body: nil) == .unknown, "401 without a code: unknown")
expect(Binding.status(httpStatus: 440, body: nil) == .unknown, "440: unknown")
expect(Binding.status(httpStatus: 404, body: json(["code": "unavailable"])) == .unknown, "404: unknown")
expect(Binding.status(httpStatus: 429, body: json(["code": "rate_limited"])) == .unknown, "429: unknown")
expect(Binding.status(httpStatus: 503, body: json(["code": "temporarily_unavailable"])) == .unknown, "503: unknown")
expect(Binding.status(httpStatus: nil, body: nil) == .unknown, "no answer (timeout, offline): unknown")
expect(Binding.timeout == 4, "one request within 4 s")
expect(credential().bindingURL?.absoluteString == "https://api.rorasocial.com/rora/main/push/display/binding", "binding URL: the pinned route on the stored origin, no query")
expect(credential(bindingPath: nil).bindingURL == nil, "no binding route named (r4 page): no URL, so unknown")

// ── No redirect is followed (r5 §4: one GET to the pinned route) ────────
// The app's binding check and the extension's details/avatar requests share
// RoraNoRedirects; the redirect then answers for itself.
let pinned = URL(string: "https://api.rorasocial.com/rora/main/push/display/binding")!
let elsewhere = URL(string: "https://elsewhere.invalid/binding")!
let redirectSession = URLSession(configuration: .ephemeral)
let redirectTask = redirectSession.dataTask(with: pinned)
var redirectAnswered = false
var redirectFollowed: URLRequest? = URLRequest(url: elsewhere)
RoraNoRedirects.shared.urlSession(redirectSession, task: redirectTask,
                                  willPerformHTTPRedirection: HTTPURLResponse(url: pinned, statusCode: 302, httpVersion: "HTTP/1.1",
                                                                              headerFields: ["Location": elsewhere.absoluteString])!,
                                  newRequest: URLRequest(url: elsewhere)) { next in
    redirectAnswered = true
    redirectFollowed = next
}
redirectSession.invalidateAndCancel()
expect(redirectAnswered && redirectFollowed == nil, "a redirect is refused: the bearer never leaves the pinned route")
expect(Binding.status(httpStatus: 302, body: nil) == .unknown, "the binding check's unfollowed 302: unknown, change nothing")
expect(Binding.status(httpStatus: 307, body: json(["code": "credential_revoked"])) == .unknown, "a 307 is never read as revoked")

// ── The stored credential ───────────────────────────────────────────────
func validated(credential: String = "rpd1.abc.def", expiresAt: String = "2026-11-01T00:00:00.000Z",
               apiOrigin: String = "https://api.rorasocial.com", detailsPath: String = "/rora/main/push/display",
               avatarPath: String = "/rora/main/push/display/avatar", bindingPath: String = "/rora/main/push/display/binding",
               attachmentTag: String = tag) -> RoraNotificationCredential? {
    RoraNotificationCredential.validated(credential: credential, expiresAt: expiresAt, apiOrigin: apiOrigin,
                                         detailsPath: detailsPath, avatarPath: avatarPath, bindingPath: bindingPath,
                                         attachmentTag: attachmentTag)
}
expect(validated()?.apiOrigin == "https://api.rorasocial.com", "server's display block accepted")
expect(validated()?.bindingPath == "/rora/main/push/display/binding", "r5 binding route kept")
expect(validated(bindingPath: "") != nil && validated(bindingPath: "")?.bindingPath == nil, "no bindingPath (an r4 page): accepted, nothing derived")
expect(validated(bindingPath: "/rora/main/push/display/binding/x") == nil, "another binding route refused")
expect(validated(bindingPath: "/rora/main/me") == nil, "a non-display route refused as the binding route")
expect(validated(detailsPath: "/rora/main/push/displays") == nil, "details route pinned exactly")
expect(validated(avatarPath: "/rora/main/push/display") == nil, "avatar route pinned exactly")
expect(validated(expiresAt: "2026-11-01T00:00:00Z") != nil, "expiry without fractional seconds")
expect(validated(apiOrigin: "https://API.rorasocial.com/")?.apiOrigin == "https://api.rorasocial.com", "origin normalised")
expect(validated(apiOrigin: "https://localhost:8443")?.apiOrigin == "https://localhost:8443", "port kept")
expect(validated(apiOrigin: "http://api.rorasocial.com") == nil, "http refused")
expect(validated(apiOrigin: "https://api.rorasocial.com/rora") == nil, "origin with a path refused")
expect(validated(apiOrigin: "https://user:pw@api.rorasocial.com") == nil, "origin with credentials refused")
expect(validated(apiOrigin: "https://api.rorasocial.com?x=1") == nil, "origin with a query refused")
expect(validated(credential: "connect.sid=abc") == nil, "not a display credential refused")
expect(validated(credential: "rpd1.has space") == nil, "credential with whitespace refused")
expect(validated(expiresAt: "next month") == nil, "unreadable expiry refused")
expect(validated(detailsPath: "/rora/main/push/display?e=1") == nil, "route with a query refused")
expect(validated(detailsPath: "/rora/../admin") == nil, "route with dots refused")
expect(validated(avatarPath: "https://elsewhere.example/x") == nil, "absolute avatar URL refused")
expect(validated(attachmentTag: "ABC") == nil, "bad attachment tag refused")
let c = credential()
expect(c.url(c.detailsPath, event: "evt_1")?.absoluteString == "https://api.rorasocial.com/rora/main/push/display?e=evt_1", "details URL")
expect(c.url(c.avatarPath, event: "a&b=c/d é")?.absoluteString == "https://api.rorasocial.com/rora/main/push/display/avatar?e=a%26b%3Dc%2Fd%20%C3%A9", "event id encoded strictly")

// Codable round trip, as the keychain stores it.
let encoder = JSONEncoder(); encoder.dateEncodingStrategy = .iso8601
let decoder = JSONDecoder(); decoder.dateDecodingStrategy = .iso8601
let stored = validated()!
expect((try? decoder.decode(RoraNotificationCredential.self, from: encoder.encode(stored))) == stored, "stored form round-trips")
let storedR4 = validated(bindingPath: "")!
expect((try? decoder.decode(RoraNotificationCredential.self, from: encoder.encode(storedR4))) == storedR4, "stored form without a binding route round-trips")
// An item an r4 build stored has no bindingPath key at all: still readable, binding unknown.
let r4Item = Data(#"{"credential":"rpd1.abc.def","expiresAt":"2026-11-01T00:00:00Z","apiOrigin":"https://api.rorasocial.com","detailsPath":"/rora/main/push/display","avatarPath":"/rora/main/push/display/avatar","attachmentTag":"0123456789abcdef0123456789abcdef"}"#.utf8)
let fromR4 = try? decoder.decode(RoraNotificationCredential.self, from: r4Item)
expect(fromR4?.attachmentTag == tag && fromR4?.bindingPath == nil && fromR4?.bindingURL == nil, "a credential stored by an r4 build still reads; its binding is unknown")

print("notification plan fixtures: \(checks - failures)/\(checks) passed")
exit(failures == 0 ? 0 : 1)
