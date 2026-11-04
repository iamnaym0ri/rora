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
