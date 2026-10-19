# MAIN-B5 round 2, server unit 3: reviews #417 (R1, R2) and #423 (R3–R5), the anonymous picture, the member rail, the Showcase cover

**Branch:** `server/main-batch5`, on top of server-source `7e2350ac` (#418), a delta on R `28f1646a`. **Production:** read only, unchanged. Contracts: [contracts.md](../contracts.md), round 2, the sections "notifications on Verse comments", "the in-Verse member rail", "a shared Showcase work's cover", "the anonymous author's picture (D10)".

## 1. Results

| Item | Result | Evidence |
|---|---|---|
| **#417 R1** (P1, B5-2.09.2/U10): a hidden owner's reply or mention identified the owner | **Fixed.** The emitters write the anonymous author with no actor id. Both inbox reads (v2 presenter, v1) re-check the reader's current card and project the anonymous author, rewriting the leading handle and stripping owner ids from navigation, so events written before this fix are covered too. | `mainBatch5R2NotificationPrivacy` (R1: reply, mention, the inside-audience control, a legacy pre-fix event) |
| **#417 R2** (P1, B5-2.08.3/U10): mentions bypassed comment access | **Fixed.** A recipient who may not read the comments gets no event (counts only, members-only, a block with the owner, a draft, containment). Both reads withhold any such event still stored, and withhold earlier events when access later narrows. Push carries no actor or text for these events. | same suite (R2: the five #417 recipients, read-time withholding, the members-only change, controls); **the iMac's #417 probe, unchanged, 9/9** |
| B5-2.09.3 anonymous picture (C16) | **Implemented.** Upload route; the picture is admitted to media safety as a `verse_visual` slot and shows only once image moderation releases it. D10 adds the slot target, the installer branch and the media-authority branch. | `mainBatch5R2VerseEngagement` (35); D10 proof 10/10 |
| B5-2.09.2 member rail (#418 contact) | **Implemented (minimal Verse-lane edit).** The owner's Main account id (and the identifier built from it) never reaches a requester the Verse is anonymous to. Fails closed. | `mainBatch5R2MemberRail` (4) |
| B5-2.11.3 Showcase cover for non-members | **Implemented without a Verse-route edit.** A message-bound Main route re-proves the work, then uses the Verse lane's exported resolver and streams the bytes; non-member cards and packets point at it. | `mainBatch5ShareAccess` (19) |
| **#423 R3** (P1, D9): a DM message pending review granted media | **Fixed.** The helper refuses `pending_review` as well as non-visible states. | D9 proof (new case); the iMac's pending-DM probe 10/10 |
| **#423 R4** (P1, G2): the owner leaked through the slug and canonical URL | **Fixed.** Projection first; Verse-post slugs never come from the creator. | `mainBatch5R2SharePayloadPrivacy` (2); the iMac's preview probes |
| **#423 R5** (P2): the image fetch buffered before its byte cap | **Fixed.** The cap is enforced while streaming, with cancel on overflow. | `mainBatch5R2LinkPreviews` (streaming case) |
| Banned members not writing | **Kept and reported** (coordinator note). | contract |

## 2. Design notes

- **Write side and read side.** Writing it correctly keeps push and every stored row safe. Reading it again makes older events and later access changes safe. Both decisions come from `loadVerseCard`, the same rule as the comment routes, so the inbox can never show more than `GET /verses/:id/comments` would.
- **The anonymous actor** is stored with `actorId: null` and `navTarget.anonymousActor: true`. The real author stays on the comment row, so moderation and audit keep it; the idempotency key still carries it for dedupe.
- **D10 reuses the `verse_visual` subject.** A new subject type would have meant widening subject-type CHECKs on `media_admissions` and on the child-safety cases table, and editing the release and write-guard functions. With `verse_visual`, only the slot check, the installer and the media authority change.
  - The Verse release effects act only on `verses` showcase targets, so they skip this target; the database install does the work and media invalidation still runs.
  - The new media-authority loop sits before the function's final decision, after every existing refusal.
- **D8 ↔ D10 ordering.** D10 refuses without D8. D8's rollback now refuses while D10 is applied, because the media authority would read a missing table. Rollback order: D10, D9, D8.

## 3. Database

| Step | File | sha256 | Sensitivity |
|---|---|---|---|
| D10 | `MAIN_B5R2_2026-10-19_anonymous_author_picture.sql` | `b60a16066c019a3afdc4848ac7996e057cfdc34243a51ff8ccb59a1ea5a485ba` | High by kind (media safety, media authorization); **owner-approved 19 Oct** (C16) |
| D10 rollback | `….rollback.sql` | `70268f60f4fd627f298ffb67a1cd4bbc467cdfd4e62165a423e507d48af6412c` | |
| D8 rollback (changed) | `MAIN_B5R2_2026-10-19_verse_engagement_settings.rollback.sql` | `67c22fcec5d03cdd20cad4d880005b795daf12cdc4bf81ccc6a77f37ad7990ec` | refuses while D10 is applied |

- **D10 proof:** it runs the live slot check, the live installer and the live media authority (new fixture `tests/fixtures/mainBatch5R2LiveMediaSafetySlots.sql`, sha256 `541da8f8…2b2917`, captured read-only 2026-10-19, plus the unit-2 authority fixture). [10 checks](evidence/d10-anonymous-picture-pgproof-r2-unit3.txt):
  - before D10, unsupported;
  - refused without D8;
  - the slot check admits exactly the owner's target;
  - install upserts, owner only;
  - anyone, signed out included, may view the released picture;
  - a block, an unavailable Verse and copyright still refuse;
  - a re-run changes nothing, and D8's rollback is refused while D10 is applied;
  - D9 and D10 together, each rolled back independently, ending byte-for-byte at the original;
  - D10's rollback alone is byte-for-byte;
  - one drifted anchor refuses the whole of D10.
- **Re-runs:** [D8 6/6, D9 9/9](evidence/d8-d9-rerun-r2-unit3.txt).
- No production SQL. Release draft updated ([release-steps-draft-round2.md](release-steps-draft-round2.md)).

## 4. Verification

- [14 targeted files, 265 tests pass](evidence/vitest-r2-unit3.txt). New: `mainBatch5R2NotificationPrivacy` (11, real emitters and real inbox reads) and `mainBatch5R2MemberRail` (4). Extended: `mainBatch5ShareAccess` (Showcase cover) and `mainBatch5R2VerseEngagement` (upload route).
- [The iMac's #417 probe, unchanged: 9/9](evidence/imac-probe-417-against-unit3.txt) (7 of its cases failed on `8fd1c40c`).
- [The iMac's #423 probes against this source](evidence/imac-probes-423-against-unit3.txt): activity controls and preview probes 18/18, and the pending-DM D9 probe 10/10 (its import pointed at this server's Docker helper instead of the iMac's local adapter; nothing else changed).
- [D9 re-proof with the R3 case: 9/9](evidence/d9-dm-shared-post-media-pgproof-r2-unit3.txt).
- [Whole backend suite against R: 0 newly failing](evidence/vitest-full-vs-base-r2-unit3.txt).
- Legal bindings: `mainController.js` and `verseService.js` rebound. `checkLegalRelease` reports only the four inherited readiness issues; `activationAllowed` stays false.

## 5. Coexistence

- **Verse-lane file touched:** `backend-logic/verseArch/verseService.js`, `listVerseMembershipsHandler` (B5-2.09.2): it masks the owner's Main account id for a requester the Verse is anonymous to, and asks Main's card rule. Minimal: a helper plus three lines in the handler.
- **Verse-lane code used, not edited:** `verseArch/resources/verseResourceService.js` exports `resolveDelegatedImageTarget` and `SHOWCASE_WORK_IMAGE_AUTHORITY`, which the Main cover route calls.
- **Contact:** none new. The Verse owner settings still need the members-only toggle (unit 1 contact).

## 6. Server round-2 scope

All round-2 server items are now implemented in source. What remains is review fold-ins (the iMac's review of `7e2350ac`, and of this unit), the independent review of the iMac's ios-source, and then the release (assembly and proposal) when the client is ready.
