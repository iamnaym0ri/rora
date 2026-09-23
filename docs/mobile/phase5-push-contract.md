> **Phase 6 closure:** [current corrections](phase6-push-closure.md) supersede the memory-only tap/read-receipt equivalence, absent DM producer and fail-open push eligibility described below. Unapplied push tables are nonfatal only for guarded push paths; account deletion requires migration-before-code. Historical Phase 5 evidence follows unchanged.

# Production push — the contract

Track B, Phase 5. Written 2026-09-23 against branch `track-b/p5-production-push`.

This is what the push system promises, what it refuses to promise, and where
each rule is enforced. It is the document to read before changing any of it.

---

## 1. Push is the third channel, not a second notification system

Rora already decides what a person is told, and it decides it once:

| Layer | Where | Behaviour |
| --- | --- | --- |
| Event vocabulary | `roraArch/contracts/inboxEventVocabulary.js` | 25 event types, 8 preference categories, buckets, and the DB `CHECK` all derive from one file |
| The gate | `inboxService.gateEvent()` | account category (**fails closed**) → per-Verse mute (**fails open, by design**) → block check |
| The one write | `inboxModel.createInboxEvent()` | the single choke point all ~19 emitters pass through |
| Channel 1 | `emitInboxChanged()` | realtime doorbell, after the durable write |
| Channel 2 | `notificationDigestService` | email digest |
| **Channel 3** | `pushArch/` | **this** |

`contracts/notificationDigest.js` already states the rule the digest follows:
"a CHANNEL, not a second set of preferences … the gate ran once, at emission,
and this reads what survived." Push obeys the same rule. Every delivery points
at an `inbox_events` row that already passed every gate.

Consequences worth being explicit about:

- There is **no second event vocabulary**. `pushContract.assertCoversVocabulary()`
  fails the build if the inbox vocabulary gains a type nobody made a push
  decision about.
- There is **no second unread counter**. A push is a doorbell for a
  notification the badge already counts.
- A push that fails changes **nothing**. The notification is already durable
  and already readable over HTTP.

---

## 2. What a push actually contains

`realtimeEmit.js` states the house doctrine: "DOORBELL BY DEFAULT … a realtime
bug can never show a viewer data they are not entitled to." A push leaves Rora
entirely, may sit on a lock screen, and cannot be recalled — so it gets **less**
than the realtime doorbell, not more.

```jsonc
// APNs
{ "aps": { "alert": { "title": "Join request", "body": "Someone asked to join your Verse." },
           "sound": "default", "thread-id": "rora.verseJoinRequests" },
  "r": { "v": "1", "e": "91823", "a": "a1b2…", "c": "verseJoinRequests" } }

// FCM
{ "message": { "token": "…", "notification": { "title": "…", "body": "…" },
               "data": { "v": "1", "e": "91823", "a": "a1b2…", "c": "verseJoinRequests" },
               "android": { "priority": "high", "ttl": "86400s",
                            "collapse_key": "e91823",
                            "notification": { "channel_id": "rora_notifications",
                                              "visibility": "PRIVATE" } } } }
```

| Field | Meaning |
| --- | --- |
| `v` | payload schema version. A client refuses a version it cannot read |
| `e` | opaque reference to the `inbox_events` row. **Not a grant** |
| `a` | attachment tag — see §4 |
| `c` | the notification category, for grouping only |

**Never present:** an account id, a user name or handle, a Verse name or slug,
message text or previews, a media URL, a destination path, a device token,
auth material, or any membership or audience fact. The visible copy names a
KIND of event, from a fixed table in `pushContract.PUSH_EVENT_POLICY`.

`assertPayloadIsPrivacySafe()` runs **on every send**, not only in tests. It
rejects unexpected data keys, a malformed event reference or tag, and visible
copy that is not one of the declared strings — which is what catches an
interpolated name. A payload builder is exactly the code that grows a helpful
extra field years later, and the cost of that mistake is private data on a
stranger's lock screen.

**What Apple and Google receive** (for the Phase 7 data inventory): the device
token, the visible title and body above, and the four `data` fields. Nothing
else.

---

## 3. The four identities

| Thing | What it is | What it is not |
| --- | --- | --- |
| **Installation** | one copy of the app on one device; a server-minted opaque UUID | not an advertising identifier, not a fingerprint, not a credential |
| **Provider token** | APNs or FCM registration token | never leaves the backend; sealed at rest, never in a response, log or analytic |
| **Account** | taken from the server session, always | never from a request body |
| **Attachment revision** | which binding of account-to-installation this is | bumped on every attach and detach |

The installation id is minted by the server and returned once. A client that
could name its own could name someone else's.

`@capacitor/push-notifications` 8.1.2's own type documentation says of
`Token.value`: *"On iOS it contains the APNS token. On Android it contains the
FCM token."* They are different namespaces of different providers. The row
records which it holds and the dispatcher picks the adapter from that, so no
path exists where an APNs token is posted to FCM.

### Token storage

Sealed with `encryptField` under purpose `push-device-token`, bound to the
row's own installation id as AAD — a ciphertext copied into another row will
not open. Found by `lookupHash` (domain-separated SHA-256), which is what
`protectedData.js` prescribes for a high-entropy identifier and what
`verse_outreach_drafts` already does with its preview token. A keyed index
would add a key whose loss would orphan every registration, for no gain
against a value nobody can guess.

`readToken()` is the only function that returns plaintext, and only the sender
calls it.

---

## 4. The attachment tag, and why it exists

A phone can hold account A's queued notification and account B's session,
because a push already handed to the OS cannot be recalled. The device must be
able to recognise "this is not for whoever is signed in now" **without the
payload naming either account**.

So each binding has a tag: a domain-separated digest of the installation id
and its attachment revision (`pushIdentity.js`). The client receives it once,
at attach, and compares it against every push's `a` field. A mismatch means
the notification belongs to a previous binding: it is ignored — not routed,
not counted, and never a reason to switch accounts.

It is derived rather than stored, and it is **not a secret**: knowing a tag
lets nobody send anything, which needs provider credentials that never leave
the server. It changes on every attach and detach, because the revision does.

---

## 5. Installation and account state transitions

```
                    ┌───────────────────────────┐
   register ───────▶│ minted, attached, rev = 1 │
   (no id held)     └─────────────┬─────────────┘
                                  │
      ┌───────────────────────────┼──────────────────────────────┐
      │                           │                              │
 same account,              same account,                    detach
 same token                 new token                   (client / logout /
      │                           │                    revocation / deletion)
      ▼                           ▼                              ▼
  touch: window          replaceToken:              ┌──────────────────────┐
  renewed, SAME          token swapped,             │ unattached, rev += 1 │
  revision, SAME tag     SAME revision              └──────────┬───────────┘
  (queued work           (queued work                          │
   survives)              survives)                     attach (any account)
                                                               │
                                                               ▼
                                                   ┌──────────────────────┐
                                                   │ attached, rev += 1   │
                                                   │ NEW tag; everything  │
                                                   │ issued under the old │
                                                   │ revision is dead     │
                                                   └──────────────────────┘

  provider says the token is gone ──▶ disabled (row kept, hash kept for audit;
                                      the partial unique index frees the token
                                      for whichever install inherits it)
```

**A rotation is not a re-binding.** A new token arrives on reinstall, on OS
restore and on ordinary rotation. It is not a new device and not a new person,
so the revision does not move and queued work is not thrown away.

**Every write is conditional** on the revision the caller was issued
(`... .eq("attachment_revision", expected)`). A caller holding a stale
revision writes nothing. This is what makes a replayed detach harmless.

---

## 6. Logout, revocation, and the interval that cannot be closed

`PushNotifications.unregister()` on the device is **not sufficient** and never
was: the phone may be offline, flat, or already someone else's. The server
detaches too, at every point a session dies:

| Event | Where | Reason recorded |
| --- | --- | --- |
| Logout | `mainController.js` `POST /logout` | `logout` |
| Revoke other sessions | `accountSecurityService.revokeOtherSessions` | `sessions_revoked` |
| Password change | `accountSecurityService.changePassword` | `password_changed` |
| Password reset | `accountSecurityService.confirmPasswordReset` | `password_reset` |
| Deletion requested | `accountDeletionService.requestDeletion` | `deletion_requested` |
| Purge | deletion manifest (`push_deliveries`, then `push_installations`) | rows deleted |

None of these are awaited in a way that could keep someone signed in; a failure
is logged and the attachment's own expiry is the backstop.

### The honest limit

**The server cannot learn about a logout that happened while the phone was
offline and never came back.** That interval cannot be closed, only bounded.
Four things bound it:

1. **Bounded attachment validity** — 90 days, renewed only by an authenticated
   client that still holds the session (`syncPush` on foreground). An abandoned
   binding ages out.
2. **Re-validation at send** — every mutable fact is re-read immediately before
   dispatch (§8).
3. **Conservative payloads** — what leaks in the worst case is "a kind of thing
   happened", not what happened.
4. **Server revocation hooks** — the table above.

And a limit nothing can remove: **neither a later server revoke nor any client
cleanup can recall a notification already handed to the OS or the provider.**
That is a property of push, not a gap in this implementation.

---

## 7. Event coverage

`PUSH_EVENT_POLICY` carries an explicit decision for all 25 vocabulary types.

### Pushed, with a real producer already integrated

| Event | Category | Producer | Recipient |
| --- | --- | --- | --- |
| `friend_request_received` / `_accepted` | friendRequests | `socialService.js`, `inboxService.handleInboxAction` | addressee / original sender |
| `mention` | mentions | `emitMentionsFromText` — `mainContentService.js`, `profileVerseLibraryService.js` | each mentioned user |
| `content_shared` | contentShared | `feedInteractionService.shareContent` | share recipient |
| `verse_post_liked` / `_commented` / `_reply` | versePostEngagement | `profileVerseLibraryService.js` | Verse owner / parent author |
| `verse_invite_received` / `_accepted` | verseInvites | `verseService.createVerseInvite`, `notifyVerseJoined` | invitee / inviter |
| `verse_member_joined` | verseMembership | `notifyVerseJoined` | Verse owner |
| `verse_join_requested` | verseJoinRequests | `verseJoinRequestService.createJoinRequest` | Verse owner |
| `verse_removed` | *ungated* | `verseLifecycleService` | every active member |
| `verse_ownership_transfer_requested` | *ungated* | ownership transfer flow | proposed owner |
| `group_ownership_transferred` | *ungated* | `messagingService.notifyNewOwner` | new owner |
| `platform_notice` | *ungated* | `accountDeletionService`, `accountLifecycleService` | affected account |
| `moderation_notice` | *ungated* | `moderationArch/moderation/repository.js`, privilege portal | content owner |

### Deliberately not pushed

| Event | Why |
| --- | --- |
| `friend_request_rejected`, `friend_removed`, `verse_join_declined` | These report a refusal or a loss **to the person on the receiving end**. They are in the inbox, to be read in their own time. Interrupting someone's day to tell them they were turned down is a cruelty a notification system should not perform |
| `verse_archived`, `verse_restored` | Routine and reversible; the inbox is enough. `verse_removed` does push, because afterwards there is no Verse left to go and look at |
| `post_liked`, `tweet_liked`, `post_commented`, `tweet_replied` | Retired. Nothing emits them; they stay renderable from history |

### Named in the launch packet, with NO producer — a real dependency

The September 21 Parallel Launch Packet names three initial categories. Only
one of them exists.

| Packet category | Actual state |
| --- | --- |
| **Verse activity** | **Exists.** The `verse_*` rows above are it |
| **request shipped** | **No producer anywhere.** `outreachDraftContract.DRAFT_STATUS.CLAIMED` is a *reserved placeholder for A2b*, a phase with no branch and no commit. Nothing writes it. The operator currently "ships" by pressing **Copy preview link** and sending it by hand through a channel Rora cannot see |
| **owner alerts** | **Data, no producer.** `verseHealthService` is documented "PURE READ" and is imported only by the audience API; founding-marker writes and Verse-linked feedback emit no notification at all |

Neither is an adapter away — they are producers that do not exist. §11 records
what Phase 5 hands over and to whom.

### Known boundaries, stated rather than hidden

- **Direct messages do not write an inbox event.** The `directMessages`
  category exists in the schema and gates other things, but `messagingService`
  emits no `inbox_events` row — DMs only update the separate unread-summary
  counters. **So DM push does not work, because there is nothing to push.**
  Making it work means a new producer, which is a product decision about
  whether every message should buzz a phone.
- **Channel Hub messages produce no notification** either
  (`reliableSendService` rings the realtime doorbell and records a health
  signal, and stops there).
- **The Aesthetics-Verse activity store is out of scope.**
  `verse_activity_events` is a second, separate store with its own preference
  reader (`verseService.shouldNotify`, which fails *open* where the inbox gate
  fails *closed*). Pushing from it would mean a second gate with the opposite
  posture. Left alone deliberately.

---

## 8. Eligibility, twice

The gate ran at emission. Then the row sat in a queue, and in between the
person may have read it, turned the category off, muted the Verse, left it,
signed out, or handed the phone to someone else. An old authorisation decision
is not evidence about the present.

**At enqueue** (`enqueueForInboxEvent`): the event is pushable; push is enabled
on the account; there is at least one live, attached, enabled, unexpired
installation.

**At send** (`evaluateEligibility`), every one of these is re-read:

| Check | Outcome when it fails |
| --- | --- |
| installation exists, not disabled, device switch on, not expired | suppress |
| installation still attached to the **same account** | suppress `account_changed` |
| **attachment revision** unchanged | suppress `binding_superseded` |
| event still exists and belongs to the recipient | suppress |
| event not already `read` / `resolved` / `dismissed` / `archived` | suppress `already_seen` |
| account push preference still on | suppress `push_off` |
| category still on | suppress `category_off` |
| per-Verse mute (fails open, as the inbox gate does) | suppress `verse_muted` |
| active membership, for in-Verse events only | suppress `membership_ended` |
| provider configured, environment and namespace match | retry, or suppress if it belongs to another deployment |

**A lookup that FAILS causes a retry, never a send.** Fail closed for missing
recipient authority; retry transient lookups without sending speculatively.

Membership is re-checked only for `verse_post_liked`, `verse_post_commented`,
`verse_post_reply`, `verse_member_joined` and `verse_join_requested`. It is
deliberately **not** re-checked for `verse_removed` — whose recipient has just
lost membership by definition, and for whom this is the only notice there will
ever be — nor for invites, whose recipient is not a member yet.

---

## 9. Durable dispatch

### The event-commit / enqueue gap

`createInboxEvent` commits the notification and **then** enqueues. Two writes,
not one. A process dying between them leaves a durable notification nobody was
told about. Three ways to close that; this takes the third:

1. A trigger on `inbox_events` — atomic, and the wrong trade: it puts Track B's
   delivery concern inside a shared, high-traffic table Track A also reads, and
   a bug in it would fail the product write itself.
2. A transaction spanning both — PostgREST cannot express one, and the emitters
   are not written to carry a transaction handle.
3. **Enqueue inline, reconcile on a bounded window.** `reconcileMissedEvents`
   re-reads recent notifications with no delivery row and enqueues them. The
   unique index on `(event_id, installation_id)` makes that free when the
   inline path already worked.

The guarantee is therefore: **enqueued inline, or within one sweep interval, or
never — and "never" only if it was already ineligible.** Not exactly-once, and
nothing claims it is.

### Claiming

PostgREST cannot express `FOR UPDATE SKIP LOCKED`, so the state transitions are
`SECURITY DEFINER` SQL functions — the same conclusion the self-Verse media
queue reached in `2026-09-02_self_verse_job_lease.sql`.

| Function | Purpose |
| --- | --- |
| `push_claim_deliveries_v1(worker, limit, lease_seconds)` | atomic batch claim; `attempts` incremented **at claim**, so a row that reliably kills its worker is not retried forever |
| `push_reclaim_expired_leases_v1(limit)` | a lapsed lease returns to the queue, marked `outcome_uncertain` — nobody can say whether the provider was reached |
| `push_complete_delivery_v1(id, message_id, uncertain)` | accepted |
| `push_fail_delivery_v1(id, code, retryable, max_attempts, base_backoff, uncertain)` | terminal, or backoff with jitter |
| `push_suppress_delivery_v1(id, reason)` | no longer eligible; distinct from failed, because nothing went wrong |
| `push_expire_deliveries_v1(limit)` | TTL reached; consumes no attempt |
| `push_delivery_health_v1()` | operator's backlog read; names nobody |

Backoff is `20s · 2^(attempts−1)`, capped at an hour, **plus up to one base
interval of jitter**. Google's own guidance: "add an independent random delay
to each request to avoid sending synchronized retries simultaneously." Without
it, every delivery from one fan-out retries in the same instant and the second
attempt stampedes the provider exactly as the first did. A provider's
`Retry-After` raises the base, so the first retry is never sooner than asked.

Attempt budget: 6. TTL: 24h, or 4h for `directMessages` and 12h for
`versePostEngagement`.

### Delivery states

```
queued ──claim──▶ sending ──┬──▶ accepted    (provider took it — a RECEIPT)
   ▲                        ├──▶ retry ──────┘ (back to claimable)
   │                        ├──▶ failed      (permanent, or budget exhausted)
   └── reconcile            └──▶ suppressed  (no longer eligible)
                                  expired    (TTL; no attempt consumed)
```

**`accepted` means APNs or FCM took the message. It does not mean a phone
displayed it, and it does not mean anyone read it.** A request that times out
after the provider may already have accepted is recorded `outcome_uncertain`
and retried under the same collapse id, so the provider can fold the
duplicate — a mitigation, not exactly-once visible delivery.

---

## 10. Providers

Classification taken from the vendors' own documentation on 2026-09-23, not
from memory. Apple's full status/reason table is saved verbatim at
`docs/reports/mobile-construction-phase-05-evidence/apns-responses.json`
(sha256 `5e7c25e8c65f5cd275539d85fe71a2ab2fc5250e5b25dafc5cc5630b9a68f696`).

| Class | Retries? | Retires the registration? | Examples |
| --- | --- | --- | --- |
| `invalid_token` | no | **yes**, and only this | APNs `BadDeviceToken`, `Unregistered`, `ExpiredToken`, any 410; FCM `UNREGISTERED` |
| `configuration` | yes | **no** | APNs `InvalidProviderToken`, `ExpiredProviderToken`, `TopicDisallowed`, `DeviceTokenNotForTopic`, `TooManyProviderTokenUpdates`; FCM `SENDER_ID_MISMATCH`, `THIRD_PARTY_AUTH_ERROR` |
| `bad_payload` | no | no | APNs `PayloadTooLarge`, `BadCollapseId`; FCM `INVALID_ARGUMENT` |
| `throttled` | yes | no | APNs `TooManyRequests`; FCM `QUOTA_EXCEEDED` |
| `transient` | yes | no | 5xx, `ServiceUnavailable`, `INTERNAL` |
| `uncertain` | yes | no | timeout or stream close after the request went out |

Two judgements worth defending:

- **`DeviceTokenNotForTopic` is configuration, not an invalid token.** Apple
  describes it as "the device token doesn't match the specified topic" — a
  statement about which app the sender claimed to be. The token is very likely
  fine for the app it was minted for, and retiring it would delete a healthy
  registration over a bundle id.
- **FCM `INVALID_ARGUMENT` does not retire anything**, although Google lists it
  beside `UNREGISTERED`. Their wording is conditional: those codes mean a dead
  registration *"provided the message payload is completely valid"*. A sender
  cannot prove its own payload was valid. Treating it as a payload fault keeps
  a bug in our message builder from deleting every registration it touches.

### The stale-verdict check

Apple's 410 carries a `timestamp`: "the time … at which APNs confirmed the
token was no longer valid." If our `token_updated_at` is **newer** than that,
the verdict is about a registration the device has already replaced, and acting
on it would delete the live one. The row is left alone and the delivery retries
against the new token.

FCM sends no equivalent, so there the binding revision is the only guard — which
is why `disableInstallation` is conditional on **both** the revision and the
exact token hash the sender used.

### Transport detail

- **APNs:** HTTP/2, ES256 JWT. The JWT is **cached for 50 minutes** — Apple
  throttles a provider that re-signs more often than every 20 minutes
  (`TooManyProviderTokenUpdates`) and rejects one older than an hour
  (`ExpiredProviderToken`). One session per host, reused across a batch.
  `apns-expiration` is an **absolute unix time**; `apns-collapse-id` is stable
  per event.
- **FCM:** HTTP v1. OAuth access token cached for 50 minutes with one in-flight
  mint shared across concurrent senders, so a batch of forty performs one token
  exchange. `android.ttl` is a **duration string** (`"86400s"`) — the opposite
  shape from APNs, and getting the two the same way round is the commonest way
  to build a sender that silently drops everything.

Android notifications land on channel `rora_notifications` with
`visibility: PRIVATE`, so the lock screen redacts them even though the copy is
generic anyway.

---

## 11. The tap

Four things are kept apart: **presentation**, **the tap**, **navigation**, and
**the read acknowledgement**. Receiving a push is not displaying it; displaying
it is not tapping it; and none of them mark anything read — `/inbox/read` does
that when a person opens the notification.

`NativePlatformBridge` remains the **single** owner of
`pushNotificationActionPerformed`. The rules live in `pushTap.js`, which has no
imports at all so they can be tested without a Capacitor runtime.

```
tap ─▶ validate version & shape ──────── malformed / unsupported → drop
    ─▶ already handled? ──────────────── yes → duplicate, navigate once only
    ─▶ attachment tag held? ──────────── no  → hold pending (cold start)
    ─▶ tag matches payload? ─────────── no  → IGNORED, other account
    ─▶ refreshUser() ────────────────── null → hold pending (auth gate)
    ─▶ POST /push/resolve ───────────── 404  → "no longer available", /app
                                        error → hold pending, NOT consumed
    ─▶ parseInternalDestination ─────── navigate
```

- **The payload carries no destination.** The device asks Rora after
  authenticating, and Rora answers only when that account owns the event. An
  event id is a reference, not a bearer grant.
- **A pending tap survives the auth gates** through the existing `authNext`
  mechanism, and is replayed once per foreground.
- **It never changes account.** A tap belonging to a different account is
  dropped rather than applied to the wrong inbox.
- **A failed attempt does not consume it.** A 404 is terminal; a network error
  is not, or one dropped request would permanently swallow a real notification.
- `resolveTapDestination` emits a Verse path or `/app`, and nothing else. The
  result is re-validated through `parseInternalDestination` in the Bridge — a
  destination from the server is still checked against the route allowlist.
- Denied, expired, removed and never-yours all produce **one** answer, so none
  discloses anything about the others.
- Deduplication is in memory, bounded to 50 references. A persisted record
  would be a durable read-receipt store, which this is not and must not become.
  `linkDelivery`'s three-second window is for OS link delivery and does not
  cover a cold start.

---

## 12. Retention

| Record | Kept | Swept by |
| --- | --- | --- |
| Terminal deliveries | 30 days | `cleanup:pushRetention` |
| Disabled / detached installations | 90 days | same |
| Live attachment | 90 days without an authenticated refresh | `expires_at`, renewed by `syncPush` |
| Everything, on account deletion | erased with the account | deletion manifest |

`push_deliveries` is listed in the deletion manifest **before**
`push_installations`, and both are listed explicitly even though the foreign
key would cascade them: a device token is a provider credential Rora holds
about a person, and "it happens to be deleted by a foreign key" is not a
retention policy anyone can audit.

---

## 13. What this system does not promise

1. **Not exactly-once.** Provider acceptance is a receipt. Duplicates are
   mitigated by collapse ids and the idempotency index, not eliminated.
2. **Not proof of delivery or of reading.** `accepted` says a provider took it.
3. **Not recallable.** Nothing can withdraw a notification already handed to
   the OS.
4. **Not instantaneous revocation.** An offline logout is bounded, not closed.
5. **Not a notification centre.** The inbox is authoritative; this is a
   doorbell for it.
6. **Not proof that any of this works on a phone.** Every check in Phase 5 used
   a fake transport. Provider enrolment, real credentials and real devices are
   Phase 8.
