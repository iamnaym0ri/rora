# VERSE-B6S2 Stage 2 release proposal: BOUND TO R2 (`combined-source`, turn 43, 27 Oct 2026)

**Status: assembled and ready to run under the owner's written grant. Nothing is deployed or applied.** The migrations, E1, the API deploy and item 14 run only in the owner's direct session under that grant (#134; owner item 18: the grant is given in advance). No agent applies SQL, deploys or changes an environment variable through the relay.

**The exact source:** `server/verse-b6-s2-r` = R2. The commit is the head of that branch named in the `combined-source` handoff: the turn-43 docs commit on top of merge head `81e8ec3b107e630630a79bca9396bfb703047513`. That docs commit adds only `docs/`.

| Input | Commit | Relay evidence |
|---|---|---|
| Base: R (live, installed) | `9a2ca7cc1890aaa3a961c2932b2cdf8efa1375bc` | Stage 1 batch-verified; `/health` `deployedSha` = R today (§12) |
| Reviewed client candidate | `c0d3fcfe87218dab71cf06289ac8adc9772bcf5c` (product `e4666d7c`) | android #1006; iMac client-review **pass** #1010 |
| Server-source, declared complete | `5f938b1e404fe4aa74aef1602b747cb0bb70eb19` (code `625ad32b`) | server-complete #982; iMac server-review **pass** #983. An ancestor of the candidate: merged with it |
| iOS source, declared complete | `95ae9d7773d0976f60ff0b2d3794b7c57fe8d3be` (native `3c19c167` = R) | ios-complete #1001; server ios-review **pass** #1000 |

The later branch commits (iOS `cda00e14`/`408f830f`, server `bc19b725`/`3f01cede`/`5f452a8b`) are docs only. They are not merged as inputs; R2's docs commit carries the server's own context, index and ios-review report. Every hash below was re-read at R2 (§12).

## 0. Owner release decisions (#134, 26 Oct 2026)

The owner's words: "for 1, implement the fix ... at release, implement the changes u listed as well such as the grant and the migrartion work, etc". **Nothing below runs before CP-10.** It runs at release, in the owner's direct session, under the owner's written grant. Acceptance (B6-2.14) stays the owner's.

| # | Decision | Where it applies |
|---|---|---|
| D1 | **Migrations #1–#4 are applied in order** (#1, #2, #3, #4), all before the API. #2 and #4 must precede it. #3 uses the note-text policy as proposed: the owner's note text about a purged member is erased, not kept anonymised | §2 |
| D2 | **S2-DEL-02 ships as is, together with #3.** The pending deletion requests are not reviewed first, so the purges due since 19 Oct run under the complete policy (the manifest fix and #3's erasure together) | §4 |
| D3 | **Item 14: the panel refresh runs after the API deploy.** First `plan` (read-only), then `apply --yes` (all-or-none) | §4, §6 step 10 |
| D4 | **Invite links are not revoked; they expire.** The log fix (SR-CE9-01) ships with the API | §4 |
| D5 | **E1 stays the operator's step.** It is listed here; no agent changes it | §3 |
| D6 | **Works 3485–3487:** the owner clears them in the moderator portal (held for human review, `cp-live-facts.md` W-1). No agent action | none |

## 1. What would change in production

| Area | Change since R `9a2ca7cc` | Redeploy? |
|---|---|---|
| **API** (`backend-logic/**`, `shared/**`) | **yes, the bytes differ from R `9a2ca7cc`:** R2's `backend-logic` tree `71a52870` (R: `0078060d`) is the server-complete source's. 49 backend source files, 55 test files and 103 `shared/` files differ from R; the five migrations hash as in §2 (re-read at R2). `rora-admin-portal`, `infra`, `scripts` and `supabase` equal R | **Railway API redeploy** |
| **Database** | **five** migrations (§2), all written and proven on disposable Postgres, **none applied** | applied in the owner's direct session |
| **Environment** | one operator step (E1, §3) | the operator's |
| **Website** | none planned. A Vercel deploy only if the owner wants the web client in this release | owner's choice |
| **Phones** | the reviewed client candidate, built from R2 by android and the iMac, installed in place | under `phones-available` |

## 2. Migrations (in this order)

| # | File (`backend-logic/scripts/sql/`) | sha256 (re-read at R2) | What | Sensitivity | Proof |
|---|---|---|---|---|---|
| 1 | `B6S2_2026-10-26_channel_hub_multi_attachment.sql` | `4c0c76cf5704bd20f598ea499d49d3e58fd6294773fc636bcb55f974a12fa777` | W-2: up to five attachments per Channel Hub message (C6-S2-W2) | widens two CHECKs on existing tables (DROP CONSTRAINT + ADD; no data dropped or rewritten); patches two SECURITY DEFINER functions by exact token; adds a nullable column + NULL-safe CHECK + pure helper; adds one function. Pre-approved | disposable PG 47/47, incl. the real admission/supersession/release chain |
| 2 | `B6S2_2026-10-26_verse_custom_role_identity.sql` | `f0b74f2b882cdaa1be906809c990f0021630a457d856c9d1b9dc53f2d3c82fc1` | Role removal and holder clears in one transaction; the assignment RPC refuses an undefined role (RL001); **an optional compare-and-set on the role list (`p_expected_roles`, SR-ROLES-CAS-01, amended 26 Oct before any application)** | **auth semantics: owner-decided (#134 D1): apply.** Token-patches `mutate_self_verse_membership_v1`; one new SECURITY DEFINER function, `service_role` only. No backfill. Drops only this file's own draft 4-argument overload if a draft was applied (never in production) | disposable PG 22/22; route level R1–R8 |
| 3 | `B6S2_2026-10-26_account_purge_verse_member_records.sql` | `e2fd9245064ce7e200031b2dfcefd51608fdfc60674b52542ca8f717608ddd9d` | S2-DEL-01: when a member's account is purged, a Verse's history keeps the events about them but loses their ids and the owner's note text | **account-deletion semantics: owner-decided (#134 D1/D2): apply with S2-DEL-02.** Token-patches `purge_account_database_v2` (one statement). **Policy (owner-accepted as proposed):** the note text is erased, not kept anonymised. No backfill: members already purged are not revisited | disposable PG 10/10 (D2–D4) |
| 4 | `B6S2_2026-10-26_moderation_report_decision.sql` | `feaa1fa994f119a6e8d9a94e3a9152941741d222b49d74b3fef5deaec4208991` | SR-EE2-02 (iMac #851): a report decision and its history row in one transaction (`decide_verse_moderation_report_v1`) | additive: one new SECURITY INVOKER function, EXECUTE `service_role` only; no table, column, RLS or existing-grant change; no row rewrite or backfill. It writes moderation history as the API did, atomically. Pre-approved | disposable PG 11/11 with two connections (T1–T6), plus the panel-writes and resource proofs through it (62/62, 53/53) |
| 5 | `B6S2_2026-10-26_verse_resource_operation_identity.sql` | `7d5509f1cf731b889699e2fc8c42dcff963252581b44cce904e9074ea9b40aff` | CP05-RECOVERY-01: an operation key on resource creates, unique per creator (C6-S2-RES-OPS) | **low, additive:** three nullable columns (`client_operation_id`, `client_request_hash`, `client_requested_placement`; the third added in turn 27, before any application) and a partial unique index on `verse_resources`; no rewrite, no RLS/grant change. New in turn 26, after #134; pre-approved under the 25 Oct standing decision and listed here for the release grant | disposable PG, resource integrity P11 + P12 (74/74) |

Rollbacks:

| # | File | sha256 | What it undoes | Data preserved | When to run |
|---|---|---|---|---|---|
| 1r | `…channel_hub_multi_attachment.rollback.sql` | `69d4f820e05aa205aa63bb53df70d4d32078bb2372de7fc9dc594b328db3ca6e` | Restores the earlier ordinal CHECKs and the v1-only path | **Refuses while any multi-attachment row exists** (rolling back would orphan real messages); keeps the nullable column | only after the API is back on R, and only if no multi-attachment message was sent |
| 2r | `…verse_custom_role_identity.rollback.sql` | `efa74cbafbca9c59178f544b5923bc28ae16a98eba00bc31fa63a0c399df0306` | Restores the earlier RPC tokens; drops the removal function | Holders already cleared keep `custom_role_previous`; no role row is deleted | after the API is back on R |
| 3r | `…account_purge_verse_member_records.rollback.sql` | `043f8a55b0f43985ff0f311e3fd556c4d79bb067fc18facbb4e9c9e05da9324d` | Restores the earlier purge statement | Erasure already done stays done (not reversible, by design) | any time; the API doesn't depend on it |
| 4r | `…moderation_report_decision.rollback.sql` | `4ab007f467d1038e073728a0b9ad24c8cc5624d30b96b7ac9e4617bae6b566bd` | Drops the decision function | Decisions and their history rows stay | **only after the API is back on R** (the R2 API refuses decisions without it) |
| 5r | `…verse_resource_operation_identity.rollback.sql` | `ae7d54364fd288d7643fd936c3871ed12072d0aca682b78501d91181e5414e78` | Drops the index and the three columns | Every resource row stays; only operation keys, digests and requested placements are lost | **only after the API is back on R** (the R2 API needs the columns for keyed creates) |

**The data-preserving rollback is the API alone.** Every migration is additive or widening. The R API runs with all five in place: it calls none of the new functions, reads none of the new columns, and sends nothing the widened CHECKs or token-patched functions now refuse. So the first and usually only rollback step is the API (§9). A schema rollback is optional, runs after it, and never deletes a row.

**Order and why:**
- **Before the API:** #1, #2, #3, then #4, **in that order (owner #134 D1)**, then #5 (turn 26). **All five precede the API.** *(Corrected 26 Oct, iMac #805/#813, directive #127: the earlier claim that the API "works with or without" each migration, and the later "safe without each, only less capable", are withdrawn.)* If one were missing, the API would refuse rather than write wrongly, and the release would be incomplete:
  - without #1: a message with two or more attachments is refused (typed 503); single-attachment sends work;
  - without #2: **the owner can't remove a role that members hold** (`503 ROLE_REMOVAL_UNAVAILABLE`, nothing written); other role changes save;
  - without #3: the purge runs as today, and S2-DEL-01 stays open (notes and moderation records about a departing member are not erased);
  - without #5: **every resource upload is refused** `503 reliable_operation_unavailable` before any write. Today's shared client adds a UUID `Idempotency-Key` to every multipart request (since `6beda348`). Text and link creates without a key are unchanged;
  - without #4: **every Verse report decision is refused** (`503 {code:"MODERATION_DECISION_UNAVAILABLE"}`, nothing written; the panel says "Not saved"); the queue still reads and members can still file reports.
- **Then the API.**
- **Then W-2 enabling:** the client's `maxFiles` goes to 5 only after #1's live receipt.

**An API rollback does not undo a schema change.** Each migration has its own rollback, and none is needed to roll the API back.

**Owner-run checks after applying** (read-only; full lists in `stage2/server/migrations-stage2.md`):
- **#1:**
  - the CHECK definitions;
  - the column and the helper;
  - the patched tokens;
  - v2's grants;
  - the D-066 runtime read of `attachment_stage_ids`.
- **#2:**
  - the drift-guard tokens before applying;
  - after applying, `apply_verse_custom_roles_v1(bigint, bigint, jsonb, text[], jsonb)` is the only overload;
  - `custom_role_undefined` and `FOR SHARE` in the RPC;
  - the new function's grants;
  - the runtime-identity check.
- **#3:**
  - before applying, the live `purge_account_database_v2(bigint, uuid, jsonb, text)` holds `PERFORM finalize_deleted_owner_verses(uid);` exactly once;
  - after applying, `target_erased` appears once;
  - EXECUTE is still `service_role` only.
- **#4:**
  - before applying, the live `verse_moderation_actions` has the ten columns the function writes (the migration checks this and stops otherwise);
  - after applying, `decide_verse_moderation_report_v1` exists, is not SECURITY DEFINER, and EXECUTE is `service_role` only;
  - `service_role` still lacks DELETE on `verse_moderation_actions` (unchanged);
  - the runtime-identity check from the API's connection.
- **#5:** after applying, `verse_resources.client_operation_id` (uuid), `client_request_hash` (text) and `client_requested_placement` (jsonb) exist and are nullable; `verse_resources_client_operation_key` is a UNIQUE index with `WHERE (client_operation_id IS NOT NULL)`; the D-066 runtime read: `service_role` selects the three columns; RLS on `verse_resources` unchanged.

## 3. Operator steps (environment: the owner's)

| # | Step | Why |
|---|---|---|
| **E1** | **Remove `DISABLE_PLATFORM_TELEMETRY_WRITERS` from the Railway API service** before the API redeploy (the operator's step, #134 D5; no agent changes it). After the deploy, the start log says "Platform heartbeat armed", and `platform_heartbeats` gains a row within 5 minutes | The live API logged that both platform writers are disabled by it (22 Oct 17:10:43Z). No production heartbeat since 3 Sep; Health shows "287 of 287 missed" (S3, `cp-live-facts.md`) |
| E2 | After E1, re-check the heartbeat/probe read path: the live log showed "earliest-tick read failed" and "latest-observation read failed" | A second, separate issue, not diagnosed in the O16 read |
| E3 | Railway's own credential rotation (W-6) stays the owner's, separate from this release | Stage 1 owner action |

## 4. API code changes the owner should know about

- **S2-DEL-02 (account deletion, sensitive): fixes a live defect.**
  - The deletion manifest gains `verse_engagement_settings.updated_by → anonymise`.
  - **Since MAIN-B5 D8 (19 Oct) created that foreign key to `rora`, the purge's own unclassified-reference guard refuses every account purge.** Reproduced on a disposable database with the live guard text (D1).
  - The live `account_deletion` worker shows 109 failed of 2,352 runs on `/health`. That is consistent with this, but not confirmed: no production read was made.
  - After this release, purges due since 19 Oct will run. **Owner decision (#134 D2): release it as is, with no pre-review of the pending requests, together with #3,** so those purges run under the complete policy.
- **Custom roles:** a custom role holding `verse.resources.manage` can now create, edit and remove resources and import packs (S2-7). Before, it was shown as a manager and refused on every write. This widens no built-in role; it makes the owner's role definitions mean what they say.
- **Report decisions are atomic (S2-14, iMac #851; migration #4):** a decision and its history row commit together or not at all. A failed decision can no longer erase a later person's note, and a resend is acknowledged as "replayed" only after the first decision committed. Inherited from before Stage 2. A second decision on the same report now waits milliseconds for the first. **Needs #4 before the API.**
- **Channel access reads (S2-14):** a grant read that fails, a missing table included, answers "couldn't read" (503 or `channel_grants_available:false`), never "no grant".
- **Design images in the Command Panel (S2-13):** `GET /verses/:id/design/visuals` now answers the live hero, background and search images on the approved media path. It answered the stored storage-origin URL, so the panel's current-image previews pointed at private storage. No data changes; the stored values are untouched.
- **Channel creation checks its fields (SR-CHANNEL-KIND-01, turns 36 and 40):** an unknown channel `kind` or read/write/posting policy is refused with `400 CHANNEL_FIELD_INVALID` naming the field, before any write. Before, an unknown kind was stored as sent (a channel no client renders) and an unknown policy reached the database as a bare 500. Turn 40 (iMac #977): one resolver gives each field's effective value (snake key first, then its camel alias; an empty value means "not given"), so the value checked is exactly the value inserted.
- **Your uploads being checked (S2-26):** each held upload in the uploader's own list says where its check stands (`admission.state`: queued, not_queued, decided, withdrawn); additive.
- **Overview:** an archive or restore drops this replica's 45-second Overview snapshots.
- **Showcase:** the work's own author is told when its picture waits for review (`media_held`).
- **Deciding a report now needs review AND resolve** (S2-9, corrected in S2-11, iMac SR-EE2-01). A custom role with review only can still read the queue but can't decide; one with resolve only can do neither. Both could decide before (the first since always, the second under S2-9). The built-in moderator is unchanged. Live today: no Verse defines custom roles (S12), so no one loses an action they use.
- **Report decisions are conflict-safe** (S2-11, SR-EE2-02, an inherited race): a decision committed by someone else meanwhile is no longer overwritten. The later request gets `409 REVISION_CONFLICT` with the committed report.
- **The analytics summaries check `verse.analytics.view`** (S2-10, coordinator decision under O15). They used the moderation review gate. No built-in role changes: owner and mod still read, member and guest still don't. A custom role now reads analytics only if its analytics switch is on. Live today: no Verse defines custom roles (S12).
- **Invite tokens in error logs (SR-CE9-01), fixed in source.** The owner should know whether production logs may already hold tokens. Nothing in production was read to find out (directive #127). From the code history:
  - **21 Mar – 9 Sep 2026:** the request logger recorded each request's full path, so every invite preview, accept and token revoke put its token in the log, failed or not. The 9 Sep minimizer (`c326823e`) reduced the request log to the route template.
  - **11 Jan 2026 until this release:** a failing invite route (a database error on preview, accept or token revoke) logged the requested path, token included, as `route`.
  - **What that means now:** links made since 5 Apr expire at most 30 days after creation, so those tokens from the first window have expired. **Links made before 5 Apr followed earlier expiry code that hasn't been traced: whether any is still live is unverified** (iMac #832). Tokens under the second window are live only if the link was made in the last 30 days and its route failed. Whether such lines exist, and how long Railway keeps them, is unverified. **Owner decision (#134 D4): links are not revoked; they expire, and the log fix ships with the API.** Railway's log retention is the operator's.

### Command Panel declarations on existing Verses (C6-S2-DECL / CP-04 S2-17; owner item 14): an owner decision

- **What ships with the API:** the compiler's catalog with the CP-04 declarations (Reader and Showcase invites in Members; Showcase moderation and its member report entry) and, since turn 29, the **CP-07 declarations** (C6-S2-DECL: Showcase wall identity, "Works, series and featured" and materials controls, owner O13; Channel Hub's Create room / Create channel name fields without `autoFocus`). The recipe hash is unchanged, so no Verse records drift.
- **New Verses** carry them from creation.
- **Existing Verses** keep serving their stored manifest (valid and revision-matched) until their next compile, which happens at their next owner configuration save. Until then those panels don't show the new controls. The HTTP endpoints already work for every recipe, and the client never bypasses a missing declaration.
- **The optional step (owner's call; it rewrites stored rows):** the existing script `backend-logic/scripts/refreshActiveCommandPanelManifests.mjs`.
  - `plan` is read-only and prints the counts per recipe.
  - `apply --yes` runs in one serializable transaction, all-or-none. It rewrites only `manifest.runtime.commandPanel` and `manifest.recipe.firstRunTasks` of active canonical Verses and bumps both projection-version stamps with compare-and-set. Any other difference aborts the run.
  - It refreshes **every** active canonical Verse's panel to the compiler of R2, not only Reader and Showcase. The `plan` output shows exactly which Verses change.
  - **Proof:**
    - `verseB6S2Cp04Declarations.contract` P2 shows that the CP-04 difference lies only inside those two paths, and that the script's patch is valid and equals a fresh compile.
    - `verseB6S2DeclarationDeltaCheck` P2 (turn 29) shows the same for the CP-07 difference on Showcase and Channel Hub.
    - The same refresh also carries the current Setup step labels (`firstRunTasks`) to existing Verses (LG-ALL-SETUP-01).
    - The script itself has run end to end on a disposable database (turn 32, `verseB6S2Item14RefreshPgProof` K1–K7, 9/9) against payloads stored by R's own projection. Its production run needs the production database, so it waits for the grant.
- **Order:** after the API deploy (the catalog must be live first). **Owner decision (#134 D3): run it,** `plan` first, then `apply --yes` (all-or-none; on any abort nothing is written, and the plan is re-read before a second attempt).

## 5. Old-client compatibility (checked before any dependent control is enabled)

Between the API deploy and every phone's update, devices still run older builds:
- the owner's phones until their in-place installs;
- every other user's phone until they update.

Each Stage 2 API change was checked against a client built at **R `9a2ca7cc`**.

| Change | An R-built client | Safe? |
|---|---|---|
| W-2: 0–5 attachments (#1) | Its `maxFiles` is 1, so it sends 0 or 1 in slot 0 → the **unchanged 12-argument v1 path** | yes. **Dependent control:** `maxFiles = 5` ships only in a client built after #1's live receipt (§6 step 11) |
| RES-OPS keys (#5) | The R client's axios already adds a UUID `Idempotency-Key` to every `FormData` request (`6beda348`, an ancestor of R). With #5, its uploads become keyed per form object: a resend of the same form replays, and a new form is a new upload. A `client-…` (non-UUID) key is ignored | yes, **with #5 applied before the API**. Without #5 every upload is a typed 503 (that is why #5 precedes the API) |
| Roles compare-and-set (#2, S2-19) | Sends no `expectedRolesRevision` → accepted, last-writer-wins as at R | yes |
| Report decisions (#4) | Its decisions go through the new function. A decision someone else committed answers `409 REVISION_CONFLICT`, which it shows as not saved | yes (truthful refusal, never a false success) |
| Managed images, narrowing (CP-03) | Managed rows are no longer listed. A narrowing attempt answers 409 | yes |
| Packs (O10) | Incompatible packs are not offered. Its "Library only" hint can lead to a `PACK_INCOMPATIBLE` refusal | yes (a refusal, worded generically by R) |
| Add-ons (S11) | Offered only where its panel hosts them; `409 SERVICE_NOT_OFFERED` otherwise | yes |
| Channel creation checks (SR-CHANNEL-KIND-01) | Its declared form offers only the four kinds and the policy values, so it is unaffected. An off-list value (never sent by its form) is now a 400 it shows as not saved, instead of a stored odd kind or a 500 | yes |
| Metrics: chat-space and Reader/Showcase "Posts" → `not_applicable` | The R client hides `not_applicable` cards (`commandPanelInsightsSection.jsx`, `commandPanelMetricGrid.js` at R) | yes |
| Additive fields (Health `summary`, `activity`, `setup_summary`, `pendingMine*`, operation reads, `VERSE_ALREADY_LEFT`, `changedScopes`) | Ignored | yes |
| Panel declarations after item 14 (CP-04, CP-07) | The commands they name exist in the R client (the Showcase wall commands were search-only). A declared control the client doesn't build is not rendered | yes |

**Conclusion:**
- No dependent control is enabled by this release except through its migration, and every migration precedes the API.
- W-2's five images stay off until #1's live receipt and a client built after it. **Checked at R2:** `channelHubAttachmentRelease.js` has `maxFiles: 1, receipt: null`, so the R2 phone build sends at most one attachment.

### 5b. The R2 client against the R API (if the API is rolled back after the installs)

Phones install only after deploy-verified, so they normally meet the R2 API. After an API rollback to the P0 target, though, an R2 phone talks to an R-era API. The R2 client then:
- **Setup:** no `setup_summary` → no "Continue setup" command and no invented number (contract N2, 8/8 at R2). Setup falls back to "The setup total is not available yet."
- **Your uploads:** no `admission` field → the label comes from `_moderation`, else "Check status unavailable", never "Not accepted" (S2-26 edge cases, turn 34).
- **Showcase statement:** reads `verse.manifest.builderSurface.tagline`, which R's compiler already emits. The STATEMENT-01 fix holds on R too.
- **Writes that need a migration or a new route** (multi-attachment, role removal, report decisions, keyed uploads): R's own behaviour, which R already serves to its own client. The R2 client reads typed refusals as "not saved", and 5xx or uncertain answers as "can't confirm", with no blind resend (C6-S2-RS).

**Not separately exercised:** a whole-panel run of the R2 client against an R API. A rollback is the owner's decision; if one is needed, the phone smoke list (§8) is repeated on it.

## 6. Runbook (at release, in the owner's direct session; stop at any failed check)

1. **P0, read-only:** `/health` `deployedSha` (expect R `9a2ca7cc`); the Railway deployment list; the rollback target. Today that is `9df352ba`, behind `5a09f517`; re-read it here. **Never `446995f5`, `79b56524` or `4d2327da`.**
2. **Bind:** confirm R2 = the `combined-source` commit (`git rev-parse origin/server/verse-b6-s2-r`). Its `backend-logic` tree is `71a52870` (the server-complete source's), and the five migration files hash to §2.
   - **Legal bindings:** R2 carries every binding by path: android's `rora-frontend/src/verseNav.jsx` → `6b64024e…` (the candidate's), and the server's `backend-logic/verseArch/verseService.js` → `20955d70…` and `verseModel.js` → `40ef8252…` (and every earlier Stage 2 re-bind). 349 bindings match the committed LF blobs. `node scripts/checkLegalRelease.mjs` on an LF checkout shows only the 4 inherited issues, with `activationAllowed=false` (checked at R2, §12).
3. **Owner's written grant** (#134 D1–D3) for the migrations in steps 4–8 and for item 14 in step 10. E1 (step 9) and the deploy (step 10) stay the operator's own actions.
4. **#1:** pre-check (drift-guard tokens), apply, then the owner-run checks (§2) and a receipt beside the ledger.
5. **#2:** the same.
6. **#3:** the same, with S2-DEL-02 in the API (#134 D2).
7. **#4:** the same, including the runtime-identity check.
8. **#5:** the same, including the D-066 runtime read of the three columns. **All five are now in place; none is skipped.**
9. **E1 (operator):** remove `DISABLE_PLATFORM_TELEMETRY_WRITERS` from the API service.
10. **API deploy:** Railway, by the guarded GitHub-sourced method, from R2. Then the deploy-verified checks (§7). **Then item 14 (#134 D3):** `refreshActiveCommandPanelManifests.mjs plan` (read-only; counts per recipe), then `apply --yes` (one serializable transaction, all-or-none). The applied count must equal the plan's; on any abort nothing is written, and the plan is re-read before a second attempt.
    - **Run** in the same direct session as steps 4–8, from `backend-logic/` at R2 (the script reads the backend's `DATABASE_URL` itself; no value is printed): `node scripts/refreshActiveCommandPanelManifests.mjs plan`, then `node scripts/refreshActiveCommandPanelManifests.mjs apply --yes`.
    - **Read the plan:** `targetCount` = the active canonical Verses; `refreshCount` = those whose panel or checklist changes; `byRecipe` per recipe. A second `plan` after the apply must show `refreshCount: 0`.
    - **On an abort** the script exits 1 and prints `{"mode","aborted":"<reason>"}` on stderr. A stamp mismatch (`canonical projection … stale` / `… disagree`) names a Verse whose projection is behind its config: stop, record the plan, and leave item 14 for a direct session. Nothing was written.
    - **Proven on a disposable database (turn 32, `verseB6S2Item14RefreshPgProof` 9/9):** the real script against stored payloads compiled by R's own projection:
      - `plan` writes nothing;
      - `apply` without `--yes` is refused;
      - `apply --yes` changes exactly the two paths, and both version stamps move together;
      - predefined and archived Verses are untouched;
      - it is idempotent;
      - a stored value outside the two paths is kept;
      - one bad stamp aborts the whole run with nothing written.
11. **Phones:** both build R2 and install in place under `phones-available` (§8). **W-2 enabling** (`maxFiles = 5`) is a later client step after #1's live receipt; it is not part of this release unless the owner says so.
12. **STANDBY** (§10).

## 7. Deploy-verified checks (`server-verify-deploy`, read-only)

| Check | Pass when |
|---|---|
| `/health` | `deployedSha` = R2; status ok |
| Railway | the live deployment is R2's, built by the guarded method; the start log has "Platform heartbeat armed" (E1) and no "writers are DISABLED" line |
| Heartbeat | the owner's read shows a `platform_heartbeats` row within 5 minutes of the start |
| **E2** | within one hour: no new "earliest-tick read failed" / "latest-observation read failed" lines, and an owner's Health read shows `summary.monitoring.state:"current"`. If the read-path lines persist, E2 stays open as a named issue; it does not fail the release |
| Migrations | the five receipts (§6 steps 4–8) exist with their checks |
| Item 14 | the `apply --yes` count (`changed`) equals the plan's `refreshCount`; `verification.stampMismatch` is 0; a second `plan` shows `refreshCount: 0` |

The authenticated checks are owner-run or read through the phones (§8). No agent uses a token.

## 8. Phone smoke list (both phones, in place, read-only on the real accounts)

After each in-place install, with the account preserved and **no save, send, invite, report, upload, join or role change**:
1. Main opens, and the signed-in account is unchanged; Feed and Verses load.
2. One Reader, one Showcase and one Channel Hub Verse open; Back returns to Main's origin.
3. Each Command Panel opens with the lit `>_`. Overview and Insights load:
   - Reader and Showcase show no "Posts", "Rooms" or "Channel requests" cards;
   - Hub shows "Channel requests waiting".
4. Health shows a monitoring state (after E1: "current").
5. Resources lists items, and the owner's own uploads section shows a state.
6. Members, Roles and Reports load for the owner.
7. On Hub, Content and identity opens **without** the keyboard.
8. On Showcase, the panel shows "Wall identity" and "Works, series and featured" (after item 14). The statement editor opens **showing the current statement** (CP09-IOS-STATEMENT-01), and Save stays disabled until it is edited. Close it without saving.
9. Setup (owner) shows a true remaining count, or no count when the server has none.
10. Exit Verse is last and works.

A failing smoke item becomes a `release-findings` entry for its owner. It is not fixed on the real account.

## 9. Rollback

- **API first:** the P0 target (today `9df352ba`). It runs with all five migrations in place (§2).
- **Schema (optional, after the API):** #5r and #4r only once the API is on R; #1r refuses while multi-attachment rows exist; #2r; #3r any time. Each refuses on drift.
- **An API rollback does not undo a schema or storage change.** Stage 2 makes no storage layout change: uploads still go to the same buckets, and the operation keys live in rows. Data written under R2 stays; rollback never deletes rows. Erasure done by a purge is not reversible.
- **Item 14:** the refreshed manifests stay valid for the R API. Checked in turn 32: Reader, Showcase and Channel Hub payloads compiled by the R2 catalog pass R `9a2ca7cc`'s own `validateCompiledPayload`, and every command they declare exists in the R client. Returning to the old declarations (the R build's refresh) is optional, not needed for safety. The refresh writes only `/manifest/runtime/commandPanel` and `/manifest/recipe/firstRunTasks`, and keeps every other stored value (K6), so an API rollback finds each Verse otherwise as it was.

## 10. Standby after the installs (owner, #135)

After deploy-verified and both install receipts:
- **nobody publishes `batch-verified` and nobody closes the batch**;
- the server writes the outcome report without that verdict;
- every role stays on standby, ready for new work, while the owner reviews the Command Panel.

Acceptance (B6-2.14) is the owner's alone.

## 11. Assembly (turn 43): how R2 was built

1. `server/verse-b6-s2-r` was created from R `9a2ca7cc`.
2. `1abc57af` (`--no-ff`) merges the reviewed client candidate `c0d3fcfe`. It already contains the server-source `5f938b1e`, so a separate server merge would be empty.
3. `81e8ec3b` (`--no-ff`) merges the iOS source `95ae9d77`, which changes only docs against R. Three add/add conflicts, all in android's proof tables, were resolved without dropping either side:
   - **cp05 and cp0607:** the candidate's version, which already holds every iOS-column cell of the iOS copy (53/53 and 74/74 rows checked);
   - **cp04:** the candidate's 40 rows and 11 columns, unchanged, plus the iMac's "iOS independent review" column (40/40 rows matched by setting), its column note and its iOS limits paragraph.

   `index.md` merged automatically, with both sections kept.
4. The turn-43 docs commit adds:
   - this proposal;
   - the evidence log;
   - the server's index section, context file and `ios-review-95ae9d77.md`.

No product file was edited.

## 12. Assembly checks at R2 (`stage2/evidence/s2-r2-turn43-assembly.txt`)

| Check | Result |
|---|---|
| **Trees** | `backend-logic` `71a52870` = the server-source's and the candidate's. `shared` `b3dabd61`, `shared/contracts` `03da7ca8` and `rora-frontend` `44784093` (`src` `48b4a8a6`) = the candidate's. `rora-frontend/ios` `3c19c167` and `android` `406850ec` = the candidate's, the iOS source's and R's. Admin portal, infra, scripts and supabase = R. **0 non-docs paths differ from the candidate**; every iOS docs path equals the iOS source except the four above |
| **Migrations** | the ten files hash exactly as in §2 |
| **Legal** | 349 bindings = the committed LF blobs (0 mismatches); verseNav `6b64024e`, verseService `20955d70`, verseModel `40ef8252`; `checkLegalRelease`: the 4 inherited issues (`release_prerequisites_unresolved`, `terms_selection_mismatch`, `privacy_selection_mismatch`, `release_evidence_incomplete`); `activationAllowed=false`; `legalArtifactGuard` 2/2 |
| **Client build check** (`check_go client-build-check`: go; nothing committed) | prebuild: isolation 17 files clean, operations **18/18**, **freeze 9813/9813**; Vite built; private-data-plane bundle assertion passed (69 assets, 0 forbidden) |
| **Backend vitest** (placeholder env) | **2924/2931.** The 6 inherited failures (essentialScheduler, privacyResponse, privilegeStress ×2, runtimeControlsRealtime ×2), plus **1 new against my turn-40 run: SR-TEST-WALLCOUNT-01** (below). No other change |
| **Source contracts on R2** | Execution 150/150, Phase 4 18/18, Phase 6 39/39, authority parity 7/7, authority contract 51/51, Phase 8 408/408, Interpretation 36/36, setup summary 8/8; Resources 129/131 (inherited) |
| **Production, read-only** | `/health`: `status ok`, `deployedSha` `9a2ca7cc…` (R). Nothing applied, deployed or changed; no database read |

**SR-TEST-WALLCOUNT-01 (P3, server, test only; proposed deferred-with-disposition). Not a pass:**
- **What fails:** `backend-logic/tests/verseB6CommandPanelOps.test.mjs:199` pins at least 7 `WALL(…)` actions in the client's Showcase provider. R2 has 6.
- **Why:** `add-material` left the wall set in android's CP-05 round `de849ad1` (LG-S-res-12). It now opens the panel's Resources create flow (`OPEN_COMMAND_PANEL`, `resourceAction: "create"`).
- **The invariant still holds:** each of the 6 remaining actions has its host case at R2.
- **Why it surfaced only now:** it fails on every combined tree since `de849ad1`; my earlier whole-suite runs used R's client.
- **Fix:** the count pin, on the server branch, in the next server work. It changes no runtime byte and is not a release blocker.

## 13. Dispositions carried into the release (coordinator, turn 43)

| ID | Severity, owner | Disposition |
|---|---|---|
| CP09-IOS-SEARCH-FOCUS-01 | P2, android (client) | Next presentation work. A cleared search remounts Overview, which takes focus from the field. The code is unchanged since `ce76bc7f` |
| CP09-IOS-LIGHT-ACTION-01 | P2, android (client) | Next presentation work. The statement Save glyph is dark on White Cube's dark button (`verse-showcase.css:913`). It is an existing light-preset polarity gap |
| SR-ADMINCONFIG-FROZEN-ECHO-01 | P3, server | Deferred-with-disposition. The `PATCH /admin/config` response echoes the frozen `builder_config` on canonical Verses. The client reads `compiled_payload.manifest.builderSurface` or a fresh entry (reviewed in #1010). Changing the echo would be a contract change after server-complete |
| SR-TEST-WALLCOUNT-01 | P3, server (test) | §12 |
| The server-complete statement §2 | various | G11, G13–G22, SR-ORPHAN-VIS-01, CP06-INFO-LEGACY-01 and CP06-ATTN-REVIEWONLY-01 stay deferred-with-disposition, unchanged |

**UNVERIFIED for the owner: the 18 P½ rows** of android's 142-row table. Each keeps its exact reason in `stage2/android/client-candidate-proof.md`; none is promoted:
- 8 role revision (concurrent second-device save);
- 39 check/retry of the same report decision (second device; needs #4);
- 46 open link (external browser return);
- 47 open stored file (private viewer);
- 54 managed images (owning-feature replacement end to end);
- 67 Design Studio (full legacy/V1/V2 apply/reset);
- 68 legacy customize/reset;
- 81 old unkeyed pending addition;
- 85 lost Leave;
- 98 Quick create;
- 103 Channel activity;
- 110 your Verse profile/access;
- 111 Reader publish (successful publication);
- 115 curator name/bio/image (image approval);
- 133 Showcase new work;
- 135 Showcase work title/statement/details per field;
- 139 Showcase share wall;
- 140 Showcase report/moderation (cross-tier journey).

Also unverified (iMac #1010):
- every field, layout and tier permutation;
- auditory VoiceOver;
- uncoached usability.

**Re-read at P0:** the rollback target; the live function bodies for the drift guards (#2, #3, #4).

## 14. Register states proposed (canonical IDs)

| ID | Proposed |
|---|---|
| B6-2.13, CP-10 | R2 assembled and checked; the release waits for the owner's grant (dependency-live comes after the receipts) |
| CP09-IOS-STATEMENT-01 | source-fixed → **reviewed** (#1010; installed-fixture on the iPhone, row 134); dependency-live/installed after the release installs |
| CP09-ABOUT-ACCESS-LABEL-01 | **reviewed** (#1010) |
| CP09-IOS-SEARCH-FOCUS-01, CP09-IOS-LIGHT-ACTION-01 | **reported (P2)**, placed in android's next presentation work |
| SR-ADMINCONFIG-FROZEN-ECHO-01, SR-TEST-WALLCOUNT-01 | **deferred-with-disposition (P3)** |
| SR-CHANNEL-KIND-01 | **reviewed** (#983); dependency-live after the API deploy |
| Owner acceptance B6-2.14 | the owner's alone; not claimed |
