# MAIN-B5 round 2: bounded review of server 00f5ff39

**Verdict: CHANGES REQUIRED.** R1 remains partially fixed: the inbox still exposes a hidden owner's Main account ID through a deduplication field. New R6 grants a Showcase cover to a closed DM seat. New R7 can strand the legacy inbox on an empty page. R2–R5 are closed for the reviewed cases.

Exact source: `00f5ff391918e0412ad38d4e0c0e3170ee8f5dcd` on `server/main-batch5`, bounded from `7e2350aca7cb52f8923fa4f8348fbd0ce32f8b0f`. Source message #424; execution `imac-mvfp45so-luvaf`. Fetched the remote branch and reviewed an ignored archive, while remaining on `ios/main-batch5` at initial HEAD `99344ce93367385fe2e0a3656b978333bad3f859`. All 2,076 tracked backend/shared blobs in that archive match the exact source. Both changed legal bindings match and `activationAllowed` remains false. [Source/hash audit](evidence/source-audit.json).

## Required corrections

### R1 follow-up — P1: the real stored inbox row still exposes the anonymous owner's ID

Primary location: `backend-logic/roraArch/services/inboxVerseAccess.js:44`; response paths `inboxService.js:1372` and `inboxConversationService.js:70`. B5-2.09.2 / U10 / owner C15.

`anonymize` spreads the complete event before masking actor fields. The durable reply emitter creates `verse_reply_${commenterId}_${verseId}_${commentId}` (`inboxService.js:796`), and `inboxModel.js:108` stores that in `idempotency_key`. The real v1 query selects `*` (`inboxModel.js:176`); the v2 snapshot aggregates complete event rows (`scripts/sql/TRACK_B_2026-10-05_inbox_conversations.sql:83`). Both response presenters preserve the key.

The independent probe runs the real comment route, notification emitter, durable inbox writer, v1 reader and v2 model/presenter. Synthetic owner 30 replies to member 41 on a public Verse whose owner publication is self-only. Both response versions correctly set `actor_id:null`, but return `idempotency_key:"verse_reply_30_305_1001"`. The same leak remains when the stored row is changed to the pre-fix actor fields, exercising legacy reprojection. Four cases fail: new and legacy rows, each through v1 and v2. The original tests project events through a helper that omits this stored column, which explains their passing result.

[Probe](inbox-stored-rows.test.mjs), [output](evidence/inbox-stored-rows.txt). Its v2 fixture returns full stored rows like the actual snapshot SQL; push enqueue is disabled, and unrelated profile/outreach boundaries are declared in the fixture. No notification is sent.

Correction: remove server-only deduplication metadata from client responses, preferably through an explicit response projection, across both inbox versions and historical rows. **Keep the durable key unchanged** so retries retain their identity. Test the complete serialized response using real stored rows, not a reduced event mapper. Direct actor/navigation masking and generic push copy now pass; this remaining field prevents closing R1.

### R6 — P1: the new Showcase cover route grants media after the recipient's DM seat closes

Primary location: `backend-logic/roraArch/services/contentDeliveryService.js:410` (calls `sharedMessagePosition` at line 357); underlying query `roraArch/models/messagingModel.js:852`. B5-2.11.3 / U10; independent review responsibility B5-2.R.1.

The helper accepts any participant row from `findMessageForParticipant`, whose database query checks thread/user but not `closed_at`. Neither the real contact filter nor moderation filter checks open seats. `scripts/riskBlockSql.mjs:20` checks sender/forwarded-source blocks; it is not a membership gate. The new cover handler then streams the resolved resource directly, so D9's explicit `mp.closed_at IS NULL` condition cannot protect this route.

The probe uses the actual messaging lookup, moderation/read filters, shared-post policy and Verse resource resolver over isolated rows. With a clean members-tier Showcase work in an invite-only Verse, a released shared message and no blocks, an open recipient gets 200 as expected. Setting only that recipient's `closed_at` still returns **200 and streams `verse-resources/cover.jpg`**, instead of 404. This disagrees with D9's reviewed open-seat contract. The same helper serves the shared-post packet route.

[Probe](shared-cover-seat.test.mjs), [output](evidence/shared-cover-seat.txt): eight controls pass; the closed-seat case fails. Missing seat, sender block, held message, pending-review message, moderated resource, foreign-Verse resource and removed resource all refuse before streaming. Only storage transport is recorded; lifecycle/contact RPCs use declared synthetic data, with contact behavior matching the SQL. No real media is fetched.

Correction: enforce an open participant seat for these shared-post reads on every request. Prefer a dedicated lookup/guard so unrelated callers of the existing participant lookup retain their contracts. Keep the release, moderation, sender block, post-tier, resource authority and cross-Verse checks. Include a successful read followed by closure and refusal in the regression test.

### R7 — P2: current-access filtering can leave v1 with no usable next page

Location: `backend-logic/roraArch/services/inboxService.js:1372`. The new Verse projection runs **after** `visible.slice(0,pageLimit)`, while `hasMore` uses the pre-filter count and the cursor comes only from surviving rows.

Fixture: a never-joined viewer's newest event is an invite-only Verse reply, followed by an ordinary permitted friend request. `GET /inbox?limit=1` returns `{events:[],hasMore:true,nextCursor:null}`. The private comment is correctly withheld, but the caller cannot advance to the permitted event. Repeating the first page repeats the same result. This is the fifth failure in [the inbox probe output](evidence/inbox-stored-rows.txt).

Correction: apply current-access filtering during the scan before filling the page, or retain a safe scan cursor when a page is fully filtered. Preserve bounded reads and prove empty filtered pages cannot strand subsequent allowed rows.

## Prior findings and new-unit checks

| Area | Result at exact 00f5ff39 |
| --- | --- |
| R1 direct actor/text/navigation, old events, push | Direct fields and current-audience reprojection pass prior probes. Generic push carries no actor/comment text in the added control. **Partial** because of the durable-key leak above. |
| R2 comment notification access | Closed for tested member/friend/stranger/blocked cases: no forbidden emission, and old comment-bearing events disappear after access narrows. |
| R3 pending-review DM SQL grant | Closed. The unchanged previous failing SQL probe now refuses media. D9 and that probe pass 10/10. |
| R4 anonymous canonical/OG URL | Closed. The previous full JSON and HTML probes pass, including identity-free URL fallback. |
| R5 bounded source fetch | Closed. Previous chunked-response probe now stops/cancels near the limit instead of buffering 32 MiB; source origin/deadline/redirect checks remain. This is not a production latency claim. |
| Activity anonymity | Five prior real-emitter/read controls pass unchanged, including recipient access changes and blocks. |
| Member rail | Four supplied cases pass: visible owner, hidden owner, owner self-view/error fail-closed, nonmember refusal. Code masks the Main owner ID and generated identifier; Verse persona presentation remains. No per-member anonymity query was added: the card is loaded once for the rail. |
| C16 upload | Six added multipart checks pass: below 8 MiB is admitted pending without installing the picture; over 8 MiB and video are rejected before storage/admission; member, stranger and blocked nonowners cannot upload. |
| Showcase cover | Real lookup/resolver controls pass; **partial**, R6 remains. |
| D10 patch/rollback | Source proof 10/10; expanded independent late-drift proof 11/11, including rollback of earlier patches when the third function refuses. |

The targeted eight-suite run passes **98/98**, including all unchanged prior JS probes plus supplied notification, engagement, rail, share-access and payload-privacy tests: [log](evidence/targeted-tests.txt). Added tests total **15 passing controls and six expected regression failures**: multipart 6/6, cover 8/9, inbox/push 1/6. Overall **113 pass / six fail across 119 distinct JS tests**. No whole-backend pass is claimed from this turn; the server's broader run is carried as its evidence.

The upload probe runs the actual multipart parser and handler with synthetic storage/admission boundaries; it does not upload real image bytes or run a worker. The existing media-safety pipeline remains responsible for image inspection and release. The API keeps the old picture until the slot is installed; D10 proves the installer and authority, not a production worker round trip. Model/OG checks do not certify another app's unfurl, sign-up completion or physical iPhone handoff.

## D10 and release evidence

D10 patches the captured slot target check, slot installer and `authorize_owned_media_v4` in one transaction. Owner/target validation and the original authority's earlier block, containment and copyright refusals are preserved. Missing D8 and missing anchors refuse; reapplication is idempotent; D10 rollback preserves D9, then D9 restores the captured authority byte for byte; D8 rollback refuses until D10 is removed. The extra proof changes the **third** function's anchor and verifies all three hashes remain at their pre-attempt values, establishing transaction rollback after the first two functions were patched.

- D10 SQL: `b60a16066c019a3afdc4848ac7996e057cfdc34243a51ff8ccb59a1ea5a485ba`.
- D10 rollback: `70268f60f4fd627f298ffb67a1cd4bbc467cdfd4e62165a423e507d48af6412c`.
- Captured slots fixture: `541da8f8753dc05c0635147ee79921473478b5c38686376c4f1662bec32b2917`.
- Corrected D9 SQL: `903772d8b1dba16531b07a7d4eb5c6e49bfdb71b78abf0a20e0c25e432e15ad4`.
- Updated D8 rollback: `67c22fcec5d03cdd20cad4d880005b795daf12cdc4bf81ccc6a77f37ad7990ec`.

[Original D10 run](evidence/d10-local-proof.txt), [expanded proof](d10-late-drift.pgproof.mjs), [expanded output](evidence/d10-late-drift.txt), [previous pending-DM proof on corrected D9](evidence/previous-pending-dm.txt). The expanded D10 run includes the original ten cases; those are not counted twice. D8's unchanged six-case proof carries forward.

Docker is absent on this Mac, so the proofs use the [previous isolated embedded-PostgreSQL adapter](../review-server-7e2350ac/disposable-postgres-adapter.mjs), PostgreSQL 18.4, ephemeral loopback ports and `finally` cleanup. The exact source SQL and assertions are preserved; only the disposable-server import is adapted, plus the explicitly added late-drift case. These are captured-definition proofs, not a fresh live catalog inspection. The patch checks its anchors rather than hashing the entire live definition; operator preflight must inspect current catalog/Verse-lane drift.

**Release-document audit mismatch:** `server/release-steps-draft-round2.md:14` still lists old D8 rollback hash `f05a8922…`; line 20 gives the correct updated `67c22fce…`. Reconcile the row before the combined proposal. D9/D10 remain high sensitivity by kind; this review gives no production grant. Apply/verify only through the owner's direct release session, with rollback order D10 → D9 → D8 and Railway rollback `8877da0d`. No production SQL was executed here.

## Reproduction and scope

Copy the three new `.test.mjs` files beside the exact source's `backend-logic/tests` directory; relative imports intentionally target that tree. Copy `d10-late-drift.pgproof.mjs` there and the prior adapter as `tests/helpers/review7eDisposablePostgres.mjs`. From that archived backend, with dependencies installed:

```sh
SUPABASE_URL=http://127.0.0.1:1 SUPABASE_SERVICE_ROLE_KEY=isolated-review-only node node_modules/vitest/vitest.mjs run tests/inbox-stored-rows.test.mjs tests/shared-cover-seat.test.mjs tests/anonymous-multipart.test.mjs --reporter=verbose
node tests/d10-late-drift.pgproof.mjs
```

The logs use `reviewInboxStoredRows`, `reviewSharedCoverSeat`, `reviewAnonymousMultipart` and `reviewD10LateDrift` filenames for the same files. Prior probe sources remain in the earlier review folders. No production credentials or `.env` were loaded. No phone use, build, install, real social action, deployment, environment change or production mutation occurred. Only iMac review documents, probes and index are committed. No release/installation/owner-acceptance claim is made.

VERSE-LANE FILES TOUCHED: none by iMac (review documents only). Reviewed server delta: `backend-logic/verseArch/verseService.js` — B5-2.09.2, minimal member-rail Main-owner masking.

VERSE-LANE CONTACT: the reviewed source adds that member-rail mask and reuses the existing Showcase delegated resource resolver through a new Main route (B5-2.11.3); no Verse media route is edited. R6 is in the Main shared-message authority boundary. No Verse-lane branch/worktree was used or inspected.
