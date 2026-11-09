# SWEEP-SOCIAL ledger: server

The server role performs no phone or account social actions. The portal pass's own actions are logged here.

| Time (UTC) | Account | Action | Target | Content ID | Reversed (proof) |
|---|---|---|---|---|---|
| 28 Oct | sweep portal account (admin) | portal login, read-only views (reports, held media, cases, appeals, audit), logout | none (no decision, no release, no report change) | — | Nothing to reverse: the session was signed out and the audit trail shows the login and logout (`evidence/catalog/portal-audit-check-results.json`) |
| 29 Oct 02:21:33Z | sweep portal account (admin) | portal login (one session, TOTP generated locally, never printed) | — | — | Session signed out at 02:21:40Z (logout 200) |
| 29 Oct 02:21:36Z | sweep portal account (admin) | triage, then **soft-hide** (reason spam, `[sweep-test]` note) | report `7b819c68-2ede-4e19-b566-132a852236f9` (28 reported 30's DM) | `main_dm_message:336` (owner 30) | **Restored** at 02:21:37Z: visible/clean (audit `content_soft_hidden`, `content_restored`; moderation events `soft_hidden`, `restored`). Residue: the state row keeps reason code `spam` while visible/clean |
| 29 Oct 02:21:37Z | sweep portal account (admin) | **closed** the report (decide keep → `resolved_no_action`) | report `7b819c68-…` | — | Closure is the intended end state (audit `report_resolved`) |
| 29 Oct 02:21:39Z | sweep portal account (admin) | triage, then **soft-hide** (reason spam, `[sweep-test]` note) | report `6d6a1ae2-9c5e-4a1b-8e4c-37f296ad5f73` (30 reported 28's DM) | `main_dm_message:337` (owner 28) | **Restored** at 02:21:40Z: visible/clean (audit and moderation events as above). Same residue |
| 29 Oct 02:21:40Z | sweep portal account (admin) | **closed** the report (decide keep → `resolved_no_action`) | report `6d6a1ae2-…` | — | Closure is the intended end state (audit `report_resolved`) |

**Portal action pass, 29 Oct:**
- **Scope:** both SWEEP-SOCIAL test reports only. The read-only preflight confirmed that reporter and subject owner are both in {28, 30}; the only other open report (6 Oct) was not touched, and it is still the one open report.
- **Appeal path:** an appeal can be filed only by the content owner from the app (`POST /moderation/appeal`). The portal can only uphold or overturn one, and no appeal existed for either subject. The server never acts as a user, so the appeal step was not exercised. Exercising it needs an owner-account appeal from a phone, then a portal overturn.
- **Evidence:**
  - `evidence/portal/portal-action-pass.mjs` and `portal-action-pass-output.json`;
  - `evidence/catalog/portal-pass-preflight.mjs` with its results;
  - `evidence/catalog/portal-pass-postcheck.mjs` with its results.

  All reads ran in BEGIN TRANSACTION READ ONLY.
- **The phones may now unsend DMs 336 and 337.**

**Ledger reversal proof (29 Oct, read-only; `evidence/catalog/ledger-reversal-proof.mjs` and its results):**
- the sweep account opened 2 portal sessions since 28 Oct, and 0 are open now;
- the audit trail holds `login` 2, `logout` 2, `content_soft_hidden` 2, `content_restored` 2 and `report_resolved` 2, exactly the rows above;
- DMs 336 and 337 are `visible`/`clean`, and 0 subjects are left non-visible by the sweep account;
- both test reports are `resolved_no_action`;
- the only open report is the untouched 6 Oct one.

**Balance: every server action is reversed or at its intended end state.** Residue: reason code `spam` on the two state rows, and append-only audit history.

## Release 2 smoke (31 Oct 2026, owner grant step 9)

Detail and proofs: `evidence/release-2-application.md` §6 and §8. Account: the designated test account mr.test (50), through a minted session (dropped after each attempt), in Verses it owns where it is the only active member; visibility private. No other person is a member or a viewer.

| Time (UTC) | Account | Action | Target | Content ID | Reversed (proof) |
|---|---|---|---|---|---|
| 31 Oct 20:51:09–11 | sweep portal account (admin) | portal login, read-only screens, logout | none | — | Signed out (logout 200) |
| 31 Oct 20:51:25–30 | 50 | post with a generated MP4 (attempt 1) | Verse 230 (Showcase) | none: refused 409 `SHOWCASE_TYPED_MUTATION_REQUIRED` | Nothing posted. Staged upload + cover part left to the cleaner (private, expire 1 Nov 20:51Z) |
| 31 Oct 20:52:26–28 | 50 | the same MP4 again (attempt 2) | Verse 293 (channel_hub) | none: refused 400 `media_upload_transient` (finding F2) | Nothing posted. Staged upload left to the cleaner (expires 1 Nov 20:52Z) |
| 31 Oct 20:53:23–21:08:34 | 50 | post with a fresh generated MP4 + colour-square cover (attempt 3) | Verse 293 | post 3490, held after screening (finding F1) | **Deleted** 21:08:33 (DELETE 200, then GET 404). Residue: the post's moderation state row (`soft_hidden`/`pending_review`) and its stages (expire 1 Nov 20:53Z) |

**Balance:** no post or message remains; every session was dropped and the portal session signed out.

## Release 2.2 and 2.2.1 smoke (1 Nov 2026, owner grant step 6)

Detail and proofs: `evidence/release-2-2-application.md` §8 and §10, and `evidence/release-2-2-application/smoke/ledger.jsonl` (every step, ids and statuses only). Account: the designated test account mr.test (50), through a minted session (R2.2's `scripts/intelligence/e2eSession.mjs`, a new session row each time, dropped after), in its private Verse 293 (channel_hub recipe; 50 is the only member), room 164 / channel 225. Media: generated colour-square PNGs only. The release 2.1 smoke rows live on `server/platform-sweep-r` (receipt `5549b386`), which this branch does not contain.

| Time (UTC) | Account | Action | Target | Content ID | Reversed (proof) |
|---|---|---|---|---|---|
| 1 Nov 19:00:13 | 50 | session minted (50 min) | — | — | Dropped 19:00:52 |
| 1 Nov 19:00:16 | 50 | Hub attachment stage of a generated PNG (S2) | Verse 293, room 164 / channel 225 | stage `8c947ea7…`, prescreen job 1 | Stage expires after 24 h (cleaner); job pruned after 7 days |
| 1 Nov 19:00:26–27 | 50 | keyed room send `[sweep-test]` (S3), then the same key again (replayed) | room 164 / channel 225 | message `6882e42d…`, operation `4433c558…` | **Deleted** 19:00:29 (200); status then 410 `operation_committed_unavailable`. Residue: the room receipt |
| 1 Nov 19:00:31 | 50 | Hub text send `[sweep-test]` (S4, action `2047d80f…`) | room 164 / channel 225 | message `66fc3914…` | **Deleted** 19:00:32 (200); replay refused 410, nothing written. Residue: its tombstone |
| 1 Nov 19:00:38 | 50 | Hub send with the staged PNG (S2, action `399f3802…`) | room 164 / channel 225 | message `c49c3138…`, attachment `f2ab0724…` | **Deleted** 19:00:51 (200). Residue: its tombstone |
| 1 Nov 19:02:12–14 | 50 | read-only probe: two receipt lookups (GET) | — | — | Session dropped 19:02:14 |
| 1 Nov 20:04:25 | 50 | session minted (2.2.1 re-smoke) | — | — | Dropped 20:04:59 |
| 1 Nov 20:04:27 | 50 | Hub attachment stage of a fresh generated PNG (S2) | room 164 / channel 225 | stage `cb26283c…`, prescreen job 2 | Stage expires after 24 h; job pruned after 7 days |
| 1 Nov 20:04:37 | 50 | Hub text send `[sweep-test]` (S4, action `05b758de…`) | room 164 / channel 225 | message `eaefb96d…` | **Deleted** 20:04:38 (200); replay refused 410, nothing written. Residue: its tombstone |
| 1 Nov 20:04:44 | 50 | Hub send with the staged PNG (S2, action `cda8a817…`) | room 164 / channel 225 | message `670f3d0f…`, attachment `fbf65042…` | **Deleted** 20:04:58 (200). Residue: its tombstone |

**Balance (20:06Z, read-only):** 0 of the 5 messages remain; 0 messages in room 164 / channel 225 since the smoke began; 0 Hub receipts left; every session dropped. Residue, all account 50's and purged with it: 4 Hub tombstones, 1 room operation receipt, 2 prescreen jobs, 2 staged objects (cleaned after 24 h). No person other than 50 saw or received anything; no withhold was written.

## Release 2.2.2 smoke (2 Nov 2026, owner grant step 5)

Detail and proofs: `evidence/release-2-2-2-application.md` §6 and `evidence/release-2-2-2-application/smoke/ledger.jsonl` (every step, ids and statuses only). Account: the designated test account mr.test (50), through one minted session (R2.2.2's `scripts/intelligence/e2eSession.mjs`, dropped after). Verse 293 (channel_hub recipe; 50 the only member; room 164 / channel 225) and, for D.1, Verse **229**, an existing private (invite-only) Reader Verse of account 50 with 50 its only member: no Verse was created. Generated colour-square PNGs only. No other account was used; "another viewer" was an unauthenticated request.

| Time (UTC) | Account | Action | Target | Content ID | Reversed (proof) |
|---|---|---|---|---|---|
| 2 Nov 04:51:16 | 50 | session minted (50 min) | — | — | Dropped 04:52:51 |
| 2 Nov 04:51:19 | 50 | Verse post composer stage of a generated PNG (S2) | Verse 293 | stage `c38e7501…` (op `ee39fe51…`), prescreen job 4 | Stage published by the post; cleaned by the stage cleaner |
| 2 Nov 04:51:28 | 50 | post with the staged file (S2) | Verse 293 | post **3496** | **Deleted** 04:52:49 (200), then GET 404 |
| 2 Nov 04:51:41 | 50 | a second create naming the same stage (S3 i) | Verse 293 | none: 503 `attachment_status_required` | Nothing written |
| 2 Nov 04:51:42–47 | 50 | a fresh stage, then two concurrent creates on it (S3 ii, the race) | Verse 293 | post **3497** (the winner); the other refused 409 `media_upload_already_used` | **Deleted** 04:52:50 (200), then GET 404 |
| 2 Nov 04:51:48–52 | 50 | room composer stage, then a keyed room send `[sweep-test]` with it, then the same key again (S4) | Verse 293, room 164 / channel 225 | message `b425180b…` (op `a458bc80…`) | **Deleted** 04:52:48 (200). Residue: the room receipt |
| 2 Nov 04:51:56–52:02 | 50 | Reader work-file stage A (S5), then discarded | Verse 229 | resource `c51ea882…` (op `6eb67e33…`) | **Discarded** 04:52:02 (200, `discarded`); the row is `deleted` |
| 2 Nov 04:52:35 | 50 | Reader work-file stage B, then a work publishing it (S6) | Verse 229 | resource `44838202…`, work **3499** | Work **deleted** 04:52:46 (200, then GET 404); resource **deleted** 04:52:47 (200) |
| 2 Nov 04:52:36 | database owner (this session) | the S6 guard probe: one UPDATE of work 3499's `moderation_subject_state`, refused (`RMS01`) | — | — | The transaction was rolled back; nothing changed |

**Balance (04:53Z, read-only):** posts 3496, 3497 and 3499 and message `b425180b…` are gone; both Reader resources are `deleted`; Verse 229 holds 0 posts and 0 active resources again, as before the smoke. Residue, all account 50's and purged with it: 3 composer-stage consumption rows (they go with their stages), 3 published composer stages (cleaner), 3 prescreen jobs (`done/completed`, pruned after 7 days), 1 room operation receipt. No withhold was written. S7 (Look Into) did not run: account 50 has no Look Into thread, and none was created.

## Release 2.2.3 smoke (2 Nov 2026, owner grant step 5)

Detail and proofs: `evidence/release-2-2-3-application.md` §6 and `evidence/release-2-2-3-application/smoke/ledger.jsonl` (ids and statuses only). Account: the designated test account mr.test (50), through minted sessions (R2.2.3's `scripts/intelligence/e2eSession.mjs`, each dropped after), in its private Verse 293 (persona 378; 50 the only member); "another viewer" = unauthenticated requests. Generated colour-square PNGs only. No other account was used.

| Time (UTC) | Account | Action | Target | Content ID | Reversed (proof) |
|---|---|---|---|---|---|
| 2 Nov 16:23:15 | 50 | session minted (30 min) | — | — | Dropped 16:28:38 |
| 2 Nov 16:23:16 | 50 | Only-me text post `[sweep-test] 2.2.3 only-me` (S2a) | Verse 293 | post **3503** | **Deleted** 16:28:36 (200), then Post Focus and GET 404 |
| 2 Nov 16:23:18–19 | 50 | composer stage of a generated PNG, then a post with it (S2b) | Verse 293 | stage op `ebc0e7df…`, post **3504** | **Deleted** 16:28:38 (200), then 404 |
| 2 Nov 16:29:30–43 | 50 | read-only probe: Overview content capability of each persona (GET) | — | — | Session dropped 16:29:43 |
| 2 Nov 16:30:19–26 | 50 | S2 repeat (R222-A1): a staged PNG post read in Post Focus while held | Verse 293 | post **3505** | **Deleted** 16:30:25 (200), then 404; session dropped 16:30:26 |

**Balance (16:31Z, read-only):** posts 3503, 3504 and 3505 are gone. Residue, account 50's and purged with it: 2 published composer stages (cleaner), 2 prescreen jobs (`done/completed`, pruned after 7 days), 2 consumption rows. No withhold was written.


## Release 2.2.4 operator smoke (2 Nov local / 3 Nov UTC, owner grant and explicit continuation approval)

The owner explicitly approved proceeding through all remaining work, including the proposed pre-migration channel baseline fixture. Planned writes: one generated PNG by account 50 in existing Verse 293 / room 164 / channel 225 before migration 30; one generated room-only PNG by account 50 in existing Verse 219 / room 73 after migration 30 for D-066 and post-deploy smoke. Fresh temporary sessions only; accounts 28 and 30 are existing owner-controlled identities used for read-only audience checks. No membership or visibility changes. Every session is dropped, and only these newly recorded messages are deleted through normal handlers.

Action/reversal detail: `evidence/release-2-2-4-application/smoke/ledger.jsonl` (operator original: `/home/iamnaym0ri/rora-ps-release224/smoke/ledger.jsonl`); fixture IDs and outcomes follow.

### Created fixtures and pre-deploy proof (UTC)

- 00:21:50: generated channel PNG staged once as account 50, operation `4e86b8ff-5c81-45c1-94e6-e6e7d484dd7b`, HTTP 201 / stored. The operator harness initially expected 200; corrected the harness, confirmed the stored stage via status, and did not upload again.
- 00:22:30: channel message `deeb8dc9-3055-4082-9a1a-8c049e8fcc86`, media `c731a186-056c-41b8-a0df-d9786de131d1`, Verse 293 / room 164 / channel 225; normal admission released. Pre-migration: account 50 reads bytes (200); 28, 30 and anonymous refused (404).
- 00:23:13: room-only message `b18edb38-073d-462b-9273-caee0a2d583c`, media `df724610-9fa6-48e5-ae27-f740cfa97ef1`, Verse 219 / room 73 / channel NULL; normal admission released.
- 00:23:36: post-migration runtime identity and HTTP proof: room sender 50/member 28 receive identical image bytes; nonmember 30/anonymous refused. Channel fixture results are identical before/after the patch. All transient sessions dropped after each command. No existing content or membership was modified.

### Post-deploy verification and reversal

- 00:31:38–00:31:41Z: both fixtures retain the expected runtime/HTTP audience matrices on R2.2.4. Channel bytes and all four viewer answers exactly equal the pre-migration baseline.
- 00:32:26Z: channel message deleted by account 50 through its normal handler (HTTP 200); row count 0, stored object count 0, media URL 404.
- 00:32:28Z: room-only message deleted by account 50 through its normal handler (HTTP 200); row count 0, stored object count 0, media URL 404. No existing content was deleted.
- 00:33:50Z: final scoped residue read: 0 messages / 0 storage objects; 2 published upload-stage rows, 2 consumption rows, 2 completed prescreen jobs and 2 released admissions remain as inert receipts. The internal consumption table correctly refuses direct service_role SELECT; counts used the grant's privileged READ ONLY connection. No grants changed.
- Temporary sessions: **13 minted / 13 dropped / 0 drop failures**. No live phone session was reused or changed.

- R2.2.5 operator: `{"at":"2026-11-06T09:22:32.303Z","step":"session_minted","actor":50,"ttlMinutes":30}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:32.996Z","step":"session_verified","actor":50,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:32.998Z","step":"post_create_attempt","actor":50,"verseId":293,"operationId":"0a6a1186-5a38-4a28-84ba-572d41e2fcea"}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:34.553Z","step":"post_create","http":200,"postId":"3514","committed":true,"state":"committed","code":null}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:34.553Z","step":"instant_author_post","present":true,"idMatches":true,"moderation":{"state":"visible","visibility":"full"},"postStatus":null}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:35.469Z","step":"text_receipt","http":200,"state":"committed","postId":"3514","canReplay":false}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:36.107Z","step":"unknown_receipt","http":200,"state":"unknown","canReplay":false}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:36.896Z","step":"session_minted","actor":28,"ttlMinutes":30}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:37.415Z","step":"session_verified","actor":28,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:37.824Z","step":"other_identity_receipt","http":403,"code":"text_post_operation_denied","postAbsent":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:38.619Z","step":"post_focus","http":200,"keys":["traceId","post","breakdown","related","focus"],"itemId":3514}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:39.431Z","step":"private_link_card","postId":"3514","cardHttp":200,"imageHttp":200,"imageType":"image/jpeg","genericImage":true,"noCaption":true,"sha256":"85c1a6596b052cb34796f875cbc16acefe79d7be4adcb78d8a00de6b96283461"}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:40.005Z","step":"private_counts_nonmember","http":200,"unavailable":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:40.854Z","step":"fresh_counts","http":200,"postId":"3514","counts":{"postId":"3514","likeCount":0,"commentCount":0,"shareCount":0,"measuredAt":"2026-11-06T09:22:40.332Z"},"unknownUnavailable":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:41.449Z","step":"session_dropped","actor":50}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:42.089Z","step":"session_dropped","actor":28}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:47.518Z","step":"session_minted","actor":50,"ttlMinutes":30}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:48.173Z","step":"session_verified","actor":50,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:49.480Z","step":"like","postId":"3514","http":200,"liked":true,"counts":{"postId":"3514","likeCount":1,"commentCount":0,"shareCount":0,"measuredAt":"2026-11-06T09:22:48.948Z"}}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:50.376Z","step":"fresh_counts","http":200,"postId":"3514","counts":{"postId":"3514","likeCount":1,"commentCount":0,"shareCount":0,"measuredAt":"2026-11-06T09:22:49.850Z"},"unknownUnavailable":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:51.887Z","step":"comment","postId":"3514","http":200,"commentId":160,"counts":{"postId":"3514","likeCount":1,"commentCount":1,"shareCount":0,"measuredAt":"2026-11-06T09:22:51.375Z"}}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:52.722Z","step":"fresh_counts","http":200,"postId":"3514","counts":{"postId":"3514","likeCount":1,"commentCount":1,"shareCount":0,"measuredAt":"2026-11-06T09:22:52.231Z"},"unknownUnavailable":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:22:53.348Z","step":"session_dropped","actor":50}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:01.318Z","step":"session_minted","actor":50,"ttlMinutes":30}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:02.070Z","step":"session_verified","actor":50,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:03.352Z","step":"comment_deleted","http":200,"commentId":160,"deleted":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:04.622Z","step":"unlike","http":200,"postId":"3514","liked":false}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:05.574Z","step":"fresh_counts","http":200,"postId":"3514","counts":{"postId":"3514","likeCount":0,"commentCount":0,"shareCount":0,"measuredAt":"2026-11-06T09:23:05.028Z"},"unknownUnavailable":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:06.274Z","step":"post_deleted","http":200,"postId":"3514","deleted":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:07.992Z","step":"post_reversal_verified","http":200,"state":"committed_unavailable","canReplay":false,"identity":{"role":"service_role","readonly":"on"},"receipts":[{"state":"committed","count":1}],"posts":[{"count":0}]}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:08.436Z","step":"removed_post_generic_preview","cardHttp":200,"imageHttp":200,"generic":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:09.049Z","step":"session_dropped","actor":50}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:20.215Z","step":"session_minted","actor":50,"ttlMinutes":30}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:20.841Z","step":"session_verified","actor":50,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:21.529Z","step":"session_minted","actor":28,"ttlMinutes":30}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:21.969Z","step":"session_verified","actor":28,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:22.397Z","step":"image_save_policy_read","http":200,"allow":true,"revision":0,"owner":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:22.902Z","step":"image_save_policy_toggled","http":200,"allow":false,"revision":1}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:23.293Z","step":"image_save_policy_persisted","http":200,"allow":false,"revision":1}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:23.759Z","step":"image_save_nonowner_denied","http":403,"code":"NOT_VERSE_OWNER"}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:24.955Z","step":"image_save_policy_restored","http":200,"allow":true,"revision":2}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:26.234Z","step":"share_capability","verseId":293,"http":200}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:26.235Z","step":"ERROR","code":null,"message":"share capability mismatch"}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:26.854Z","step":"session_dropped","actor":50}`

- R2.2.5 operator: `{"at":"2026-11-06T09:23:27.465Z","step":"session_dropped","actor":28}`

- R2.2.5 operator: `{"at":"2026-11-06T09:24:37.465Z","step":"session_minted","actor":50,"ttlMinutes":30}`

- R2.2.5 operator: `{"at":"2026-11-06T09:24:38.294Z","step":"session_verified","actor":50,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:24:39.022Z","step":"session_minted","actor":28,"ttlMinutes":30}`

- R2.2.5 operator: `{"at":"2026-11-06T09:24:39.458Z","step":"session_verified","actor":28,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:24:39.458Z","step":"reuse_completed_policy_proof","restored":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:24:40.515Z","step":"share_capability","verseId":293,"http":200,"canShare":false,"canCreateRooms":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:24:41.337Z","step":"share_capability","verseId":1,"http":200,"canShare":true,"canCreateRooms":false}`

- R2.2.5 operator: `{"at":"2026-11-06T09:24:41.690Z","step":"aesthetic_room_refused","http":409,"code":"aesthetic_room_creation_disabled"}`

- R2.2.5 operator: `{"at":"2026-11-06T09:24:43.521Z","step":"call_history_read","http":200,"available":true,"count":2}`

- R2.2.5 operator: `{"at":"2026-11-06T09:24:44.013Z","step":"call_state_read","http":200,"status":"ended","replayAllowed":false}`

- R2.2.5 operator: `{"at":"2026-11-06T09:24:44.588Z","step":"call_state_nonparticipant_denied","http":403,"code":"call_not_allowed"}`

- R2.2.5 operator: `{"at":"2026-11-06T09:24:49.070Z","step":"public_post_real_preview","postId":1417,"cardHttp":200,"imageHttp":200,"type":"image/jpeg","real":true,"sha256":"fad75a7fdc12702d63baf9d93efdd8934a8da3c0ac2fa56fd206b842fd8605b1"}`

- R2.2.5 operator: `{"at":"2026-11-06T09:24:49.977Z","step":"crawler_does_not_share","before":0,"after":0}`

- R2.2.5 operator: `{"at":"2026-11-06T09:24:50.148Z","step":"human_link_destination","http":302,"correct":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:24:50.149Z","step":"policy_calls_links_PASS"}`

- R2.2.5 operator: `{"at":"2026-11-06T09:24:50.771Z","step":"session_dropped","actor":50}`

- R2.2.5 operator: `{"at":"2026-11-06T09:24:51.355Z","step":"session_dropped","actor":28}`

- R2.2.5 operator: `{"at":"2026-11-06T09:25:03.444Z","step":"session_minted","actor":28,"ttlMinutes":30}`

- R2.2.5 operator: `{"at":"2026-11-06T09:25:04.137Z","step":"session_verified","actor":28,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:25:04.627Z","step":"giphy_picker_search","http":200,"provider":"giphy","count":5}`

- R2.2.5 operator: `{"at":"2026-11-06T09:25:05.083Z","step":"giphy_preview_available","option":0,"providerId":"tIeCLkB8geYtW","title":"Shaun The Sheep Movie Ok GIF"}`

- R2.2.5 operator: `{"at":"2026-11-06T09:25:05.301Z","step":"giphy_preview_available","option":1,"providerId":"BYoRqTmcgzHcL9TCy1","title":"Baby Thank You GIF"}`

- R2.2.5 operator: `{"at":"2026-11-06T09:25:05.536Z","step":"giphy_preview_available","option":2,"providerId":"3o7abKhOpu0NwenH3O","title":"Nickelodeon Yes GIF by SpongeBob SquarePants"}`

- R2.2.5 operator: `{"at":"2026-11-06T09:25:05.799Z","step":"giphy_preview_available","option":3,"providerId":"JwjBy94VzDd6","title":"No Problem Yes GIF by Vevo"}`

- R2.2.5 operator: `{"at":"2026-11-06T09:25:05.847Z","step":"giphy_preview_available","option":4,"providerId":"PbgMIxLxvGnoeXAJBZ","title":"Wink Yes GIF by Smiley"}`

- R2.2.5 operator: `{"at":"2026-11-06T09:25:06.452Z","step":"session_dropped","actor":28}`

- R2.2.5 operator: `{"at":"2026-11-06T09:26:04.392Z","step":"giphy_selected","provider":"giphy","providerId":"tIeCLkB8geYtW","visualReview":"benign thumbs-up"}`

- R2.2.5 operator: `{"at":"2026-11-06T09:26:05.197Z","step":"session_minted","actor":28,"ttlMinutes":30}`

- R2.2.5 operator: `{"at":"2026-11-06T09:26:05.943Z","step":"session_verified","actor":28,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:26:06.673Z","step":"session_minted","actor":30,"ttlMinutes":30}`

- R2.2.5 operator: `{"at":"2026-11-06T09:26:07.124Z","step":"session_verified","actor":30,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:26:07.126Z","step":"gif_send_attempt","actor":28,"recipient":30,"threadId":2,"operationId":"239394f2-bb5c-4598-a909-81173e925ec3"}`

- R2.2.5 operator: `{"at":"2026-11-06T09:26:08.324Z","step":"gif_sent","http":400,"messageId":null,"elapsedMs":1198,"visible":false,"textMatches":false,"attachmentCount":0,"code":"external_media_unverified"}`

- R2.2.5 operator: `{"at":"2026-11-06T09:26:08.325Z","step":"ERROR","code":null,"message":"GIF send not immediately delivered; no resend"}`

- R2.2.5 operator: `{"at":"2026-11-06T09:26:08.933Z","step":"session_dropped","actor":28}`

- R2.2.5 operator: `{"at":"2026-11-06T09:26:09.547Z","step":"session_dropped","actor":30}`

- R2.2.5 operator: `{"at":"2026-11-06T09:28:13.443Z","step":"session_minted","actor":28,"ttlMinutes":30}`

- R2.2.5 operator: `{"at":"2026-11-06T09:28:14.411Z","step":"session_verified","actor":28,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:28:14.830Z","step":"gif_read_only_path_diagnosis","http":200,"provider":"giphy","idMatches":true,"selectedHost":"media0.giphy.com","resolvedHost":"media0.giphy.com","exactPathMatches":false,"sameProviderIdResourceSuffix":true,"selectedPathHasTrackingPrefix":true,"resolvedPathHasTrackingPrefix":true,"selectedPathSha256":"a96d90b2804a732cf79597f830effcb1d13c3c4e49f64a3e37a93c76fc378033","resolvedPathSha256":"7a5adca418a6604755912fc0cdcdf722c066825b2bf171f87f39fdc5b335d322"}`

- R2.2.5 operator: `{"at":"2026-11-06T09:28:15.851Z","step":"gif_no_committed_message","count":0}`

- R2.2.5 operator: `{"at":"2026-11-06T09:28:16.494Z","step":"session_dropped","actor":28}`

- R2.2.5 operator: `{"at":"2026-11-06T09:41:03.610Z","step":"session_minted","actor":28,"ttlMinutes":30}`

- R2.2.5 operator: `{"at":"2026-11-06T09:41:04.527Z","step":"session_verified","actor":28,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:41:04.995Z","step":"gif_prefix_fixture_capture","http":200,"idMatches":true,"searchTracking":{"segment":"v1.<base64url provider metadata>","fieldNames":["cid","ep","ct"],"endpoint":"v1_gifs_search","contentType":"g"},"byIdTracking":{"segment":"v1.<base64url provider metadata>","fieldNames":["cid","ep","ct"],"endpoint":"v1_gifs_gifId","contentType":"g"},"pathDiffers":true}`

- R2.2.5 operator: `{"at":"2026-11-06T09:41:05.629Z","step":"session_dropped","actor":28}`

- R2.2.5 operator: `{"at":"2026-11-06T10:32:23.418Z","step":"session_minted","actor":28,"ttlMinutes":30}`

- R2.2.5 operator: `{"at":"2026-11-06T10:32:24.043Z","step":"session_verified","actor":28,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.5 operator: `{"at":"2026-11-06T10:32:24.754Z","step":"session_minted","actor":30,"ttlMinutes":30}`

- R2.2.5 operator: `{"at":"2026-11-06T10:32:25.237Z","step":"session_verified","actor":30,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.5 operator: `{"at":"2026-11-06T10:32:25.239Z","step":"gif_send_attempt","actor":28,"recipient":30,"threadId":2,"operationId":"255efc9b-d452-41e6-a574-4753e138b7e8"}`

- R2.2.5 operator: `{"at":"2026-11-06T10:32:31.744Z","step":"gif_sent","http":201,"messageId":"355","elapsedMs":6504,"visible":true,"textMatches":true,"attachmentCount":1,"code":null}`

- R2.2.5 operator: `{"at":"2026-11-06T10:32:32.921Z","step":"gif_recipient_confirmed","actor":30,"http":200,"messageId":"355","visible":true,"textMatches":true,"attachmentCount":1}`

- R2.2.5 operator: `{"at":"2026-11-06T10:32:33.994Z","step":"gif_l1_and_release","messageId":"355","identity":{"role":"postgres","readonly":"on"},"admissions":[{"state":"released","assessment_absent":true,"provider_only":true,"object_count":1}],"originalL1":[{"count":1}],"objects":[{"id":"bcb21192-6472-45d3-b977-5a0d35b73343","key_fingerprint":"2d50a9ecf382c9fafe50051110e12ee3"}]}`

- R2.2.5 operator: `{"at":"2026-11-06T10:32:34.752Z","step":"gif_unsent","messageId":"355","http":200,"deleted":true}`

- R2.2.5 operator: `{"at":"2026-11-06T10:32:35.910Z","step":"gif_unsend_recipient_checked","messageId":"355","http":200,"contentAbsent":true}`

- R2.2.5 operator: `{"at":"2026-11-06T10:32:36.258Z","step":"gif_bytes_after_unsend","mediaId":"bcb21192-6472-45d3-b977-5a0d35b73343","http":404}`

- R2.2.5 operator: `{"at":"2026-11-06T10:32:37.432Z","step":"gif_reversal_verified","messageId":"355","identity":{"role":"postgres","readonly":"on"},"messages":[{"count":0}],"storage":[{"count":0}],"registry":[{"retained_metadata":1}]}`

- R2.2.5 operator: `{"at":"2026-11-06T10:32:38.046Z","step":"session_dropped","actor":28}`

- R2.2.5 operator: `{"at":"2026-11-06T10:32:38.650Z","step":"session_dropped","actor":30}`


## Release 2.2.6 operator smoke (7 Nov 2026 UTC, owner grant step 5)

Owner-controlled fixtures only: account 50 (generated 96x96 PNG in its existing Verse 293 / room 164 / channel 225, deleted after; read-only incoming-call reads), account 28 (read-only incoming-call and call-history reads on its existing owner thread 2), accounts 28 and 30 (read-only refusal checks on the fixture image) and unauthenticated requests. Fresh transient sessions through R2.2.6 `e2eSession.mjs`, each dropped after. No call placed, joined, answered or hung up; no Cloudflare notice or report submitted; no membership changed. Action/reversal detail: `evidence/release-2-2-6-application/smoke/ledger.jsonl`.

- R2.2.6 operator: `{"at":"2026-11-07T23:30:38.208Z","step":"call_prerequisite","liveRingingV2":0,"sessions":13,"events":39}`

- R2.2.6 operator: `{"at":"2026-11-07T23:30:38.949Z","step":"session_minted","account":50,"ttlMinutes":30}`

- R2.2.6 operator: `{"at":"2026-11-07T23:30:39.664Z","step":"session_verified","account":50,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.6 operator: `{"at":"2026-11-07T23:30:40.397Z","step":"session_minted","account":28,"ttlMinutes":30}`

- R2.2.6 operator: `{"at":"2026-11-07T23:30:40.867Z","step":"session_verified","account":28,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.6 operator: `{"at":"2026-11-07T23:30:41.280Z","step":"calls_incoming_read","account":50,"http":200,"available":true,"calls":0}`

- R2.2.6 operator: `{"at":"2026-11-07T23:30:41.790Z","step":"calls_incoming_read","account":28,"http":200,"available":true,"calls":0}`

- R2.2.6 operator: `{"at":"2026-11-07T23:30:41.979Z","step":"calls_incoming_unauthenticated","http":401}`

- R2.2.6 operator: `{"at":"2026-11-07T23:30:43.702Z","step":"call_history_read","account":28,"threadId":2,"http":200,"available":true,"count":8}`

- R2.2.6 operator: `{"at":"2026-11-07T23:30:44.834Z","step":"call_postcondition","liveRingingV2":0,"sessions":13,"events":39,"unchanged":true}`

- R2.2.6 operator: `{"at":"2026-11-07T23:30:45.434Z","step":"session_dropped","account":50}`

- R2.2.6 operator: `{"at":"2026-11-07T23:30:46.046Z","step":"session_dropped","account":28}`

- R2.2.6 operator: `{"at":"2026-11-07T23:30:54.188Z","step":"session_minted","account":50,"ttlMinutes":30}`

- R2.2.6 operator: `{"at":"2026-11-07T23:30:55.014Z","step":"session_verified","account":50,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.6 operator: `{"at":"2026-11-07T23:30:56.511Z","step":"image_stage","operationId":"5e5c1f97-74d1-480f-9ad1-f8ee36d16bdd","sha256":"24e22d28583eb44461179f47530f0b0087d6120c9a3ccf6aa5536942ed400010","http":201,"state":"stored","elapsedMs":1475,"code":null}`

- R2.2.6 operator: `{"at":"2026-11-07T23:30:57.006Z","step":"image_stored_stage_confirmed","operationId":"5e5c1f97-74d1-480f-9ad1-f8ee36d16bdd","http":200,"state":"stored"}`

- R2.2.6 operator: `{"at":"2026-11-07T23:30:58.084Z","step":"image_send","http":200,"messageId":"be71ac5f-7e48-47af-823b-a42e287d8485","code":null}`

- R2.2.6 operator: `{"at":"2026-11-07T23:30:59.264Z","step":"image_admission","messageId":"be71ac5f-7e48-47af-823b-a42e287d8485","moderation":[{"visibility_state":"soft_hidden"}],"admissions":[{"id":"13a7f437-385f-4188-898e-dd26c5879269","state":"checking"}]}`

- R2.2.6 operator: `{"at":"2026-11-07T23:31:04.479Z","step":"image_admission","messageId":"be71ac5f-7e48-47af-823b-a42e287d8485","moderation":[{"visibility_state":"visible"}],"admissions":[{"id":"13a7f437-385f-4188-898e-dd26c5879269","state":"released"}]}`

- R2.2.6 operator: `{"at":"2026-11-07T23:31:06.554Z","step":"image_known_content_clearance","rows":1,"matchers":"v1:arachnid_shield","arachnid":true,"photodna":false}`

- R2.2.6 operator: `{"at":"2026-11-07T23:31:06.554Z","step":"image_fixture_ready","messageId":"be71ac5f-7e48-47af-823b-a42e287d8485","mediaId":"76b7ad93-b160-4372-bbb3-ee567af6c6d7","roomId":164,"channelId":225}`

- R2.2.6 operator: `{"at":"2026-11-07T23:31:07.143Z","step":"session_dropped","account":50}`

- R2.2.6 operator: `{"at":"2026-11-07T23:31:17.808Z","step":"session_minted","account":50,"ttlMinutes":30}`

- R2.2.6 operator: `{"at":"2026-11-07T23:31:18.476Z","step":"session_verified","account":50,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.6 operator: `{"at":"2026-11-07T23:31:19.812Z","step":"session_minted","account":28,"ttlMinutes":30}`

- R2.2.6 operator: `{"at":"2026-11-07T23:31:20.242Z","step":"session_verified","account":28,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.6 operator: `{"at":"2026-11-07T23:31:21.399Z","step":"session_minted","account":30,"ttlMinutes":30}`

- R2.2.6 operator: `{"at":"2026-11-07T23:31:21.845Z","step":"session_verified","account":30,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.6 operator: `{"at":"2026-11-07T23:31:22.461Z","step":"image_delivery_and_audience","label":"after-deploy","messageId":"be71ac5f-7e48-47af-823b-a42e287d8485","mediaId":"76b7ad93-b160-4372-bbb3-ee567af6c6d7","runtime":[{"viewer":"50","allowed":true},{"viewer":"28","allowed":false},{"viewer":"30","allowed":false},{"viewer":null,"allowed":false}],"http":{"28":{"http":404,"image":false,"sha256":null,"dimensions":null,"pass":true},"30":{"http":404,"image":false,"sha256":null,"dimensions":null,"pass":true},"50":{"http":200,"image":true,"sha256":"ee4983449faa87241bce334fe195e1235e5569eba480d12bb319b6443486a312","dimensions":{"width":96,"height":96},"pass":true},"anonymous":{"http":404,"image":false,"sha256":null,"dimensions":null,"pass":true}},"pass":true}`

- R2.2.6 operator: `{"at":"2026-11-07T23:31:23.052Z","step":"session_dropped","account":50}`

- R2.2.6 operator: `{"at":"2026-11-07T23:31:23.669Z","step":"session_dropped","account":28}`

- R2.2.6 operator: `{"at":"2026-11-07T23:31:24.224Z","step":"session_dropped","account":30}`

- R2.2.6 operator: `{"at":"2026-11-07T23:31:25.180Z","step":"session_minted","account":50,"ttlMinutes":30}`

- R2.2.6 operator: `{"at":"2026-11-07T23:31:25.826Z","step":"session_verified","account":50,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.6 operator: `{"at":"2026-11-07T23:31:26.678Z","step":"image_delete","messageId":"be71ac5f-7e48-47af-823b-a42e287d8485","http":200,"deleted":true}`

- R2.2.6 operator: `{"at":"2026-11-07T23:31:28.122Z","step":"image_reversal_verified","messageId":"be71ac5f-7e48-47af-823b-a42e287d8485","mediaHttp":404,"messages":0,"objects":0}`

- R2.2.6 operator: `{"at":"2026-11-07T23:31:28.733Z","step":"session_dropped","account":50}`


## Release 2.2.7 operator smoke (8 Nov 2026 UTC, owner grant step 7)

Owner-controlled fixture only: account 28 (the proposal's "Account 30 (or 28)"; account 30 owns no plain Aesthetic Verse). One `[sweep-test]` post of 2 generated benign PNG squares to account 28's own existing plain Aesthetic Verse 140 (invite-only, fixture members only), with the composer's "Only me" visibility, deleted by its author after the stage-consumer check; read-only incoming-call and Verse Logs reads; unauthenticated reads. No call placed, no refusal provoked, no membership change. Fresh sessions through R2.2.7's `e2eSession.mjs`, dropped after. The 2.2.6 section above is carried verbatim from `64d4b3ea` (the 2.2.6 receipt commit), which is not an ancestor of R2.2.7.

- R2.2.7 operator: `{"at":"2026-11-08T21:51:11.667Z","step":"health","http":200,"status":"ok","deployedSha":"1813399ec330a78223034c69073ac228effcea32","workers":18,"nonOk":["essential.account_deletion"],"knownContent":"ready","photodna":{"enabled":false,"state":"off"},"arachnid":true}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:12.012Z","step":"legal_catalog","http":200,"current":{"terms":"terms:2026-03-12:0fd2e027afe65b6a","privacy":"privacy:2026-09-05:067c5d437baa43d7"},"upcoming":{"terms":"terms:2026-11-07.r10:061447ce159b0e4f","privacy":"privacy:2026-11-07.r10:d9d31006a4682a3d","effectiveDate":"2026-12-02"},"activationAllowed":null}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:13.102Z","step":"call_prerequisite","liveRingingV2":0,"sessions":18,"events":58}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:13.867Z","step":"session_minted","account":28,"ttlMinutes":30}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:14.372Z","step":"session_verified","account":28,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:14.864Z","step":"calls_incoming_read","account":28,"http":200,"available":true,"calls":0}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:15.092Z","step":"calls_incoming_unauthenticated","http":401}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:16.147Z","step":"call_postcondition","liveRingingV2":0,"sessions":18,"events":58,"unchanged":true}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:16.598Z","step":"verse_logs_post_outcomes","account":28,"verseId":140,"http":200,"available":true,"entries":0,"code":null}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:17.217Z","step":"session_dropped","account":28}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:27.673Z","step":"session_minted","account":28,"ttlMinutes":30}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:28.324Z","step":"session_verified","account":28,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:29.837Z","step":"post_stage","operationId":"190528a6-01fb-4d8a-8ff7-2a26323f45d8","slot":0,"sha256":"f35f4c2c03d896576ed4c728835a55779c42c4dfd3710dd22746c19908632a65","http":201,"contract":"composer-stage-2026-11-01.3","state":"stored","code":null,"elapsedMs":1461}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:30.381Z","step":"post_stage_status_before_create","operationId":"190528a6-01fb-4d8a-8ff7-2a26323f45d8","slot":0,"http":200,"contract":"composer-stage-2026-11-01.3","state":"stored","consumer":{"state":"none"}}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:31.518Z","step":"post_stage","operationId":"190528a6-01fb-4d8a-8ff7-2a26323f45d8","slot":1,"sha256":"e8a624f27817308ec6edbc10078904a42b606b08b1363d3c3f66471f0f487eb6","http":201,"contract":"composer-stage-2026-11-01.3","state":"stored","code":null,"elapsedMs":1136}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:32.062Z","step":"post_stage_status_before_create","operationId":"190528a6-01fb-4d8a-8ff7-2a26323f45d8","slot":1,"http":200,"contract":"composer-stage-2026-11-01.3","state":"stored","consumer":{"state":"none"}}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:32.844Z","step":"post_create","operationId":"190528a6-01fb-4d8a-8ff7-2a26323f45d8","http":200,"postId":3523,"ok":true,"responseMedia":2,"code":null,"elapsedMs":781}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:34.038Z","step":"post_row","postId":3523,"rows":1,"verseId":"140","author":28,"visibility":"private","media":2}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:34.608Z","step":"post_stage_status_after_create","operationId":"190528a6-01fb-4d8a-8ff7-2a26323f45d8","slot":null,"http":200,"contract":"composer-stage-2026-11-01.3","state":"published","consumer":{"state":"post","post":{"id":"3523","state":"posted"}}}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:35.165Z","step":"post_stage_status_after_create","operationId":"190528a6-01fb-4d8a-8ff7-2a26323f45d8","slot":null,"http":200,"contract":"composer-stage-2026-11-01.3","state":"published","consumer":{"state":"post","post":{"id":"3523","state":"posted"}}}`

- R2.2.7 operator: `{"at":"2026-11-08T21:51:36.419Z","step":"post_admission","postId":3523,"moderation":[{"visibility_state":"visible","decision_state":"clean"}],"admissions":[]}`

- R2.2.7 operator: `{"at":"2026-11-08T21:52:37.585Z","step":"post_fixture_ready","postId":3523,"operationId":"190528a6-01fb-4d8a-8ff7-2a26323f45d8","outcomeLogEntries":[]}`

- R2.2.7 operator: `{"at":"2026-11-08T21:52:38.169Z","step":"session_dropped","account":28}`

- R2.2.7 operator: `{"at":"2026-11-08T21:52:47.482Z","step":"session_minted","account":28,"ttlMinutes":30}`

- R2.2.7 operator: `{"at":"2026-11-08T21:52:48.209Z","step":"session_verified","account":28,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.7 operator: `{"at":"2026-11-08T21:52:48.956Z","step":"post_delete","postId":3523,"http":200,"ok":true,"code":null}`

- R2.2.7 operator: `{"at":"2026-11-08T21:52:51.228Z","step":"post_reversal_verified","postId":3523,"postRows":0,"stageStatus":[{"slot":null,"http":200,"state":"published","consumer":{"state":"post","post":{"id":"3523","state":"unavailable"}}},{"slot":null,"http":200,"state":"published","consumer":{"state":"post","post":{"id":"3523","state":"unavailable"}}}],"outcomeLogEntries":[]}`

- R2.2.7 operator: `{"at":"2026-11-08T21:52:51.822Z","step":"session_dropped","account":28}`

## Release 2.2.8 operator smoke (9 Nov 2026 UTC, owner grant step 6)

Owner-controlled fixture account 30 on existing @rora Pexels posts in the Aesthetic Verse; every action reversed. No username recorded (the official account is its id). Machine lines from `evidence/release-2-2-8-application/smoke/ledger.jsonl`.

- R2.2.8 operator: `{"at":"2026-11-09T04:15:01.050Z","step":"health","http":200,"status":"ok","deployedSha":"dd94c0f1dc834523c0decbea4075178ecac20318","workers":18,"nonOk":["essential.account_deletion"],"knownContent":"ready","photodna":{"enabled":false,"state":"off"}}`

- R2.2.8 operator: `{"at":"2026-11-09T04:15:01.366Z","step":"legal_catalog","http":200,"current":{"terms":"terms:2026-03-12:0fd2e027afe65b6a","privacy":"privacy:2026-09-05:067c5d437baa43d7"},"upcoming":{"terms":"terms:2026-11-07.r10:061447ce159b0e4f","privacy":"privacy:2026-11-07.r10:d9d31006a4682a3d","effectiveDate":"2026-12-02"},"activationAllowed":null}`

- R2.2.8 operator: `{"at":"2026-11-09T04:15:01.541Z","step":"feed_unauthenticated","http":401}`

- R2.2.8 operator: `{"at":"2026-11-09T04:15:02.382Z","step":"session_minted","account":30,"ttlMinutes":30}`

- R2.2.8 operator: `{"at":"2026-11-09T04:15:02.831Z","step":"session_verified","account":30,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.8 operator: `{"at":"2026-11-09T04:15:06.012Z","step":"feed","account":30,"items":144,"pages":[{"http":200,"items":48,"nextCursor":true},{"http":200,"items":48,"nextCursor":true},{"http":200,"items":48,"nextCursor":true}],"officialItems":144,"officialWithCuration":144,"officialPexels":144,"officialCreatorLink":144,"officialLicenseLink":144,"officialLabel":144,"officialSeedIdMatches":144,"officialTopLevelSeedFields":0,"nonOfficialWithCuration":0,"seedIds":0,"duplicateIds":1,"duplicateCovers":1,"duplicateSeedAssetIds":1}`

- R2.2.8 operator: `{"at":"2026-11-09T04:15:06.013Z","step":"ERROR","code":null,"message":"feed identity check failed"}`

- R2.2.8 operator: `{"at":"2026-11-09T04:15:06.676Z","step":"session_dropped","account":30}`

- R2.2.8 operator: `{"at":"2026-11-09T04:15:39.339Z","step":"diagnose_session_minted","account":30,"ttlMinutes":15}`

- R2.2.8 operator: `{"at":"2026-11-09T04:15:42.391Z","step":"feed_diagnose","run":0,"pages":[48,48,48],"withinPageRepeats":[{"ids":0,"covers":0,"seeds":0},{"ids":0,"covers":0,"seeds":0},{"ids":0,"covers":0,"seeds":0}],"repeatedAcrossPages":[{"postId":"3349","at":[{"page":1,"position":47},{"page":2,"position":0}]}],"distinctPostsSharingCover":0,"distinctPostsSharingSeed":0}`

- R2.2.8 operator: `{"at":"2026-11-09T04:15:45.314Z","step":"feed_diagnose","run":1,"pages":[48,48,48],"withinPageRepeats":[{"ids":0,"covers":0,"seeds":0},{"ids":0,"covers":0,"seeds":0},{"ids":0,"covers":0,"seeds":0}],"repeatedAcrossPages":[{"postId":"3349","at":[{"page":1,"position":47},{"page":2,"position":0}]}],"distinctPostsSharingCover":0,"distinctPostsSharingSeed":0}`

- R2.2.8 operator: `{"at":"2026-11-09T04:15:45.908Z","step":"diagnose_session_dropped","account":30}`

- R2.2.8 operator: `{"at":"2026-11-09T04:16:51.082Z","step":"health","http":200,"status":"ok","deployedSha":"dd94c0f1dc834523c0decbea4075178ecac20318","workers":18,"nonOk":["essential.account_deletion"],"knownContent":"ready","photodna":{"enabled":false,"state":"off"}}`

- R2.2.8 operator: `{"at":"2026-11-09T04:16:51.442Z","step":"legal_catalog","http":200,"current":{"terms":"terms:2026-03-12:0fd2e027afe65b6a","privacy":"privacy:2026-09-05:067c5d437baa43d7"},"upcoming":{"terms":"terms:2026-11-07.r10:061447ce159b0e4f","privacy":"privacy:2026-11-07.r10:d9d31006a4682a3d","effectiveDate":"2026-12-02"},"activationAllowed":null}`

- R2.2.8 operator: `{"at":"2026-11-09T04:16:51.614Z","step":"feed_unauthenticated","http":401}`

- R2.2.8 operator: `{"at":"2026-11-09T04:16:52.461Z","step":"session_minted","account":30,"ttlMinutes":30}`

- R2.2.8 operator: `{"at":"2026-11-09T04:16:52.907Z","step":"session_verified","account":30,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.8 operator: `{"at":"2026-11-09T04:16:55.098Z","step":"feed","account":30,"itemsServed":144,"distinctPosts":143,"boundaryRepeats":1,"withinPageRepeats":0,"pages":[{"http":200,"items":48,"nextCursor":true},{"http":200,"items":48,"nextCursor":true},{"http":200,"items":48,"nextCursor":true}],"officialItems":143,"officialWithCuration":143,"officialPexels":143,"officialCreatorLink":143,"officialLicenseLink":143,"officialLabel":143,"officialSeedIdMatches":143,"officialTopLevelSeedFields":0,"nonOfficialWithCuration":0,"seedIds":0,"duplicateCovers":0,"duplicateSeedAssetIds":0}`

- R2.2.8 operator: `{"at":"2026-11-09T04:16:55.860Z","step":"target_focus","postId":3441,"http":200,"author":54,"likedByMe":false,"likeCount":1,"commentCount":0,"curation":{"contract":"seed_curation_v1","seedId":"seed:50700691-c6f5-48c9-a681-ae2a1c54db7c","seedAssetId":"50700691-c6f5-48c9-a681-ae2a1c54db7c","platform":"pexels","creatorUrl":true,"licenseUrl":true,"label":"Curated by Rora"}}`

- R2.2.8 operator: `{"at":"2026-11-09T04:16:58.881Z","step":"private_account_refusal_readonly","deployedSha":"dd94c0f1dc834523c0decbea4075178ecac20318","officialPrivatePersonas":0,"note":"778 gate test-proven at R (pexelsAsPosts228); no live private seed post exists"}`

- R2.2.8 operator: `{"at":"2026-11-09T04:16:58.883Z","step":"target_selected","postId":3441,"startLikeCount":1,"startCommentCount":0,"seedAssetId":"50700691-c6f5-48c9-a681-ae2a1c54db7c","officialActivityRows":0}`

- R2.2.8 operator: `{"at":"2026-11-09T04:16:59.501Z","step":"session_dropped","account":30}`

- R2.2.8 operator: `{"at":"2026-11-09T04:17:04.830Z","step":"session_minted","account":30,"ttlMinutes":30}`

- R2.2.8 operator: `{"at":"2026-11-09T04:17:05.576Z","step":"session_verified","account":30,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.8 operator: `{"at":"2026-11-09T04:17:07.767Z","step":"like","postId":3441,"http":404,"liked":null,"likeCount":null,"payloadLikeCount":null,"start":1}`

- R2.2.8 operator: `{"at":"2026-11-09T04:17:07.768Z","step":"ERROR","code":null,"message":"like failed"}`

- R2.2.8 operator: `{"at":"2026-11-09T04:17:08.409Z","step":"session_dropped","account":30}`

- R2.2.8 operator: `{"at":"2026-11-09T04:19:43.799Z","step":"authority_session_minted","account":30,"ttlMinutes":10}`

- R2.2.8 operator: `{"at":"2026-11-09T04:19:44.571Z","step":"authority_read","label":"official_target","postId":3441,"http":404,"error":"Post not found","comments":null}`

- R2.2.8 operator: `{"at":"2026-11-09T04:19:45.030Z","step":"authority_read","label":"other_member_public","postId":1417,"http":404,"error":"Post not found","comments":null}`

- R2.2.8 operator: `{"at":"2026-11-09T04:19:45.631Z","step":"authority_read","label":"own_control","postId":57,"http":200,"error":null,"comments":4}`

- R2.2.8 operator: `{"at":"2026-11-09T04:19:46.262Z","step":"authority_session_dropped","account":30}`

- R2.2.8 operator (owner classification, 9 Nov): health, legal, private-account check and feed PASS; like FAIL 404 (nothing written), a defect that predates this release (get_verse_post is author-only, the same in 2.2.7), tracked as PS-FUNC-API-501; comment and board save NOT RUN (same lookup). Every smoke action reversed or refused; residue 0.

## Release 2.2.9 operator smoke (9 Nov 2026 UTC, owner grant step 3)

Owner-controlled fixture account 30 on an existing @rora Pexels post in the Aesthetic Verse that it has not liked; every action reversed. No username recorded (the official account is its id). Machine lines from `evidence/release-2-2-9-application/smoke/ledger.jsonl`.

- R2.2.9 operator: `{"at":"2026-11-09T06:32:17.438Z","step":"health","http":200,"status":"ok","deployedSha":"4b679c6d2d87ff67f0890fc0ebfed2393c2fe747","workers":18,"nonOk":["essential.account_deletion"],"knownContent":"ready","photodna":{"enabled":false,"state":"off"}}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:17.892Z","step":"legal_catalog","http":200,"current":{"terms":"terms:2026-03-12:0fd2e027afe65b6a","privacy":"privacy:2026-09-05:067c5d437baa43d7"},"upcoming":{"terms":"terms:2026-11-07.r10:061447ce159b0e4f","privacy":"privacy:2026-11-07.r10:d9d31006a4682a3d","effectiveDate":"2026-12-02"},"activationAllowed":null}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:18.106Z","step":"feed_unauthenticated","http":401}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:18.930Z","step":"session_minted","account":30,"ttlMinutes":30}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:19.431Z","step":"session_verified","account":30,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:22.958Z","step":"feed","account":30,"itemsServed":144,"distinctPosts":143,"boundaryRepeats":1,"withinPageRepeats":0,"pages":[{"http":200,"items":48,"nextCursor":true},{"http":200,"items":48,"nextCursor":true},{"http":200,"items":48,"nextCursor":true}],"officialItems":143,"officialWithCuration":143,"officialPexels":143,"officialCreatorLink":143,"officialLicenseLink":143,"officialLabel":143,"officialSeedIdMatches":143,"officialTopLevelSeedFields":0,"nonOfficialWithCuration":0,"seedIds":0,"duplicateCovers":0,"duplicateSeedAssetIds":0}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:23.724Z","step":"target_focus","postId":3441,"http":200,"author":54,"likedByMe":false,"likeCount":1,"commentCount":0,"curation":{"contract":"seed_curation_v1","seedId":"seed:50700691-c6f5-48c9-a681-ae2a1c54db7c","seedAssetId":"50700691-c6f5-48c9-a681-ae2a1c54db7c","platform":"pexels","creatorUrl":true,"licenseUrl":true,"label":"Curated by Rora"}}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:26.516Z","step":"private_account_refusal_readonly","deployedSha":"4b679c6d2d87ff67f0890fc0ebfed2393c2fe747","officialPrivatePersonas":0,"note":"778 gate test-proven at R (pexelsAsPosts228); no live private seed post exists"}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:26.517Z","step":"target_selected","postId":3441,"startLikeCount":1,"startCommentCount":0,"seedAssetId":"50700691-c6f5-48c9-a681-ae2a1c54db7c","officialActivityRows":0}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:27.114Z","step":"session_dropped","account":30}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:30.020Z","step":"session_minted","account":30,"ttlMinutes":30}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:30.668Z","step":"session_verified","account":30,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:34.007Z","step":"like","postId":3441,"http":200,"liked":true,"likeCount":2,"payloadLikeCount":2,"start":1}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:36.340Z","step":"unlike","postId":3441,"http":200,"liked":false,"likeCount":1,"payloadLikeCount":1,"start":1}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:39.329Z","step":"like_reversal_verified","postId":3441,"likeRowsAfterLike":1,"likeRowsAfterUnlike":0,"officialActivityBefore":0,"officialActivityAfter":0,"likedByMe":false,"likeCount":1}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:39.980Z","step":"session_dropped","account":30}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:44.252Z","step":"session_minted","account":30,"ttlMinutes":30}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:44.930Z","step":"session_verified","account":30,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:48.158Z","step":"comment_create","postId":3441,"http":200,"commentId":164,"counts":{"likeCount":1,"commentCount":1},"code":null,"error":null}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:49.608Z","step":"comment_delete","postId":3441,"commentId":164,"http":200,"deleted":true,"commentCount":0}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:51.516Z","step":"comment_reversal_verified","commentId":164,"commentRows":0,"officialActivityBefore":0,"officialActivityAfter":0,"commentCountBackToStart":true}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:52.114Z","step":"session_dropped","account":30}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:55.972Z","step":"session_minted","account":30,"ttlMinutes":30}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:56.623Z","step":"session_verified","account":30,"csrf":200,"me":200,"identityMatches":true}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:57.342Z","step":"boards_list","http":200,"boards":0}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:58.251Z","step":"boards_owned_by_account","account":30,"verseType":"aesthetics","boards":0}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:58.804Z","step":"board_create","http":201,"boardId":"fcab35fb-76b7-4c19-ad77-a734b271e8b6","isPrivate":true,"error":null}`

- R2.2.9 operator: `{"at":"2026-11-09T06:33:00.188Z","step":"board_save","boardId":"fcab35fb-76b7-4c19-ad77-a734b271e8b6","postId":3441,"http":200,"ok":true,"added":true,"postSaveCount":1,"error":null}`

- R2.2.9 operator: `{"at":"2026-11-09T06:32:59.922Z","step":"board_unsave","boardId":"fcab35fb-76b7-4c19-ad77-a734b271e8b6","postId":3441,"http":200,"ok":true,"removed":true,"postSaveCount":0}`

- R2.2.9 operator: `{"at":"2026-11-09T06:33:00.521Z","step":"board_delete","boardId":"fcab35fb-76b7-4c19-ad77-a734b271e8b6","http":200,"ok":true}`

- R2.2.9 operator: `{"at":"2026-11-09T06:33:01.515Z","step":"board_reversal_verified","boardId":"fcab35fb-76b7-4c19-ad77-a734b271e8b6","itemRows":0,"boardRows":0,"boardCreatedBySmoke":true}`

- R2.2.9 operator: `{"at":"2026-11-09T06:33:02.142Z","step":"session_dropped","account":30}`
