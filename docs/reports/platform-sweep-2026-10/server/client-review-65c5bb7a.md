# Server client-contract review: android 65c5bb7a (release 2.2.2 client-source), delta from 7dfa382b, PS-FUNC-WEB-068 only

- Task: `server-review-client`, exec `server-mvyntrxx-jfc3u`, PLATFORM-SWEEP r3, 2 Nov 2026.
- Input: android client-source #1751, `65c5bb7a531aeea579dd32947528dc7ada789c1c`. The supplied artifacts were verified: `ps068-final-client.md` `95089a24…`, `evidence/ps068-final/checks.json` `331c32b3…`, `legal-binding-request.json` `208b032b…`.
- Scope (coordinator): ONLY `7dfa382b..65c5bb7a`, meaning PS-FUNC-WEB-068 plus the P3 Showcase recovery copy. The facets accepted in my #1742 (`client-review-7dfa382b.md`) carry.
- Criteria:
  - `composer-stage-2026-11-01.2` `rules.lostResponse`;
  - the #1742 required fix;
  - owner rule #286;
  - ASVS 5.0.0 L2.
- Evidence: `evidence/r22-client-65c5bb7a/`. Labels: I (mock fixtures), C (source).

## Verdict: REVIEW-PASS (client-contract)

PS-FUNC-WEB-068 is closed on source and fixtures. Proposed state: **fixed-unverified** until the 2.2.2 phones prove it in release. No new defect.

## What changed (C)

| File | Change |
|---|---|
| `platform/composerStages.js` | `inspectFrozen` (exported as `reconcile`) status-reads every frozen slot with its original operationId, slot and source. New freezes record exactly the submitted subset (`submittedItems`); legacy rows fall back to all slots. The aggregation per slot:<br>- `published` + `reconciliationRequired` → published;<br>- `absent` or typed 410 `media_upload_expired` → expired;<br>- `stored` with the same slot and source, unexpired → stored;<br>- anything else → unknown.<br>Mixed states → unknown. In `ensure`:<br>- published → `{recovered}`: no upload, no slot;<br>- expired → row removed, new operation;<br>- stored → the SAME items only (other files are refused with copy);<br>- unknown → fence + copy.<br>A frozen row is saved as a non-evictable `action` row, so the 7-day draft TTL can no longer turn it into a new Create. `freeze` refuses items that differ from the frozen ones |
| `platform/useComposerStages.js` | `post()`:<br>- a frozen operation goes through `select` (status-first);<br>- `recovered` → the row is consumed and `{composerRecovered:true}` returned, with nothing sent;<br>- a Create error other than 422 `content_refused` (lost, 429/400/403, raced 409/503) → read only (`reconcile`); published → recovered, otherwise fence. Never a retry, never a new slot;<br>- a `running` guard serialises check and post. <br>`check()` = Check again, guarded against account, scope, target and unmount changes. Mount and pick reconcile quietly |
| Composers: `AestheticPhoneComposer.jsx`, `postCuration.jsx`, `AtlasComposer.jsx`, `DiscoveryLoopComposer.jsx` | **Check again** (48 px) in the existing error area. A recovered result follows the normal posted path (`POST_CREATED` / `onSaved` VISIBLE, `createResponseOutcome` is always VISIBLE). The current draft is kept (not discarded) on recovery |
| `showcase/showcaseDraftRecovery.js` | The P3 is fixed: one copy for both cases, "Image upload recovered. Review your draft before publishing." (no "awaiting review") |
| Tests | `composerStageRecovery.test.mjs` (new), `composerStageConsumers.test.mjs`, `composerStages.test.mjs` |

## Contract truth against the server (C, server `85990d77`)

- **`published` is final and truthful.** `finalize_media_upload_reference_v1` marks a stage published in the parent insert's own transaction (AFTER INSERT trigger). Migration 26 gives the stage exactly one consuming parent in that same transaction. `claim_expired_media_uploads_v1` only ever touches `reserved`/`stored`/`cleanup`, and promotes an actively referenced one to published. So "all published" proves the earlier Create committed, and "stored" proves it did not.
- **`absent` / 410:** an unconsumed stage that expired, or was cleaned and deleted after 30 days. Nothing consumed, so a new operation is safe.
- **An explicit retry on `stored`** cannot double-post. A Create still in flight holds the consumer key: the second one is refused (`409 media_upload_key_conflict`, reason `media_upload_already_used`), or reads published (`503 attachment_status_required`). Both lead back to the status read.
- **Contract string:** the status route answers `contract: composer-stage-2026-11-01.2` (`composerStageHttp.js:36`), which equals the client's `COMPOSER_STAGE_VERSION`.

## Independent probe (I): the real hook, against a mock of the server rules

| Case | Expected (#1742 / coordinator note) | Result on `65c5bb7a` |
|---|---|---|
| C0 lost response, post committed, status readable | the catch path's read confirms at once | `{composerRecovered:true}`, 1 Create, row cleared |
| C1 lost response, status unreadable, then Post again | published → 0 creates | 0 new creates, 0 uploads, row cleared |
| C2 the same, then Post with NEW files | 0 creates; the new files are never uploaded | 0 new creates, 0 uploads |
| C3 definite 429 (stage stored) | fence with copy, then exactly ONE Create with the same `stagedMedia` | Create #2 = same operationId and slots, no files, 1 upload in total, row cleared |
| C4 stored + different files | refused with copy, nothing sent | "Reselect the same files…", no Create, no upload |
| C5 explicit retry races the original: 409 `media_upload_already_used` | status → published, no new slot | recovered; same operationId, 1 upload |
| C5b raced 503 while the original is still in flight | fence kept, no automatic retry | fence; 2 Creates in total (the explicit ones), 1 upload |
| C5c raced 503, original committed | recovered | recovered |
| C6 frozen stage expired (410) | new operation on the explicit Post | new operationId, 1 new upload, 1 Create |
| C7 mixed published/stored | fence + Check again, nothing sent | fence; Check again → null; no Create, no upload |
| C8 status 503, then Check again | fence; then confirmation | fence, then `{composerRecovered:true}` |
| C9 text-only post with a frozen media row | unchanged | 0 status reads, a plain Create |
| C10 8 days later | no TTL release | row kept, status-first → recovered, 0 creates |
| C11 account switch during the read | nothing consumed or sent | no Create, the row stays with account 30 |

**Negative controls:**

| Control | Result |
|---|---|
| Old head `7dfa382b` | C0 fails: the row stays frozen with no status read |
| M1 (published short-circuit removed) | C1 fails: the composer stays locked |
| M2 (mixed aggregated as expired) | C7 fails: a second Create under a new operation |

Android's three changed test files on this tree: **46/46**.

## Unchanged and carried

| Item | Result |
|---|---|
| Server paths | `backend-logic`, `shared`, `infra`, `rora-admin-portal`, `embed-worker`, `scripts`, `.github` equal server `85990d77` (0 diff lines; the merge `bd537b89` brings exactly my fold) |
| Bindings | integrity PASS **352** on this tree; `release.json` byte-equal to `85990d77`; `activationAllowed=false`; `checkLegalRelease` = the 4 inherited pre-seal issues; `legalArtifactGuard` 2/2 |
| Main, rooms, Reader, Look Into | not in the product delta (only the four Verse composers, the Showcase recovery copy and the two platform modules changed). The #1742 passes carry |
| #286 | no scan or review state added; the recovery copy speaks of confirmation only |
| Security | no new XSS sink, redirect, token or credential handling; every rendered message is a static client string. The recovery row now also keeps the submitted items' alt text, the same class as the draft text it already stored, scoped to the account |
| CI on the exact head | per android: Baseline `41379228136` and Secret Scan `41379228179` SUCCESS. Not independently readable from rora-Server (no token) |
| MAIN UI TOUCHED | none |

## Observations (P3, not blocking)

- **Mount-time copy:** when a composer opens with a frozen row and no files, `useComposerStages`' effect shows the generic "Publication is not confirmed… Check again before posting." even when the read already said published, stored or expired. The specific copy appears after Check again. It's conservative, not false, but the specific line could be shown at once.
- **No user exit from a persistent `unknown`:** frozen rows are now non-evictable. A state that never resolves keeps the media path of that composer fenced: a contract-string change on a future server, or lost access to the Verse. Text posts still work. The explicit exit from #1742 stays optional and was not added; the realistic states resolve on their own (the stage expires to 410).
- **The draft is kept after a confirmed recovery** (android's stated choice: the current draft may have changed). Reopening the composer restores text that is already posted, so a repost needs an explicit tap.
- `VersePostNotice.jsx:8`: the unreachable "This post is under review." branch is still there (the optional P3 from #1742).

## Limits

- I and C only. No phone, build, install or production access.
- The probe stubs React, so the effect paths (reconcile on mount and on pick) are read from source, not executed.
