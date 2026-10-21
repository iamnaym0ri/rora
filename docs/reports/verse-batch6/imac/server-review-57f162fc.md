# Server delta review — 57f162fc

**Verdict: changes required.** SR6-06 is partially repaired: the original real invalid-image probe still returns retryable 503. New finding SR6-07 covers unclassified account identifiers in Channel Hub grants. SR6-08 is a low-priority malformed-cursor contract defect. The other scoped checks below pass or carry unchanged. No production, phone, build or installation work occurred.

Task `imac-review-server`, execution `imac-mvhnlteb-bdyfw`, 21 October 2026. Input #614 (`d906b469-f0dd-43ac-9b87-faa54c8f8a3a`). **Reviewed source:** `57f162fc41105530a1fdb9e5e8ec4c86cdab6ab7`, `server/verse-b6`. **Review base:** `a52c6cbf147ea9d5ea0eaeb9aab1c9db41107866`. This is a delta review, not Stage1/backend completion or permission to deploy.

Evidence: **C** source; **I** isolated execution. No P2/D claim. [Evidence and reproduction](evidence/server-review-57f162fc/README.md), [source/hash receipt](evidence/server-review-57f162fc/source-verification.json). Previous [a52 review](server-review-a52c6cbf.md) and [a8 review](server-review-a8c3ee5a.md) retain unchanged evidence.

## 1. Actionable findings, together

### SR6-06 — medium, remains open: real signature refusals still become retryable unknown

Requirements B6-1.11/1.23; V3. Exact source above, isolated Reader create with a valid retry key and a file named `bad.png`, MIME `image/png`, bytes `Buffer.from("isolated")`.

**Expected:** permanent `400 invalid_media_bytes`, no work/receipt/upload, with the receipt checked before a definitive media refusal. **Observed:** `503 READER_CREATE_STATE_UNKNOWN`, `retryable:true`, no work/receipt. Resending those same bytes cannot repair them.

The original reviewer probe now asserts the required 400 and fails. It executes the real `stageMediaUpload` and byte inspector. A second probe executes the real `uploadToBucket` too, doubling only its account-lifecycle RPC with an isolated false result; it reproduces the same 503. Neither probe reaches storage. [Acceptance failure](evidence/server-review-57f162fc/independent-probes.txt), [full upload-wrapper reproduction](evidence/server-review-57f162fc/actual-upload-probe.txt).

Cause [C]: `shared/uploadBytes.js:53` invokes `inspectAttachmentBytes`; `verseArch/channelHub/attachments/attachmentInspection.js:97` throws `AttachmentInspectionError {code:"CHANNEL_HUB_ATTACHMENT_CONTENT_MISMATCH", httpStatus:400}`. `shared/mediaErrors.js` does not normalize that code. `stagedMediaUpload.js:56` rethrows it unchanged; `readerCreateReplay.js:116–117` takes the unknown branch **before** the second receipt check. The new server test instead throws `mediaError("invalid_media_bytes")`, which bypasses this real failure type.

**Required repair:** normalize the real inspection refusal into the shared permanent-media vocabulary at the appropriate upload boundary; retain status-first receipt reconciliation and the same operation key. Test actual signature failure and full-decode failure, not only a manufactured typed error. Preserve the now-passing expiry/racing-byte/winner/transient cases. Do not map arbitrary dependency errors to definite 400.

**Closed portions [I]:** real expired stage → 410, real changed-byte stage race → 409 with one original work, typed winner reconciliation → mismatch/replay, transient → 503 plus Retry-After, and a failed second receipt read overrides a typed permanent error with unknown 503. No server-generated replacement key.

### SR6-07 — medium, new: grant actor identifiers survive account deletion

Requirements B6-1.25 (privacy/data-safety review), C6-CH-GRANT; U10/V4. `VERSE_B6_2026-10-21_channel_access_grants.sql:61,67` adds `granted_by` and `revoked_by`, both user identifiers. `roraArch/contracts/accountDeletion.js:178` classifies only `user_id` for this table.

**Reproduction [C/I]:** owner10 grants/revokes member20's channel access, then transfers the Verse to owner99. The former owner10 is eligible for account deletion without deleting owner99's Verse. Apply the current manifest's purge/anonymise operations: the grant row for member20 survives, still containing `granted_by:10` and `revoked_by:10`. Both columns are unclassified by `assertManifestCoversSchema` when explicitly included in the census. The default census list in `tests/accountDeletionManifest.pgproof.mjs` does not include either spelling, and neither column has an account FK, so its current discovery will miss them. The grants PostgreSQL proof does not exercise account purge.

[Reproduction generator](evidence/server-review-57f162fc/make-review-probes.py), test `SR6-07 observed`, and [execution](evidence/server-review-57f162fc/independent-probes.txt). This is the real manifest plus a model of the purge loop, **not an executed PostgreSQL account deletion**. The existing purge function iterates exactly that manifest; the source is `scripts/sql/2026-09-06_legal_purge_authority.sql`, `purge_account_database_v2`. Grant actor fields have no other cleanup in this delta.

**Expected/repair:** classify every new account reference. Preserve the other member's grant while detaching the deleted actor, following the existing `verse_support_grants.granted_by_user_id/revoked_by_user_id` anonymisation pattern. `granted_by NOT NULL` currently prevents that pattern, so review the migration shape too. Extend the census and disposable proof to cover deletion of a recipient and deletion of a former granting/revoking owner after transfer. Cover the rollback's retained table: an older API manifest alone cannot clean these new rows/columns. Refresh affected legal bindings and migration/proof hashes. This is not authorization for a production migration.

### SR6-08 — low, new: malformed cursor ID passes validation

Requirements B6-1.12/1.23; C6-CH-HIST. `verseService.js:10494–10506` accepts any 1–64 hex/hyphen characters as the message ID. A scoped cursor with `i:"abc"` is accepted and sent to `getRoomMessagesByRoomId` [I: `SR6-08 observed` in the same log]. `verseModel.js:4682` places it in `id.lt.abc`, but the current message ID column is UUID [C: supplied schema evidence]. The contract promises `400 CHAT_CURSOR_INVALID` before querying a malformed cursor.

The fixture model returns 200 because it does not parse UUIDs; a real UUID predicate would reject the value. **No live/PostgreSQL HTTP result is claimed.** No permission bypass was demonstrated; every page still re-authorizes and retains room/channel scope.

**Repair:** validate a real UUID and a query-safe timestamp form before building the keyset predicate, preserving PostgreSQL fractional precision (do not round-trip the timestamp through millisecond `Date.toISOString`). Add malformed field cases, alongside the existing malformed JSON/foreign-scope cases. This hardening is lower priority than SR6-06/07.

## 2. Reviewed passes and carried results

| Scope | Result and limit |
|---|---|
| Q4=B, public Showcase artist | C/I pass. Wall and individual public-work projections both suppress anonymous persona ID/avatar/bio/links; failed card reading falls back anonymously. An independent populated-wall/detail fixture checks forbidden identity sentinels and rejects members/private works. Members retain their native persona projection. |
| Canonical sharing | C/I pass. Wall `/s/verse/<id>/<slug>`, work `/s/verse-post/<id>/<slug>`; absolute URL from the existing public origin helper. Members/private/invite-only visibility never becomes a promise of public access. Owner setup write failure remains separately reported. |
| Q5 Main mute | C/I pass, explicitly approved **owner Q5 21 Oct**. New comments, replies and edits refuse a live mute with `403 comment_muted`, `details.mutedUntil`; deletes and already-committed receipt replays remain allowed. Owner/predefined exemptions and expiry follow existing native semantics. Interactions adds `canComment`/`mutedUntil` only for Verse posts; unreadable mute claims no enabled state and the write refuses. Main-native response shape is unchanged. |
| Q6 API authority | C/I pass apart from erasure. Grant changes channel policy only. Independent checks retain private-room denial, absent membership denial, custom role without chat-write denial, and foreign hierarchy denial. Supplied tests retain mute, per-channel scope, revoked reads, owner-only withdraw and unreadable-grant 503. Wall/dock/context/Look Into use current per-member grant IDs, never a cached authority substitute. |
| Q6 transactional approval | C plus server I receipt. SQL locks the request, validates owner/active Verse/member/channel, and commits approval + grant together. Retry resolves the same active grant, revoked approval cannot resurrect it; a new pending request can reactivate it. Deny/cancel still update only pending rows. The current reliable-send SQL delegates to the patched attachment authority, so this is not only an upload-path admission change. |
| CH-HIST-1 | C/I pass for supported cursors. DESC `(created_at,id)` raw fetch with one extra row, cursor from the raw boundary, and hasMore independent of filtering; legacy `before` retained. Extra test pages 130 equal microsecond timestamps, inserts a newer row after page1, and reaches all original IDs once. Page authorization is repeated. SR6-08 limits malformed inputs. |
| SC-4 | C/I pass. Titled-work existence scan crosses pages, excludes removed works, reports null on read/bound failure; runtime and setup observer use the same fact. Client must preserve null semantics instead of inventing completion. |
| SC-OP | C/I pass for changed create receipt boundary. Sequential and overtaking retry insert once; changed body409, removed/missing committed row410, unreadable receipt503, failed insert then same-key retry, current moderation/unknown state. Extra expiry and disappeared-image-admission checks do not create again. Legacy `showcaseIntake` recovery remains a compatibility fallback without a historical payload hash; do not infer exact historical-payload comparison. |
| Previous SR6-01–05 | Carry from a52; independent original pause/failed-review/report-read/report-overlap/setup-density probes re-run here. Concurrent reports remain conditional on the unchanged unique index (R2-overlap before apply). |
| Earlier contracts/invariants | Unchanged registry/layout locks/Studio combinations, R1 reporter allowlist, native SH-1 mute, F2 gated cold-entry identity, name/invite fallback and earlier Main authorization passes carry from the two linked reviews. Overlapping new Q4/Q5/Q6/SC-OP paths are reviewed above. |

## 3. Migration and release conditions

The Q6 migration remains **SENSITIVE authorization and account-deletion work**, source-only, **not approved for production by this review**. Current migration SHA256 `6b72dc06738c6a62aef6d10c2f20e137f7b0f71e57ec999448f509ec8026131c`; rollback `f92230e359cb6ca5d7aaeeed60a10ad32346423795df9f240df210281982b134`. They will need new receipts if SR6-07 changes them.

Read source and server's exact eight-cell PostgreSQL17.11 receipt: copied authority definitions retain the recorded production md5s; apply twice; RLS and grants; D-066 service_role SELECT; concurrent approvals; revoke/reapprove; attachment checks; extracted byte-authority clause; rollback/reapply. **Limit:** G6 runs the extracted clause, not the complete media delivery stack. These are isolated proofs, not production receipts. Local execution cannot start: `docker ENOENT` before any container/network creation. [Local prerequisite result](evidence/server-review-57f162fc/local-pg-prerequisite.txt). No production database substituted.

Source verifies RLS enabled, anon/authenticated denied; service_role SELECT/UPDATE only; insertion through service-only SECURITY DEFINER approval with fixed search_path. Existing account purge is SECURITY DEFINER, so absence of service-role table DELETE is not itself a purge defect. Grant status/revoked-at check is total; unique channel/member; FK cascades; request partial unique pending index. Anchored authority patches preserve hierarchy/private-room/member checks. No existing row rewrite is in this migration. Locks and 5s timeout are explicitly recorded in server set8; rollback restores authority definitions and keeps grant rows. Repeated historical approved/denied rows can prevent restoring the old request uniqueness: rollback preserves the pending-only index and reports that fact, rather than deleting history.

**Apply order remains:** owner grants exact revised proposal → grants migration **before B6 API** (new manifest table must exist) → API → report uniqueness index **after API**. The report index/rollback hashes and R2-overlap disposition are unchanged from a52. Migration rollback and API rollback must be coordinated; SR6-07 requires preserving account-cleanup coverage for any retained grants. No claim that either migration has been applied.

## 4. Verification and integrity

- Exact 57f snapshot: **2111/2111 backend/shared blobs identical** to Git, dependency lock unchanged. No product source was edited for review. Frontend/shared-client, iOS, Android, admin and infra trees are identical to a52. Backend tree `531a72a7569ee33a07e92eb770fb3a400d9c6396`, shared tree `d26eca9852db96701318b53182e0cb7f3f8e9c24`. [Full receipt](evidence/server-review-57f162fc/source-verification.json).
- Five focused suites **74/74**, nine related regression suites **187/187** (261 passing tests across14 files). These are independent local executions, not copied server claims. [Focused](evidence/server-review-57f162fc/head-focused.txt), [regression](evidence/server-review-57f162fc/head-regression.txt).
- Independent extended probes: **77 passed / 1 failed**; the failed acceptance is real SR6-06. This set includes server seed cases, prior reviewer cases and new reviewer boundaries; it is not 78 independent novel cases. SR6-07/08 tests intentionally assert observed defects. Additional real-upload-wrapper probe **1/1 observed-defect reproduction**; it is not a fixed acceptance.
- Negative control: exact new Reader/Hub/Main suites against a52: **24 fail /31 pass (55)**; same55 pass at57f. This demonstrates intended changes, not a whole-backend regression comparison. [Negative controls](evidence/server-review-57f162fc/base-negative-controls.txt). Initial harness failures are retained and explained in the evidence README, excluded from claims.
- Whole-backend baseline comparison remains **server-reported I**: head58/base59 inherited failing files, no new failures. Not rerun wholesale here. Prior independent a52 freeze evidence remains historical; current57f coverage is server set8's combined androidfd4ea2da freeze9568/9568, operations18/18, not a new local execution or build. No freeze bypass/regeneration.
- Legal checker: exactly four inherited readiness issues, **no binding mismatch**, `activationAllowed=false`. Six bound files changed by this server delta; this review authors no bound product files. [Legal output](evidence/server-review-57f162fc/legal.txt).

## 5. Handoff and remaining work

B6-1.25 remains in progress: this exact server source is not cleared. B6-1.12 and1.14 gain independently checked Hub history/grant and Showcase Q4/SC-4/SC-OP contracts; implementation/phone acceptance remain open. Server should return one delta addressing SR6-06/07 and the smaller SR6-08 validation defect, with exact source, revised contracts, migration hashes and focused proofs. Carry passes above by source equality.

No phone work: the independent Ink review and clean ordinary iPhone restoration at `d809a36e` remain the latest device evidence. I6-SLICE-01/02 and NR-1 are unaffected. Neither source completion nor owner acceptance of implementation is inferred from design acceptance.

MAIN UI TOUCHED: none by this review; reviewed server delta contains only the approved Q5 Main comment-mute seam (**owner Q5 21 Oct**), with no shared-client UI diff.

VERSE DIRECTION: D3/D6/D8 advanced through history continuation, real authorization and operation-outcome review; D10 checked at the approved Main seam. C/I only; no new visual or P2 score.

NEW SYSTEM: reviewed **C6-CH-GRANT**, owner Q6, per-member Channel Hub admission serving channels/conversations; no new system authored by iMac. No V18 word-button exception introduced.

/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/server-review-57f162fc.md
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/imac/evidence/server-review-57f162fc/
/Users/josh/Projects/rora-main-b4/docs/reports/verse-batch6/index.md
