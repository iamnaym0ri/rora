import Foundation

// Fixtures for the notification service extension's decisions (notification
// contract v2, r4). Compiled together with RoraShared/RoraNotificationStore.swift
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

func credential(tag: String = tag, expires: Date = now.addingTimeInterval(86_400)) -> RoraNotificationCredential {
    RoraNotificationCredential(credential: "rpd1.fixture", expiresAt: expires, apiOrigin: "https://api.rorasocial.com",
                               detailsPath: "/rora/main/push/display", avatarPath: "/rora/main/push/display/avatar",
                               attachmentTag: tag)
}
func json(_ object: Any) -> Data { try! JSONSerialization.data(withJSONObject: object) }

// ── The payload ─────────────────────────────────────────────────────────
let parsed = RoraConversationPush(userInfo: push(v2))
expect(parsed?.event == "evt_1" && parsed?.count == 3 && parsed?.alerts == true && parsed?.badge == 7, "v2 push parses")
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
let otherTag = String(repeating: "a", count: 32)
let route = { (reading: RoraNotificationReading) in RoraNotificationPlan.route(userInfo: push(v2), reading: reading, now: now) }
expect(RoraNotificationPlan.route(userInfo: push(v2.merging(["v": "1"]) { $1 }), reading: .stored(credential(), active), now: now) == .asSent, "v1 delivered as sent")
expect(route(.unavailable) == .generic, "keychain not readable yet (before first unlock): generic as sent")
expect(route(.absent(nil)) == .generic, "never stored: generic as sent")
expect(route(.absent(active)) == .generic, "dropped by a protocol 1 registration: generic as sent")
expect(route(.absent(cleared)) == .stale, "explicitly cleared (logout, account change): minimal")
expect(route(.stored(credential(tag: otherTag), active)) == .stale, "another account's tag: minimal")
expect(route(.stored(credential(), cleared)) == .stale, "credential left behind a clear: minimal")
expect(route(.stored(credential(expires: now), active)) == .generic, "expired, same account: generic as sent")
expect(route(.stored(credential(), nil)) == route(.stored(credential(), active)), "a credential stored before boundaries existed counts as active")
if case .fetch(let p, let c) = route(.stored(credential(), active)) {
    expect(p.event == "evt_1" && c.attachmentTag == tag, "current account: fetch")
} else { expect(false, "current account: fetch") }

// ── Rechecked after the answers, before donating and before completing ──
let started = RoraConversationPush(userInfo: push(v2))!
expect(RoraNotificationPlan.stillCurrent(started, reading: .stored(credential(), active)), "unchanged: still current")
expect(!RoraNotificationPlan.stillCurrent(started, reading: .absent(cleared)), "logout meanwhile: no longer current")
expect(!RoraNotificationPlan.stillCurrent(started, reading: .stored(credential(tag: otherTag), active)), "another account signed in meanwhile: no longer current")
expect(!RoraNotificationPlan.stillCurrent(started, reading: .stored(credential(), cleared)), "cleared meanwhile: no longer current")
expect(RoraNotificationPlan.stillCurrent(started, reading: .absent(active)), "protocol 1 drop meanwhile (same account): still current")
expect(RoraNotificationPlan.stillCurrent(started, reading: .unavailable), "unreadable meanwhile: nothing says it changed")

// ── Hidden-preview count categories ─────────────────────────────────────
expect(RoraNotificationCategory.forUnread(0) == "rora.conversation", "no count: the count-free category")
expect(RoraNotificationCategory.forUnread(1) == "rora.conversation.1", "1")
expect(RoraNotificationCategory.forUnread(9) == "rora.conversation.9", "9")
expect(RoraNotificationCategory.forUnread(10) == RoraNotificationCategory.forUnread(250), "10 and more share the 9+ category")
let placeholders = Dictionary(uniqueKeysWithValues: RoraNotificationCategory.placeholders.map { ($0.identifier, $0.text) })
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
expect(RoraNotificationPlan.detailsOutcome(status: 404, body: json(["code": "unavailable"])) == .generic, "404: generic")
expect(RoraNotificationPlan.detailsOutcome(status: 401, body: json(["code": "credential_expired"])) == .generic, "401 expired: generic")
expect(RoraNotificationPlan.detailsOutcome(status: 401, body: json(["code": "credential_revoked"])) == .genericAndForget, "401 revoked: generic and forget")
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

// ── The stored credential ───────────────────────────────────────────────
func validated(credential: String = "rpd1.abc.def", expiresAt: String = "2026-11-01T00:00:00.000Z",
               apiOrigin: String = "https://api.rorasocial.com", detailsPath: String = "/rora/main/push/display",
               avatarPath: String = "/rora/main/push/display/avatar", attachmentTag: String = tag) -> RoraNotificationCredential? {
    RoraNotificationCredential.validated(credential: credential, expiresAt: expiresAt, apiOrigin: apiOrigin,
                                         detailsPath: detailsPath, avatarPath: avatarPath, attachmentTag: attachmentTag)
}
expect(validated()?.apiOrigin == "https://api.rorasocial.com", "server's display block accepted")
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

print("notification plan fixtures: \(checks - failures)/\(checks) passed")
exit(failures == 0 ? 0 : 1)
