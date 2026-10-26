# VERSE-B6S2 revision 2: server turn 3 (26 Oct 2026)

Task `server-continue-after-source` after server-source `d55c902b` (#784). Coordinator scope: the server halves of CP-05 (resources) and CP-06 (information and health), CP-08 W-2 (five attachments), and TERM-04. Branch `server/verse-b6-s2`; commit: see the handoff.

## 1. What changed

| Register ID | Server change | Contract | Proof |
|---|---|---|---|
| **LG-ALL-res-04** (L-9) | The library's first page carries `pendingMine`: the caller's own uploads still being checked, with the admission view (checking / awaiting review / refused). Never anyone else's | C6-S2-RES-PENDING | I |
| **LG-ALL-res-01** | Paging, search and filters proven server-side. The cursor is bound to the search (`422` with another one); pages may be short; managed images never appear. **No code change was needed: the gap is the client reading only the first 50** | C6-S2-RES-PAGING | I (passes on base too) |
| **LG-ALL-res-08, -10** | Attach, detach, create-with-placement and pack import answer `changedScopes` | C6-S2-RES-SCOPES | I |
| **LG-ALL-HOME-01, LG-ALL-INS-01** (L-11) | Rooms, pins and channel requests are `not_applicable` in Reader and Showcase. Channel Hub keeps its post counts: no gate refuses a Verse post there, so they can be real | C6-S2-METRIC-NA | I |
| **LG-ALL-DIAG-01** (S4) | The Reader/Showcase publication route now counts as "Publishing work". The observer used to drop it before the Reader's own write pattern was consulted | C6-S2-PUBLISH | I |
| **LG-ALL-DIAG-02**, O14 (S3) | `health.summary`: a verdict, monitoring freshness, checks freshness and recipe-worded signals. **Unknown whenever monitoring is stale**, so 287/287 missed can't read as fine. `coverage.lastCheckInAt` added. Still no score | C6-S2-HEALTH | I (pure) |
| **LG-ALL-AUD-07** (S5) | Fact: no `description` in the entry answer; About reads the recipe subtitle, then the tagline | C6-S2-ABOUT | C |
| **W-2** (CP-08) | Up to five attachments per Channel Hub message: API (0–5, slots 0–15, a typed 503 when v2 is absent, v1 for 0–1) and an **additive migration**: no DROP, no backfill, drift-guarded token patches, a rollback that refuses while multi rows exist | C6-S2-W2, `migrations-stage2.md` | I 9/9; **I-PG 25/25**; not applied |
| **LG-ALL-TERM-04** (S24) | Cause confirmed by test (ambiguous subaccount lookup → 404 on the per-viewer settings page). Client-only fix | — | I |

**Orphaned creation visuals** (my turn-1 limit) are **deferred with a disposition**. A replaced creation hero's Resource row stays stored and, since turn 1, can't be removed from the library. It damages nothing; it's retained bytes. The right home is the Design release path (`applyReleasedVerseDesignVisual`): retire the creation row when its URL leaves every slot. It needs the owner-config read and a reference test, so it waits for a CP-05 server turn with its own proof. The account-deletion purge still removes it with the owner.

## 2. W-2 in detail

- **Compatibility in both deploy orders:**

  | API | Database | Result |
  |---|---|---|
  | new | without the migration | 0–1 attachment: unchanged (v1); 2–5: `503 CHANNEL_HUB_MULTI_ATTACHMENT_UNAVAILABLE`, nothing written; a slot > 0 stage: the allocator's existing typed refusal |
  | old | with the migration | refuses > 1 by its schema; v1 is untouched |

  Old phone clients send ≤ 1 attachment, so nothing changes for them.
- **Byte access:** the live `get_channel_hub_attachment_access_target` only served the receipt's single `attachment_stage_id`. Without the patch, attachments 2–5 would have had no bytes. The proof shows all three served (M7).
- **Enabling:** android flips `maxFiles` to 5 only with the owner's live receipt. The live media-admission hold fires once per binding (cumulative admission). It isn't loaded in the proof; it's a release smoke check (`migrations-stage2.md`).

## 3. Tests and baseline

Full record: `stage2/evidence/s2-r2-turn3-tests.txt`.
- New tests:
  - `verseB6S2ResourcesAndHealth.test.mjs`: **18/18**. Base passes 4: the paging walk, a control and both TERM-04 cause tests.
  - `verseB6S2ChannelHubMultiAttachment.test.mjs`: **9/9** (base 0/9).
  - `channelHubMultiAttachmentPgProof.mjs`: **25/25**.
- Carried: integrity 63/63, fixtures 12/12 (5 fixtures gained additive fields; the drift test caught it and they were regenerated deliberately), governance 50/50, wall image 2/2, set 1 17/17.
- `verseB6S2ResourceIntegrityPgProof.mjs`: 44/44, after restating P3. It counted exactly 3 list statements, and the own-uploads read is a second, also-excluded list statement per call. P3 now requires every list statement to carry the exclusion (6/6).
- Two mid-turn catches, both fixed:
  - `channelHubReliableSendService.contract` pinned the model's `attachmentStageId`; the service now passes it beside the list. 14/14.
  - the P3 count above.
- Whole backend vitest: **2655/2661**, against 2616/2622 on base. The identical 6 inherited failures; no new failing file.
- Node contracts on the final tree, identical to base: send 14/14 and 5/5, attachment lifecycle 14/14, health 39/39, probes 44/44, worker health 8/8, analytics 43/43, interpreter 35/36, execution 145/149, Phase 6 39/39, R1 129/131, packs and the rest unchanged; freeze **9603/9603**; telemetry node test 17/17.
- Legal: re-bound `channelHub/attachments/attachmentSchemas.js`, `resources/verseResourceModel.js` and `resources/verseResourceService.js`. 4 inherited issues; `activationAllowed=false`.

## 4. For android (client)

1. **[res-04]** Show `pendingMine` at the top of the uploader's own list: "Being checked", or "A person checks this kind of file", or "Not accepted" for `refused`. Never "Resource created."
2. **[res-01]** Page with `nextCursor`; search with `q` server-side, not over the first 50. Keep the cursor with its search.
3. **[res-08/10]** Refresh the shelves named in `changedScopes`.
4. **[HOME-01/INS-01]** Hide `not_applicable` metrics; never draw 0.
5. **[DIAG-02, O14]** The Health page reads `health.summary` first (verdict, monitoring, checks, signals); everything else goes behind "Technical details".
6. **[AUD-07]** About uses the recipe subtitle, then the tagline (C6-S2-ABOUT).
7. **[TERM-04]** Replace "View Verse info" with About.
8. **[W-2]** Keep `maxFiles: 1` until the owner's live receipt. The contract is in C6-S2-W2.

## 5. Proposed register states

| ID | From → proposed |
|---|---|
| LG-ALL-res-04 | reported → **source-fixed** (server half) |
| LG-ALL-res-01 | reported → server contract proven; client-only |
| LG-ALL-res-08, -10 | reported → **source-fixed** (server half: `changedScopes`) |
| LG-ALL-HOME-01, LG-ALL-INS-01 | reproduced → **source-fixed** (server half) |
| LG-ALL-DIAG-01 | reported → **source-fixed** |
| LG-ALL-DIAG-02 | reproduced → **source-fixed** (server half: summary); live cause pending O16 |
| LG-ALL-AUD-07 | reproduced → contract settled; client-only |
| LG-ALL-TERM-04 | reproduced → cause confirmed (I); client-only |
| W-2 | open → **source-fixed** (API + migration written and proven); dependency-live needs the owner's grant |

## 6. Limits

- The W-2 migration is not applied (release only). The admission-hold trigger isn't covered by the proof (smoke at release).
- Orphaned creation visuals: deferred-with-disposition (§1).
- S3's live cause needs the O16 read: the one covered slot's `writer_id`.
- Custom roles in resource packs and Hybrid Club recipes are still a named limit (turn 2).
- No production access; no deploy.

**Skills used** (Impeccable `08d5b470`, local kit, text only):
- *clarify* › "Loading, empty, and success states": an empty state distinguishes failure and permissions from no data. Decision: `not_applicable` is a third state the client hides, never a 0; Health's verdict distinguishes "unknown" from "fine".
- *harden* › "Test error scenarios": network failure and concurrent operations. Decision: W-2 answers a missing function with a typed 503 and writes nothing; replay with another order is a conflict.

Validated by the new tests and the pgproof.
