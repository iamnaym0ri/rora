# Mobile construction Phase 5 — production push

Date: September 23, 2026 (America/Los_Angeles). Executor: Opus 5.
**Phase 5 construction is complete.** Production push software is built,
integrated and checked against an isolated stack with a fake provider
transport. **No live push has been sent, no provider account exists, and no
real device has received anything.** That is Phase 8.

One genuine outstanding dependency is stated plainly in §7 and is not Track B's
to write: two of the three notification categories the launch packet names have
no producer anywhere in either repository.

---

## 1. Provenance

| Anchor | Verified value |
| --- | --- |
| Branch | `track-b/p5-production-push` |
| Isolated worktree | `/home/iamnaym0ri/projects/rora-p5-production-push` |
| **Complete Phase 4 base** | **`f421919898508f18e67b7ec16cd99c53ad80b7ad`** (`chore(legal): re-record nine Phase 4 source bindings`) |
| Phase 4 implementation | `2e00fb964b606de3883ba2935c97aa9fb23db355` |
| Phase 4 report-only commit | `90b4a59e172d0698a58da706822c1d644121390f` |
| **Phase 5 backend implementation** | **`81ed0cba`** |
| **Phase 5 client + native implementation** | **`868dc5d3`** |
| **Phase 5 live-stack proof** | **`a04e2586`** |
| Report-only commit | Resolve with `git log -1 --format=%H -- docs/reports/mobile-construction-phase-05.md` |
| Final complete branch tip | Recorded in the closing execution message, after this report and the final legal-binding commit. Use that full tip for Phase 6, not an implementation SHA |
| Main / Track A | `878d9c4fbed96ee0adeb2e96eff0326adaa17fd0`; not merged into this branch |
| Common main/Track B ancestor | `f83748693d7decb0c9b7fdd2a02265e07e8b241f` |

### Authority, verified rather than assumed

Phase 4 recorded that its authority was the original checkout's **uncommitted**
`docs/parking3.md`. That was checked rather than inherited: the *committed*
version of that path is an unrelated older brief, and the root-level
`parking3.md` sitting in the Phase 4 worktree is a stale Variant Layer file.
The working-tree `docs/parking3.md` (sha256
`9c2bf9b65ef458fea56837c9cca9560113b119f051d31a67f2da3544086ec5f4`) is the
Phase 5 brief. It was not modified.

**Parent `docs/p1.md` has been replaced again.** Phase 4 recorded it as a
September 22 A3a audience brief (`3dd462e6…`). It now has sha256
`9c2bf9b6…` — byte-identical to the Phase 5 brief. The September 20 context
packet remains unrecovered; prior phases' retained analysis was relied on, and
reconciliation stays with the strategy owner.

`docs/p2.md` still matches Phase 4's recorded sha256
`82bc4851d0926205688a5895c5ea916431de470e3bfc853e3c40e99bf9778d2a`, so the
Parallel Launch Packet's identity holds.

All other worktrees and the original checkout's dirty files were preserved. No
merge, push, deployment, production migration, provider activation, account
enrolment or external message.

---

## 2. Context consumed

AGENTS.md; the Phase 5 brief; parent `docs/p2.md` (Track B sections, cross-track
contracts, repo coordination), `docs/coordination/LOG.md` and
`DATA_INVENTORY.md`; Phase 1–4 reports and the Phase 2/3 closures;
`docs/mobile/phase5-handoff.md`, `phase4-capabilities.md`, `phase4-transport.md`,
`deferred-evidence.md`, `links-and-push.md`, and the mobile/staging READMEs.

Traced in source rather than from summaries: `inboxEventVocabulary.js`,
`inboxService.js`, `inboxModel.js`, `verseNotificationPreference.js`,
`notificationDigest.js`, `mainSettingsSchema.js`, `realtimeEmit.js`,
`accountDeletion.js` and the purge RPC, `protectedData.js`, `rateLimit.js`,
`logPrivacy.js`, the self-Verse media job lease, and on the client
`sessionBoundary.js`, `NativePlatformBridge.jsx`, `urlPolicy.js`,
`linkDelivery.js`, `pushProof.js`, `axios.jsx`, `settingsRegistry.js`.

Provider behaviour was checked against the vendors' own current documentation,
not from memory. Apple's status/reason table is saved verbatim at
`mobile-construction-phase-05-evidence/apns-responses.json` (sha256
`5e7c25e8c65f5cd275539d85fe71a2ab2fc5250e5b25dafc5cc5630b9a68f696`); the rendered
HTML pages are JavaScript-driven and returned nothing to the available fetch
tool, so Apple's documentation JSON API was used and the FCM semantics came
through the documentation MCP.

---

## 3. What was built

The full contract is [phase5-push-contract.md](../mobile/phase5-push-contract.md);
configuration and the activation order are
[phase5-push-configuration.md](../mobile/phase5-push-configuration.md). In
summary:

**Push is the third delivery channel for the existing inbox, not a second
notification system.** `inboxService.gateEvent()` already decides what a person
is told — account category (fails closed), per-Verse mute (fails open, by
design), block check — and `inboxModel.createInboxEvent()` is the single choke
point all ~19 emitters pass through. The email digest is already built on that
fact and says so: "a CHANNEL, not a second set of preferences … the gate ran
once, at emission, and this reads what survived." Push obeys the same rule, so
there is no second vocabulary, no second recipient rule and no second unread
counter. The integration is **one line** at that choke point, after the durable
write, non-throwing.

- **Installation registry** (`push_installations`): server-minted opaque
  installation ids, sealed provider tokens, per-device preference, bounded
  attachment validity, and an **attachment revision** that every write is
  conditional on. A token rotation keeps the binding; an attach or detach bumps
  it and retires everything issued under the old one.
- **Durable outbox** (`push_deliveries`) with leased claiming via
  `FOR UPDATE SKIP LOCKED` SQL functions — PostgREST cannot express it, the
  same conclusion `2026-09-02_self_verse_job_lease.sql` reached. Lease recovery,
  bounded attempts, exponential backoff **with jitter**, TTL expiry, and six
  distinct states including `suppressed` (nothing went wrong) and
  `outcome_uncertain` (nobody observed the result).
- **The commit/enqueue gap closed by reconciliation**, not by a trigger on a
  shared table and not by pretending: a bounded sweep re-reads recent
  notifications with no delivery row, made free by the idempotency index.
- **Eligibility re-checked at send** — account, revision, event status,
  preferences, per-Verse mute, membership — where a *failed lookup retries*
  rather than sending speculatively.
- **Both provider adapters**, with classification from the vendors' own docs,
  a 50-minute credential cache on each (Apple throttles re-signing under 20
  minutes; Google's tokens last an hour), and a stale-verdict check using
  Apple's 410 timestamp.
- **Client**: one controller owning one listener set, permission only from an
  explicit control, silent restore on reconnect, and the Bridge remaining the
  sole tap owner with a payload that carries no destination.
- **Native**: `POST_NOTIFICATIONS`, channel, colour and a generated
  alpha-silhouette icon on Android; `aps-environment` through the existing
  entitlements generator on iOS.

### Privacy

What crosses the wire is a payload version, an opaque `inbox_events` reference,
an attachment tag and a category key, plus visible copy naming a KIND of event
from a fixed table. No account id, name, handle, Verse name or slug, message
text, preview, media URL, destination path or token.
`assertPayloadIsPrivacySafe()` enforces it **on every send**, not only in tests.

The **attachment tag** is how a device recognises "this is not for whoever is
signed in now" without the payload naming either account.

---

## 4. Changed paths

48 files, +6,489 / −23 against the base.

| Area | Files |
| --- | --- |
| New backend zone | `backend-logic/pushArch/` — `pushContract.js`, `pushIdentity.js`, `pushInstallationModel.js`, `pushDeliveryModel.js`, `pushDispatchService.js`, `pushRegistrationService.js`, `providers/{providerConfig,providerClassification,apnsAdapter,fcmAdapter}.js` |
| Migration | `backend-logic/scripts/sql/TRACK_B_2026-09-23_push_delivery.sql` |
| Workers | `backend-logic/scripts/{runPushDispatcher,cleanupPushRetention}.mjs` |
| Schemas / routes | `roraArch/schemas/pushSchemas.js`; 5 routes + logout detach in `roraArch/mainController.js` |
| **Shared zone (backend)** | `roraArch/models/inboxModel.js` (1 enqueue call), `roraArch/contracts/accountDeletion.js` (2 manifest rows), `roraArch/contracts/mainSettingsSchema.js` (`notifications.push`), `roraArch/services/accountSecurityService.js` + `accountDeletionService.js` (detach on revocation) |
| Backend tests | `pushContract`, `pushProviders`, `pushDispatch`, `pushRegistration`, `pushDeliverySchema.pgproof`, `pushDeliveryStack.pgproof`; `settingsContract.contract.mjs` updated for the new delivery channel |
| Client | `src/platform/{pushController,pushTap,push.test}.mjs/.js`, `NativePlatformBridge.jsx` (tap + resume extended in place) |
| **Shared zone (client)** | `src/main/settings/{SettingsPage.jsx,settingsRegistry.js}`, `components/SettingsPush.jsx`, `src/main/main.css` (2 classes) |
| Native | `android/.../AndroidManifest.xml`, `res/values/{colors,strings}.xml`, `res/drawable-*/ic_stat_rora.png` ×5, `scripts/mobile/{notificationIcon,associations}.mjs` |
| Legal | `shared/legal/release.json` — 9 hash values refreshed, nothing added or removed |
| Docs | this report, the contract, the configuration, `phase6-handoff.md`, updated `deferred-evidence.md` |

---

## 5. Schema, SDK and data changes

**Migration `TRACK_B_2026-09-23_push_delivery.sql`** — additive only: two
tables, 12 indexes, grants, and seven `SECURITY DEFINER` functions. Nothing
existing is altered; the only touch on an existing table is a foreign key
*from* the new outbox *to* `inbox_events(id)`, taken under `lock_timeout`.

**Applied to the isolated `rora-b2-trial` fixture on 2026-09-23. NOT applied to
production.** Verified against that fixture's live catalog after applying:

- `push_installations` 21 columns, `push_deliveries` 21 columns
- RLS enabled on both
- 16 constraints, 12 indexes, 7 functions present
- grants: `service_role` SELECT/INSERT/UPDATE/DELETE and the table owner only
- **0** functions executable by `anon` or `authenticated`; neither role holds
  any table privilege

**No SDK was added.** `@capacitor/push-notifications` 8.1.2 was already
installed and synced by Phase 4. No analytics, no crash reporter, no
advertising identifier, no new third-party library.

**Data inventory: this is the first device identifier Rora has ever stored.**
Every prior Track B phase recorded "no device identifier or push token added";
that is no longer true. Both tables, their retention and exactly what Apple and
Google receive are recorded in the shared `DATA_INVENTORY.md`, including the
App Store label and Play Data safety changes Phase 7 must make.

> ### ⚠ The migration is a prerequisite for merge
>
> `push_deliveries` and `push_installations` are now in the account-deletion
> manifest, and the purge RPC executes `DELETE FROM public.%I` for every entry
> **with no existence check**; `accountDeletionManifest.pgproof.mjs` also
> asserts no stale entries. **Apply the migration before this branch merges**,
> or account deletion raises `undefined_table`.
>
> The migration is additive and safe. It is the manifest entry that creates the
> ordering constraint, and that entry is correct: a device token is a
> credential Rora holds about a person, and omitting it from the deletion
> manifest to dodge an ordering requirement would be the worse choice.

---

## 6. Checks actually run

| Command / check | Result |
| --- | --- |
| `npm run test:push` | **75 passed**, 0 skipped — 17 contract, 16 provider, 28 dispatch, 14 registration |
| `npm run test:push:pg` | **13 passed** on a disposable Postgres 17.6 (`tests/helpers/disposablePostgres.mjs`), migration applied verbatim |
| `npm run test:push:stack` | **9 passed** against the isolated `rora-b2-trial` stack — real PostgREST, real Postgres, real keyring, real claim RPC; **only the provider transport faked** |
| `node tests/accountDeletionManifest.pgproof.mjs` | **6/6 live checks passed** against the fixture catalog — 46 account foreign keys, 95 referencing columns, 100 manifest entries / 106 columns. Includes "the manifest names no column the database does not have", which is the check the ordering warning above is about |
| `node tests/inboxEventVocabulary.contract.mjs` | **31/31 passed** — the vocabulary is unchanged |
| `node tests/settingsContract.contract.mjs` | **75/76 passed**; the one failure (`appearance.theme` has no declared consumer) is **inherited** — it fails identically at the Phase 4 base |
| `npm run check:syntax` | Passed |
| `npm run test:mobile` (frontend) | **40 passed**, 0 skipped (11 new) |
| `npm run test:account-state` | **33 passed** |
| ESLint on all new/changed frontend files | **0 errors, 0 warnings** |
| `npm run build` | Passed with legal integrity and private-plane guards: **66 text assets, 0 forbidden findings** |
| `npm run build:mobile` (trial-configured) | Passed: **65 text assets, 0 forbidden findings** |
| `npx cap sync` | Passed, six plugins, Android + iOS + web |
| Android `assembleDebug` + `assembleRelease` | **BUILD SUCCESSFUL** — debug 22,911,922 bytes (sha256 `81dd6267…`), unsigned release 20,743,249 bytes (sha256 `e3f60c93…`) |
| `aapt2 dump` on the built APK | `POST_NOTIFICATIONS` present; all three FCM meta-data entries present with resolved ids; `ic_stat_rora` at five densities; `rora_notification_accent`; channel id string `rora_notifications` |

Two failures found by the tests, and fixed:

1. **The APNs adapter recorded an unobserved outcome as a clean failure.** A
   peer closing the stream without sending `:status` makes Node emit `end`, not
   `error`, so the adapter fell through to transient classification. It now
   reports `uncertain` when the request had already gone out. Found by a real
   local HTTP/2 server, not by reading.
2. **The live-stack proof's own helper corrupted ids.** `psql` prints its
   command tag alongside `returning id` unless `-q` is passed, so the first run
   inserted a delivery with a NULL `event_id`. The helper now passes `-q` and
   asserts the id is numeric, so drift fails where it happens.

The provider suite exercises the APNs adapter against a **real HTTP/2 server**
on localhost with real status codes, real reason bodies and a genuinely signed
ES256 JWT from a key generated in the test — no fabricated Apple credential is
committed. FCM uses injected responses.

### What these checks do not show

**Mocked provider success is contract evidence, not delivery evidence.**
Nothing here reached Apple or Google, no token was minted by a real device, and
no phone displayed anything. The Android notification icon's only evidence is
an ASCII preview printed by its generator — a real status bar has not rendered
it. iOS is **uncompiled**: `cap sync` and plist parsing are not compilation,
and there is no Mac. The isolated stack's `api` container still mounts
`rora-p2-auth-networking`, exactly as Phase 4 found; it was **not** used as
evidence — the proof drives the db, gateway and rest containers directly from
this worktree's code.

---

## 7. The genuine outstanding dependency

The September 21 packet names three initial push categories. **Only one has a
producer.** This is software that does not exist, not wiring that was skipped,
and it is not Track B's to write.

| Category | State |
| --- | --- |
| **Verse activity** | **Exists and is wired.** Likes, comments, replies, member joins, join requests, invites and lifecycle all emit real inbox events and are queued for push today |
| **request shipped** | **No producer anywhere in either repo.** `outreachDraftContract.DRAFT_STATUS.CLAIMED` is a reserved placeholder for a phase "A2b" with no branch and no commit; nothing writes it. The operator ships by pressing **Copy preview link** and sending it by hand |
| **owner alerts** | **Data, no producer.** `verseHealthService` documents itself "PURE READ" and is imported only by the audience API. Founding-marker writes and Verse-linked feedback emit no notification. The packet's alerts are thresholds over metrics, so they need a periodic evaluator that does not exist |

Neither is an adapter away. What Phase 5 provides is that **no push-specific
call is needed**: the moment a producer calls the existing `emitPlatformNotice`,
the notification is written, gated and queued for push automatically, because
the enqueue sits at the choke point every emitter already passes through.
`phase6-handoff.md` §4 records the exact shape each would need and who owns it.

Two further boundaries, stated rather than hidden:

- **Direct-message push does not work, because there is nothing to push.**
  `messagingService` writes no `inbox_events` row; DMs only move the unread
  counters. The `directMessages` category exists and gates other things. Making
  DM push work is a new producer and a product decision.
- **The Aesthetics-Verse activity store is out of scope.**
  `verse_activity_events` is a separate store with its own preference reader
  that fails *open* where the inbox gate fails *closed*. Pushing from it would
  mean a second gate with the opposite posture.

---

## 8. Limits, warnings and inherited state

- Frontend three moderate CLI/xcode/uuid advisories, the large-chunk build
  warning, and the host/backend Node engine mismatch (host 24.14.1, backend
  declares 22) are all **inherited** and unchanged.
- `settingsContract` 75/76 and `accountLifecycle.contract.mjs` both fail
  identically at the Phase 4 base; neither was introduced here.
- Track A's own work is **entirely absent from this branch** — it forked before
  both Track A merges — including `outreachDraftGuard`, which any future
  Verse-surfacing producer must respect. Recorded in the handoff.
- The trial push proof (`VITE_MOBILE_PUSH_PROOF`, `mobileArch/pushProof.js`,
  `sendPushProof.mjs`) is **untouched and still default-disabled**. None of its
  endpoints, its designated-account restriction or its ten-minute expiry was
  promoted into production behaviour.
- The Apple readiness guard and the unapplied
  `TRACK_B_2026-09-22_apple_revocation_token.sql` are preserved. OAuth-only
  deactivation remains a separate follow-up.

---

## Shared-zone touches

Seven rows appended to `/home/iamnaym0ri/projects/docs/coordination/LOG.md`,
reviewers **pending**, and a full entry added to `DATA_INVENTORY.md`.

| Zone | Change | Overlap with main since the fork |
| --- | --- | --- |
| Notification service interface | 1 enqueue line at `createInboxEvent`, lazily imported and non-throwing. No emitter, gate, vocabulary entry or counter changed | none |
| Auth and session | Server-side detach at 5 existing revocation points. No session, CSRF, 2FA, legal or age semantics touched | `mainController.js` (P5 +37/−0; main +24/−11) |
| Privacy and legal text | 2 rows in the deletion manifest. No legal text, retention rule or activation flag altered | `accountDeletion.js` (P5 +8/−0; main +12/−0) |
| Environment config / settings schema | `notifications.push`; 9 default-off env vars | none |
| Routing | 5 new routes under the existing mount, inside the global CSRF | `mainController.js`, as above |
| Shared UI components | `SettingsPush.jsx` + 2 CSS classes + the registry field; Bridge extended in place | `main.css` (P5 +30/−0; main +35/−0) |
| Legal bindings | 9 hash values refreshed | `release.json` (P5 +8/−8; main +13/−13) |

All four overlaps are **additive on both sides** and should reconcile
mechanically, but that is a prediction, not a merge that has been performed. No
broad merge of main was attempted and no Track A change was overwritten.

## Owner actions

Consolidated; **none is needed to complete independent construction**, and none
is requested today.

1. **Apply `TRACK_B_2026-09-23_push_delivery.sql` before this branch merges.**
   This is the one item with a hard ordering constraint — account deletion
   breaks without it (§5).
2. **Shared-zone review** of the seven LOG rows, with Track A strategy, before
   integration. The notification-interface and auth rows are the ones worth a
   careful read.
3. **Decide who builds the two missing producers** (§7), and whether an owner
   alert is a Rora notification at all or a line in the external dashboard.
   That decision is Track A's and gates the packet's A5 exit criteria.
4. **Phase 8, when there are provider accounts:** Apple Push Notifications
   capability and a `.p8` auth key; a Firebase project, `google-services.json`
   and an FCM service-account key; provider egress from the worker's
   environment; then
   [phase5-push-configuration.md](../mobile/phase5-push-configuration.md) §6 in
   order, and the device matrices in
   [deferred-evidence.md](../mobile/deferred-evidence.md).
5. **Phase 7:** update the App Store privacy labels and the Play Data safety
   form. Rora now stores a device identifier, which was not true before.
