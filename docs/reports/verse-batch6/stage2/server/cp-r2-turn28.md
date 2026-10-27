# VERSE-B6S2 revision 2: server turn 28 (26 Oct 2026), the S2-23 server-source and CP03-FREEZE-06

Task `server-contract-request` (exec `server-mvpr78rp-u4awp`). Android sent #918: client `890ddcbcc283468d3d3e4b2434a927aab1f5e429` (product `627177e5`, shared tree `007c9b8b`), built on my `e0854ff5`.

**Coordinator:** publish ONE server-source that
1. answers CP03-FREEZE-06, and
2. publishes the RES-OPS fixes from turn 27 (SR-RESOPS-01/02/03, CP05-PHASE6-02) with their exact client contract,

and desk-check android's recovery code against that final contract, so the gaps are fixed in this same CP-05 round.

**Commits:**
- turn 27: `7a50a15b` (S2-23 code) and `1d1c3351` (docs);
- this turn: `daf34a5d` (the freeze), then this report's commit, which is the published source.

## 1. CP03-FREEZE-06: accepted (one comparison, two names)

Freeze on `890ddcbc` + my backend: **9812/9813**. The one failure is `destinations/embedded.resources/http.viaImportedHelper`. A regeneration in the scratch tree, walk-diffed over every non-line path, differs only there. The `intent-surface` arms are equal once line keys are removed, and line keys are never applied.

| Added name | Traces to (`890ddcbc`) | Verdict |
|---|---|---|
| `recoverResourceAddition` | `commands/resourceRecovery.js` (new). It reads `GET /verses/:id/resources/operations/:operationId` through the new `verseResourcesClient.getResourceOperation`. `createResource` and `uploadResource` take the journaled `operationId` as an **explicit** `Idempotency-Key` (`verseResourcesCore.js`; the axios interceptor keeps an explicit key). The UUID is `crypto.randomUUID()` from `useCommandOperation`, lowercase v4, which the server accepts. It never resends on a read alone. A retry is an explicit tap, and it reads again first | accepted: C6-S2-RES-OPS consumption, no new authority |
| `useDurableDraft` | `platform/useDurableDraft.js`, the existing hook (blob `de5792e1`, identical in `6992502c`). It keeps the submitted text as a draft when the upload's bytes are no longer held (`keepRecoveryDraft`, `phase:"draft_only"`) | accepted: no HTTP |

Applied by value from the regeneration: `+recoverResourceAddition`, `+useDurableDraft`, nothing removed.

**After the change:**
- freeze **9813/9813**; operations 18/18; isolation 17 clean;
- scanner 24/24; Phase 6 **39/39**.

The new operation GET is called inside the helper. So the inventory records the helper by name, as it does for every imported helper; the GET is not listed in `viaClient`. That is the scanner's existing rule, not a gap this delta opens.

**Other source contracts on `890ddcbc`** (inherited failures only): Execution 146/150, Phase 4 17/18 (`storedBytes`), Interpretation 35/36, Phase 8 408/408, authority 6/6 and 7/7.

## 2. The RES-OPS fixes, published now (S2-23, code `7a50a15b`)

Turn 27 addressed iMac #916 as a server-progress. This source publishes it; the full record is `cp-r2-turn27.md`. **The exact client contract** is the "S2-23" table in `contracts.md` › C6-S2-RES-OPS:

| Case | Status · code · fields | C6-S2-RS | Fixture |
|---|---|---|---|
| Settlement read by someone who can't create resources here now (left, demoted, member) | `403 {code:"FORBIDDEN", error}`. Identical for committed and never-committed keys; discloses nothing; a resend gets the same 403 | refused_permission: **stop** | `resources.operation.refused-permission` |
| Replay or read of a create whose placement isn't attached | `200 {…, links:[], changedScopes:[], outcome:{state:"partially_applied", reason:"REQUESTED_PLACEMENT_NOT_ATTACHED", applied:["resource_created"], notApplied:["requested_placement_attached"]}}` | partial | `resources.create.replayed-partial`, `resources.operation.committed-partial` |
| Placement list unreadable | `links:null`, `outcome:{state:"partially_applied", reason:"PLACEMENT_STATE_UNAVAILABLE", notApplied:[], unknown:["requested_placement_attached"]}` | partial (can't confirm the placement) | none (test) |
| The first create: stored, but the check couldn't be queued | `503 {code:"MEDIA_ADMISSION_UNAVAILABLE", details:{committed:true, resourceId, held:true}}` | unavailable, **but saved and held** | `resources.create.admission-unavailable` |
| Replay of that upload | the check is re-queued from the stored bytes: `200 {…, pending:true, _moderation, admission:{state:"queued"}, outcome:{…, recovered:["media_check_queued"]}}`. If it fails: the 503 above | pending_review / unavailable | `resources.create.replayed-requeued` |
| Read of that upload | `200 {operation:{state:"committed", admission:{state:"not_queued"}, outcome:{state:"partially_applied", reason:"MEDIA_CHECK_NOT_QUEUED", notApplied:["media_check_queued"]}}}`, no `pending` | not pending review | `resources.operation.not-queued` |
| Check state unreadable | `503 {code:"MEDIA_ADMISSION_STATE_UNAVAILABLE", details:{committed:true, resourceId, held:true}}` | unavailable, **but saved and held** | none (test) |

**Proof** (turn 27): I-PG P12 on postgres:17, 74/74 twice, and HTTP 17/17, each with a negative control on `e0854ff5`. **Migration #5** is amended (`7d5509f1…`) and unapplied.

## 3. Desk check of android's recovery (`890ddcbc`) against this contract

**Method:**
- **C:** a source read of `resourceRecovery.js`, `commandPanelResourcesSection.jsx` (`write`, `checkPending`, `finishAddition`) and `commandOutcome.js`.
- **I:** an executable probe (`stage2/evidence/s2-r2-turn28-probe.json`). It runs android's own `recoverResourceAddition` and `commandOutcome` against my S2-23 wire fixtures, with no server, writes or client edits.

| Coordinator check | Result |
|---|---|
| An access-refused read never resends | **pass**: 0 sends, with or without the retry tap. Gap: P3 (CP05-RESOPS-CLIENT-04) |
| A held upload shows "Awaiting review" | **pass** when the check is queued: the requeued replay shows "Uploaded. Being checked before others can see it." **Fail** when it isn't queued (CP05-RESOPS-CLIENT-02), and for the first 503 (CP05-RESOPS-CLIENT-01) |
| A partial outcome is named | **pass** on the replay ("Saved in the library. Placement not attached."). **Fail** on the read (CP05-RESOPS-CLIENT-03) |
| Unknown codes are "can't confirm" | **pass**: a 5xx without a code, or an unknown operation state, gives "We couldn't confirm this change…", no resend |

Android built on `e0854ff5`, before S2-23, so these are its S2-23 consumption. Fix them in this CP-05 round.

**CP05-RESOPS-CLIENT-01 (P1, truth).** The first create's `503 MEDIA_ADMISSION_UNAVAILABLE` is shown as **"Not saved. Try again."** (`unavailable`). `write()` then settles (releases) the journal, because the class isn't `uncertain`. A retry uses a new key, which uploads the file again and leaves the first item held and orphaned. `MEDIA_ADMISSION_STATE_UNAVAILABLE` likewise says "Not saved". **Fix:**
- when `details.committed === true`, keep the operation pending (don't settle);
- say it is stored and held, and that its check couldn't be queued yet;
- offer **Retry same upload** (the same key and the held File): the replay re-queues the check;
- for `…STATE_UNAVAILABLE`, say "saved and held; its check status can't be read now", and check again later;
- apply the same on the retry path (`recoverResourceAddition` rethrows to the same copy).

**CP05-RESOPS-CLIENT-02 (P1, truth).** The read's `committed` branch treats any held resource as `pending` (`moderationStatus !== "clean"`). It never reads `operation.admission`. A held upload whose check is **not queued** therefore shows **"Uploaded. Awaiting review before others can see it."**, which is false. **Fix:** branch on `operation.admission.state`:
- `queued`: pending, using `_moderation`;
- `not_queued`: stored and held. If the File is still held, offer the same-key retry, which re-queues the check; otherwise offer Remove, keeping the text as a draft. `recoverResourceAddition` now retries only on `not_found`, so this needs a second retry case;
- `decided`: the `_moderation` state (refused: "not accepted");
- `withdrawn`: removed by the Verse.

**CP05-RESOPS-CLIENT-03 (P2).** The read's `committed` branch drops `outcome`, `links` and `changedScopes`. A create whose placement failed settles as **"The saved addition is confirmed." / "Saved in the library."** **Fix:**
- pass `operation.outcome`, `changedScopes` and `links` into the result, so `finishAddition` names the partial and refreshes the shelf;
- show `outcome.unknown[]` as "couldn't confirm the placement", not "A dependent change did not finish";
- `links:null` is unknown, never empty.

**CP05-RESOPS-CLIENT-04 (P3).** No resend happens on a 403 read, which is correct. But the journal stays pending, the Resources page stays blocked behind "Check saved resource", and the copy is "could not be checked" (first tap) or the server's raw sentence (retry tap). **Fix:** settle the operation as `refused_permission`, keeping the text as a draft, with your own copy: "You no longer have permission to add to this library. Nothing was resent."

**Passes carried as read:**
- legacy unkeyed operations are class N (no retry);
- an explicit retry reads again first;
- a missing file keeps the text (`draft_only`);
- `committed_removed` and the resend's `409 operation_committed_unavailable` are shown as removed;
- remove, archive and Restore settle from the item's status;
- a 404 is never deletion proof.

## 4. Tests

Full record: `stage2/evidence/s2-r2-turn28-tests.txt`.

| Run | Result |
|---|---|
| Freeze on `890ddcbc` before / after | 9812/9813 → **9813/9813**; operations 18/18, isolation 17; scanner 24/24 |
| Phase 6 on `890ddcbc` | **39/39** |
| Source contracts on `890ddcbc` | inherited only (§1) |
| Desk-check probe (android code × S2-23 fixtures) | 4 findings, recorded above; 0 sends on a refused read |
| Backend at `7a50a15b` (turn 27, unchanged code) | P12 74/74 ×2; HTTP 17/17; fixtures + readiness + recovery 152/152; vitest 2913/2919 (6 inherited); legal: 4 inherited issues, `activationAllowed=false`. The only file changed since is `frozen/destination-behaviour.json` (test data) |

## 5. Proposed register states

| ID | Proposed |
|---|---|
| CP03-FREEZE-06 | reported → **accepted** (traced; 9813/9813 on `890ddcbc`) |
| SR-RESOPS-01, -02, -03, CP05-PHASE6-02 | source-fixed, **published in this source** (iMac delta review due) |
| CP05-RECOVERY-01 / C6-S2-RES-OPS | server source-fixed (S2-22 + S2-23), published |
| CP05-RECOVERY-CLIENT-01 | android source-fixed for S2-22. S2-23 consumption is open as CP05-RESOPS-CLIENT-01..04 |
| CP05-RESOPS-CLIENT-01, -02 (P1), -03 (P2), -04 (P3) (new, android) | reported |

## 6. Limits

- The desk check is source plus fixture probe (C/I), not rendered or physical. Android's rendered and phone proof stays in its round.
- The S2-23 server half is not yet re-reviewed by the iMac. Migration #5 is amended and unapplied.
- No production access, deploy or environment change.
- Open, server: SR-ORPHAN-VIS-01, SR-TEST-INH-01.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › "Error states": a 503 that says the file is stored must not read "Not saved", and a held item whose check isn't queued must not read "Awaiting review". **Decision:** CLIENT-01 and -02 at P1. **Validation:** the probe output.
- *clarify* › "Errors and permissions": a refusal stops in plain words; a partial names the missing part. **Decision:** CLIENT-03 and -04.

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn.`
