# Release 2.2.6 reconciliation receipt (read-only)

Task `server-verify-release` / exec `server-mw74ftmu-fc2kf`, causation `0b7572ad-b1f9-4fa2-82f7-2ec37a555831`.
Release **R = `f8b758bfb2152395ee2bc5f48c903bdf4e7e87b9`** (release-source #2198; deploy-verified #2201).

**Verdict: CHANGES REQUIRED (release-findings for round 2.2.7).** The owner's walkthrough on both phones (8 Nov)
passed everything except four items, registered below. The installation and the live release themselves reconcile.

No write, deploy, variable value, login or user email happened in this turn. The production reads were:
- the audit role, READ ONLY;
- passive `/health`;
- read-only Railway HTTP and deploy logs, aggregated (the raw lines were deleted).

## 1. Install receipts bound to R

| Phone | Receipt | Binding | Preservation |
|---|---|---|---|
| Android A16 (#2205) | `57a2d0fc` (`release226-android-install.md` `098f8062…`, `install-receipt.json` `66f82baf…`; both hashes verified) | Built from exact R. The frontend excluding iOS equals `6e479c01`. APK `7f8a198e…` (25,116,760 bytes) installed once with `adb install -r`; the installed pull is byte-exact; same debug signing certificate `2883ac87…`; `com.rorasocial.app` 1.0.0 (2). The receipt commit is docs-only over R | Account 30: 7 drafts, 1 saved action and 0 mutations, journal `18533378…` unchanged; the pre-existing call intent was not replayed |
| iPhone (#2204) | `d2d437da` (`receipt.json` `234763f7…`, `ios-release-f8b758bf.md` `5d94616f…`; both hashes verified) | Built from exact R: client `6e479c01` + native `2578550d`; 1,837 staged blobs equal R. App zip `1c8895be…`, signed Debug, installed once in place with devicectl; 357 bindings, `activationAllowed=false` | Account 28: `/me` 200, 14/14 rows, working = durable `b5d90747…`, push hashes unchanged |

**Launch limits, carried:**
- Android restored a Verse Reader on launch: PS-FUNC-ANDROID-485, android's ID.
- The iPhone opened on Profile.

Neither reached the Main feed directly. See finding 4.

## 2. Live state (8 Nov 07:05Z)

- `/health`: 200 ok, deployedSha = R; 19 workers, 18 ok. The only failure is `essential.account_deletion`
  (`deletion_review_pending`: 2 purged deletions await the owner's portal verification, which is expected).
- Known content `ready`, PhotoDNA `enabled:false, state:off`.
- prod-pin = R; `main` = `b4642c05`, unchanged.
- **Calls since the deploy:**
  - 5 sessions created, 5 ended (none stuck); 9 participants joined, 9 left.
  - 19 call events. The audit role cannot split them by type.
- **Uploads:**
  - 24 known-content clearances written since the deploy, with Arachnid the only enabled matcher.
  - 0 matched digests, 0 pending, 0 evidence rows.
  - 8 admissions updated since the deploy: 7 released, 1 awaiting review (one owner item in a person's queue).
- **44 and 45:** `child_safety_cases` 2 (unchanged), `cloudflare_notice_intakes` 0.
- **Deletion:** 2 requests, both purged.
- **Call polling cadence** (HTTP log, per client, per active minute):

  | Endpoint | Android | iPhone |
  |---|---|---|
  | `calls/active` | 2.2 | 2.0 |
  | `calls/history` | 2.4 | 3.0 |
  | `calls/incoming` (the 2.2.6 island) | 10.3 | 10.4 |

  The first two are below the S-10 iPhone baseline (4 and 5). The island polls `calls/incoming` about every 6 s
  while foregrounded: 2,148 iPhone requests over 207 active minutes. This is an observation for the 2.2.7 round,
  not a defect.
- **Other live errors:**
  - one `/rora/main/inbox/v2/unread-count` 500 at 01:35:05Z: a transient upstream connection reset, and the next
    poll succeeded (observation);
  - external probe noise: `/.env*` and `/.git/config` → 404, `POST /` → 403.

## 3. Register: verified with live proof

All four were fixed-unverified before; each is now verified live.

| ID | Live proof |
|---|---|
| PS-LEGAL-API-110 | `essential.account_deletion` = `deletion_review_pending` while the 2 completed deletions await verification |
| PS-LEGAL-WEB-113 | `/privacy` on all three hosts carries `deletion-interim` (catalog sha256), and the upcoming record = r10 with the dates unchanged |
| PS-FUNC-API-115 | three live validation rejections of `POST /rora/main/verses/event` answered **400** (35-byte `{ message }`), and the deployment has no "Failed to record verse event" error line |
| PS-SAFE-DB-116 | migration 43's corrected verify printed `migration_43_verify_passed` on live (grant receipt `64d4b3ea5`); the audit catalog after the apply equals the capture |

PS-LEGAL-API-111 and PS-DEL-API-112 stay fixed-unverified (fixture or source proof only; no live hold).
PS-LEGAL-WEB-114 stays deferred. The iMac's 756–763 are carried in its register.

## 4. Release findings for round 2.2.7

**1. PS-FUNC-API-117 (P1, owner role: server; android follow-up). Aesthetic Verse image posts never publish.**
- **What happened:** each phone staged 2 images (`POST …/uploads` 201 ×2) and then got `POST
  /verses/aesthetic/posts/create` **503** (~700 ms, a 260-byte body, no application error log). The composer never
  retries a 503 create, by design. The 4 stages are still `stored` and unconsumed.
- **Cause (source, confirmed by the live body size):** `createAestheticPost` enters the text-only branch when
  `!(meta.stagedMedia?.length)`. `stagedMedia` is the object `{operationId, items}`, which has no `length`, so every
  staged create counts as text-only. The client's axios interceptor gives every FormData request an
  `Idempotency-Key`, so the text-post receipt protocol (PS-FUNC-IOS-722, migration 40) adopts it.
  `commit_verse_text_post_v1` raises `invalid_text_post_payload` for any post with media, and the catch answers
  `503 text_post_operation_unavailable` (exactly 260 bytes for this target). It was introduced by `c6294d6f` and has
  been live since 2.2.5.
- **Fix:** decide the text-only branch from the parsed staged media (`meta.stagedMedia == null`). Add regression
  tests for keyed staged creates (1 and 2 images) and for keyed text-only creates. android confirms that the frozen
  drafts can be sent again after the fix.

**2. PS-FUNC-APP-118 (P1, owner roles: android + imac; server: none found). Video calls: no camera prompt, video
blank.**
- **Server ruled out:** the token grants publication with no source restriction. Sessions and participants are
  consistent, and the video flag reaches `/calls/incoming`.
- **Client path present:** permission preflight, then `setCameraEnabled`, the toggle, the native capture gates and
  the render.
- **What's needed:** an on-device trace of one owner video call. Check whether the WebView capture request reaches
  `onPermissionRequest` / `requestMediaCapturePermissionFor` with video, whether the camera publication is unmuted,
  and whether the remote side attaches the Camera track.

**3. PS-FUNC-APP-119 (P2 feature, owner roles: android, imac parity if native). A posting progress island for
image-based Verse posts (Aesthetic, Showcase recipe).**
- It follows the CS-6 invisibility rule: no scanning or review state is shown.
- Server: none. The stage, status and create responses already carry the states.

**4. PS-FUNC-ANDROID-485 (P2, android's ID; owner roles: android + imac). After the update, the phones opened a stale
screen instead of the Main feed.**
- A16 opened a Verse Reader; the iPhone opened Profile.
- Client restore logic plus the native launch route.
- Server: none.

**Also registered: PS-FUNC-API-120 (P3, server + android).** `POST /verses/feed/event` answers 500 (22P02) for a
`local:<uuid>` placeholder id (×3), and comment reads for it answer 400 (×14). Fix: answer 400 for a non-numeric id
(as 115). The client should not emit events for unconfirmed local posts.

## 5. Walkthrough content (owner-performed; names and counts only)

| Surface | Count since the deploy | State |
|---|---|---|
| Aesthetic image posts | 2 attempts, 4 stages | not created (finding 1); 4 stages `stored`, unconsumed (they expire on their own stage timer); local placeholders on the phones |
| Reader / Verse 313 | 1 Reader work-file stage; 2 creates on the shared create route (200) | created. Verse 313 moderation passes: reviewed 2, filed 0. There are 0 text-post receipts since the deploy, so these were not keyed text posts |
| Showcase | 3 works (media + works), 1 discussion comment | created |
| Channel Hub | 4 messages, 2 attachment stages, 1 provider GIF (+1 cancelled request) | sent |
| Calls | 5 sessions, 10 joins/tokens, 5 leaves | all ended |
| Admissions | 8 | 7 released, 1 awaiting a person's review |
| Grant smoke (before the walkthrough) | 1 chat image, sent and deleted | reversed (grant receipt) |

These are the owner's own actions. No agent reversal is owed; the SWEEP-SOCIAL agent ledger delta is 0.

Evidence:
- `evidence/release-2-2-6-release-verification/` holds `http-aggregate.json`, `stage-windows.*`, `stages-probe.*`,
  `live-counts*.*`, `health.json` and `stage-create-repro.mjs`;
- `evidence/release-2-2-6-verification/` holds the deploy verification.

MAIN UI TOUCHED: none. Skills used: none.
