# VERSE-B6S2 revision 2: server turn 1 (25 Oct 2026)

Task `server-start` (CP-00 push, CP-01 code facts and contract bundle v1, CP-03 P0 integrity slice). Branch `server/verse-b6-s2`, base R `9a2ca7cc`; set 1 = `4cc22448` (work) + `3dd4e7cb` (context). Commit: see the handoff (this report's commit).

## 1. What this turn did

| Item | State |
|---|---|
| **CP-00** push the recovered Stage 2 branch | **done**: `4cc22448` + `3dd4e7cb` pushed (the agent socket held the key) |
| **S19** reconcile the set-1 audit with the canonical register | **done**: `stage2/cp-settings-audit.md` §6. Three set-1 statuses corrected (S-05 custom roles, S-17 resources, S-22 "View Verse info") |
| **CP-01** code-only facts S10, S11, S15, S18–S21, S23, S24 | **answered** (S19 = the reconciliation) |
| **CP-01** code halves of mixed items | **answered**: S3, S4 (partly), S6, S7, S12, S16, S22, S25, S26, S27. **Not this turn:** S5, S8 |
| **CP-03 P0** managed images and public-to-members | **source-fixed (server)**, with isolated and disposable-Postgres proofs |
| **CP-01** contract bundle v1 | **published** (`cp-v1`): result states, resources/media first slice, channel activity, recovered set 1 |

The facts are in `stage2/server/cp-facts-code.md`. The contracts are in `contracts.md` (C6-S2 bundle v1) and `shared/contracts/verseCommandPanel/v1/`.

## 2. CP-03: Resource Core integrity (server half)

### 2.1 Defects (reproduced on a real database)

- **LG-ALL-res-13 (P0, destructive).** The generic library listed the rows of three features:
  - member profile images (`channel_hub.profile`, Channel Hub and Reader);
  - Showcase work images (`gallery_showcase.work`);
  - creation design visuals (`verse_creation_visual`: hero, background, search).

  Any manager could edit, archive, attach or "Remove from library" one. `deleteResource` checked only the manager role, then soft-deleted the row and ran the purge, so the Work, the profile or the Verse design lost its image. **Base proof:** on `3dd4e7cb` the disposable-Postgres run soft-deleted the Work image, the avatar and the hero, and claimed a purge for each (`evidence/s2-cp03-resource-integrity-pgproof.txt`, negative-control section).
- **New: proposed `LG-S-res-14` (P0 privacy).** Found during the trace. A Showcase work image is a `members` Resource row; only the Work media gate knows that a Private Work's image must be refused even to a member. The generic routes ignored the Work:
  - `GET …/resources/:id`, `/access` and `/content`;
  - `/renditions/work.main` (it delegates to them).

  So any active member who had the id received the bytes. The list (members see `members` rows) handed out the id. **Base proof:** the vitest negative control serves those reads with 200.
- **LG-ALL-res-05 (privacy/truth).** Narrowing a Public file to Members or Owner only rewrote the row and left the bytes in the public bucket. The investigation read this as "world-readable"; the source is more precise:
  - the `/media` gateway serves a public-bucket object only while its row is `public` (`authorize_public_resource_media`), and the visibility change purges the edge cache (`media_cache_invalidation` trigger);
  - so after narrowing, anonymous gateway delivery stops, but the members it was narrowed to lose the file too (its access URL is the gateway URL);
  - copies already fetched, and any direct storage-origin URL, are outside Rora's control.

  Either way the change didn't do what the form said.
- **New: proposed `LG-ALL-res-15` (integrity).** A request could set server-owned metadata:
  - `metadata.authority` on create made a library row pose as a managed image;
  - a metadata replace on edit stripped a held file's `mediaAdmission` marker.

### 2.2 Repair (`backend-logic/verseArch/resources/`)

- `verseResourceService.js`:
  - `MANAGED_RESOURCE_AUTHORITIES` and `managedResourceAuthority(row)`;
  - the list excludes managed rows in the query, plus a defence-in-depth filter;
  - `updateResource`, `archiveResource`, `deleteResource`, `attachResource` and `attachOpenHoursCadenceResource` refuse them with `409 RESOURCE_MANAGED_ELSEWHERE {managedBy}` before any write or purge;
  - `getResource`, `getResourceAccess` and `getResourceContentTarget` answer 404 for a Showcase work image;
  - `updateResource` refuses public-bytes narrowing (`409 RESOURCE_VISIBILITY_NARROWING_REFUSED`) and reserved metadata keys (422), and keeps the stored reserved keys on a metadata replace;
  - `shapeResource` adds `managedBy`.
- `verseResourceModel.js`: `listResourcesForVerse({ excludeMetadataAuthorities })` → `.not("metadata","cs",{"authority":X})`. This is null-safe because `metadata` is `NOT NULL DEFAULT '{}'` (proved: P1). The tempting `metadata->>'authority' NOT IN (…)` would drop every library row (proved: P2 control).
- `verseResourceController.js`: refusals carry `details` (additive); a create with a reserved metadata key is refused before the upload is stored.
- **Unchanged:**
  - detach (removes a placement only);
  - every feature's own replace and discard path (the profile and Showcase intakes, Design visuals);
  - profile renditions, and a private Verse's creation hero served by the generic byte route its URL names;
  - the moderation path (`moderateResource`).
- **No migration, no new table, no authority relaxed.**

### 2.3 Proofs

| Proof | Kind | After | Base (`3dd4e7cb`) |
|---|---|---|---|
| `tests/verseB6S2ResourceIntegrity.test.mjs`: the real router over in-memory tables; storage, purge and streamer doubles; every refused write shows the row unchanged, no write, no purge, no deleted object | I | **63/63** | 13/63 (only the controls pass) |
| `tests/verseB6S2ResourceIntegrityPgProof.mjs`: the real service on disposable `postgres:17` with the repo's `verse_resources` migrations; every refused call issues **no write statement**, and each row's `xmin` and content hash are unchanged; the purge is observed in the database (`claim_media_removal_v1` stub) | I-PG | **44/44** | 6/44 |
| controls: an ordinary delete still soft-deletes and claims its purge; ordinary edit, archive and attach save; members → public widening saves and is served | I, I-PG | pass | pass |

Limit: the PG proof runs the service through `tests/helpers/pgRestSubset.mjs`, which translates the builder calls to the SQL PostgREST documents for them (`not.cs` → `NOT (col @> v)`). It doesn't prove PostgREST's own parsing. The same form (`.not(col, op, value)`) is used elsewhere in production (`mainController.js:237`, `inboxModel.js:182`, with `in`). **Release smoke:** one library list read answers 200.

## 3. Contract bundle v1 (`cp-v1`)

`contracts.md` → "C6-S2 bundle v1". The machine-readable files are in `shared/contracts/verseCommandPanel/v1/`:
- **C6-S2-RS** `result-states.json`: nine states (`navigated`, `confirmed`, `refused_invalid`, `refused_permission`, `stale`, `pending_review`, `partial`, `unavailable`, `uncertain`), with their server signals, presentation and an eight-step classification. Brief §3 CP-03 names seven; `stale` and `unavailable` are split out because they need different recovery (re-read vs. retry later).
- **C6-S2-RES-MANAGED**, **-NARROW**, **-RESERVED**: §2 above.
- **C6-S2-CHA**: the channel activity shape (S18).
- **Fixtures** (13 files): captured from the real router, controllers and serializers, with the real media admission writing to an in-memory ledger.
  - Cases: library list; text create (confirmed); PDF create (`pending_review`, human stage); image create (`pending_review`, automated); create with a failed placement (`partial`); delete (`confirmed`, with the `removal` block); the managed, narrowing, reserved-metadata and member-permission refusals; the work-gated 404; and channel activity, ok and read-failed.
  - `tests/verseB6S2ContractFixtures.test.mjs` byte-compares each fixture with a fresh capture and checks its classification: **12/12** (stable over repeated runs, clock frozen).

## 4. For android (client findings; register IDs in brackets)

1. **[LG-ALL-res-13, UX-ALL-resources-07]** Managed images no longer appear in the library.
   - If one is reached by id, show `error` from `409 RESOURCE_MANAGED_ELSEWHERE` and its `managedBy`.
   - Offer no edit or remove for a row whose `managedBy` isn't null.
   - The panel's client-side hiding (plan Phase 2) is no longer needed for safety; it still helps until R2 is live.
2. **[LG-ALL-res-05, UX-ALL-resources-04]**
   - Don't offer Members or Owner only for a Public file. Say "To limit it, upload it again for members, then remove this copy."
   - Show the 409 in place if it still happens.
   - Saves now get a receipt.
3. **[LG-ALL-res-04, L-9]** On an upload, read `pending` and `_moderation.admission.state`:
   - `checking`: "Uploaded. It's being checked.";
   - `awaiting_review`: "Uploaded. A person checks this kind of file before others can see it.".

   Never "Resource created." Fixtures: `resources.create.*.pending-review.json`.
4. **[LG-ALL-TERM-02, -RCPT-07, UX-ALL-RCPT-01]** Adopt C6-S2-RS at the command boundary, one receipt per operation and view. Fixtures name their state.
5. **[LG-C-recipe-03]** Read `data.summary.metrics` and draw only `state: "ok"` values. Replace the test fixture that mocks `data.metrics` with `channel.analytics.summary.*.json`.
6. **[LG-ALL-TERM-04, UX-ALL-SRCH-02]** Point "View Verse info" at the panel's About page. The legacy route is the per-viewer settings block (S24).
7. **[LG-ALL-LIFE-01, O6]**
   - After a confirmed archive, leave the Verse: entry answers 404 to everyone, owner included (S23).
   - The Danger zone says "You can restore it from Verse settings in Rora." Main's existing Restore; no Main change.
8. **[LG-C-members-13, proposed LG-C-members-14]**
   - The access-request copy must not promise a notification: none exists (S15).
   - Cap the note at 240 characters in the form (the server cuts silently).
9. **[LG-ALL-AUD-04]** The Leave copy may say 30 days (S10).
10. **W-4, unchanged:**
    - S2-CF-01 (owner note: owner only) [LG-ALL-members-08];
    - S2-CF-02 (refusal ≠ unconfirmed) [LG-R-recipe-02/03];
    - S2-CF-03 (adopt C6-S2-POS) [LG-ALL-design-03].

## 5. Proposed register states

| ID | From → proposed | Evidence |
|---|---|---|
| LG-ALL-res-13 | reproduced → **source-fixed** (server half; client half 1 above) | I 63/63, I-PG 44/44; base reproduces |
| proposed LG-S-res-14 (Showcase work image via the generic routes) | new → **source-fixed** | I (base serves 200) |
| LG-ALL-res-05 | reported → **source-fixed** (server refusal; client 2) | I, I-PG |
| proposed LG-ALL-res-15 (reserved metadata) | new → **source-fixed** | I |
| LG-R-recipe-02, LG-R-recipe-03 | reported → **source-fixed (server half)**: S2-R-NOTES, S2-R-FAV (`4cc22448`, now pushed) | I 17/17 (set 1) |
| LG-ALL-design-03 | reported → **source-fixed (server half)**: C6-S2-POS; client S2-CF-03 | I (set 1) |
| LG-ALL-members-07 | reproduced (A16/TEST) → reproduced, cause located (HTTP schema, S12); fix in CP-04 | C |
| LG-ALL-LOG-02 | reproduced → cause located (drift written on every owner read, S26); fix in CP-06 | C |
| LG-ALL-TERM-04 | reproduced → cause located (S24); client-only | C |
| LG-C-recipe-03 | reproduced → server shape confirmed with fixtures (S18); client-only | C, I |
| LG-ALL-DIAG-02 | reproduced → code half and hypotheses H1/H2 (S3); live half in the O16 bundle | C |

## 6. Live reads for the owner's O16 bundle (narrowed by the code halves)

These are read-only. No values of secrets: variable **names** only.
1. **S3:**
   - API service: is `DISABLE_PLATFORM_TELEMETRY_WRITERS` set?
   - `platform_heartbeats`: `max(tick_at)` and distinct `writer_id` over the last 24 h;
   - `platform_probe_observations`: `max(observed_at)`;
   - Railway logs: "Platform heartbeat write failed" and "Platform probe cycle threw";
   - the runtime role's privileges on both tables.
2. **S10:** does a Railway cron run `backend-logic/scripts/purgeVerseSubaccounts.js`?
3. **S16 / W-1:** `media_admissions` for the resources behind works 3485, 3486 and 3487 (state, hold stage, hold reason), and the media worker's last release.
4. **S7 / S2-SH-CFGCORE-01:** is `VARIANT_CONFIG_CORE_ROUTES_ENABLED` set?
5. **S25 (sizing, now harmless):** managed rows per authority per Verse.
6. **S26:** "Recipe drift detected" rows per Verse.

## 7. Tests and baseline

Full record: `stage2/evidence/s2-r2-turn1-tests.txt`.
- Whole backend vitest: **2576/2582**, against 2489/2495 on base. The same 6 inherited failing tests; no new failing file (`legalRelease.test.mjs` fails only on the base archive: ENOENT, environmental).
- Resource contract scripts: identical to base (R1 129/131, private storage 30/33, packs 56/56, file-backed 29/32, Discovery Loop 24/29, Collection Atlas 20/24). The six test doubles gained the `not(…, "cs", …)` filter the list now uses.
- Command freeze: **9603/9603**.
- `commandPanelPhase4.contract.mjs` aborts on both sides at one source-text assertion. Classified as an obsolete assertion (the delete's removal block changed with the purge). Not renamed PASS.
- Legal: re-bound `verseResourceController.js`, `verseResourceModel.js` and `verseResourceService.js`. `checkLegalRelease` shows its 4 inherited issues, `activationAllowed=false`; `legalArtifactGuard` 2/2.

## 8. Limits and next turn

- **CP-04 server, next:** custom-role assignment through the HTTP schema (S12); report target summaries and the operator restriction projection (S20); the O7 rank rule; the governance contract (bundle part 2).
- **CP-06 server:** drift recorded only on change (S26); recipe-applicable metrics `not_applicable` (L-11); S4, S5, S8.
- **CP-05 server:**
  - O10 compatibility for the community-flavoured "Verse Starter Kit" (S27);
  - a recipe-aware services offer with O1 (S11);
  - orphaned creation visuals (a replaced hero's row stays stored and is now unmanageable from the library; a Design-side cleanup is the right home).
- **W-2:** adopt or correct android's five-image contract (bundle part 6).
- The managed-image guard needs R2 live. Until then, the live R behaves as before (the client should keep hiding managed rows).

**Skills used** (local kit copy `/home/iamnaym0ri/projects/rora-verse-design-kit-2026-10-18/extracted/rora-verse-claude-design-kit`, Impeccable pin `08d5b470` per its `downloads.json`; read as text only):
- *clarify* › "Errors and permissions" (what failed, why, how to recover; no internal code as the primary message). Decision: every new refusal carries an `error` sentence that names whose image it is and where to change it, plus a `code` and `details` for the client's logic. Artifact: `resources.refused.*.json`.
- *harden* › "Assess Hardening Needs" › "Test error scenarios" (400/401/403/404/500, rate limiting, concurrent operations, network failure). Decision: C6-S2-RS gives each of these its own state (`refused_invalid`, `refused_permission`, `unavailable`, `stale`, `uncertain`), so none reads as success or as an unknown. Artifact: `result-states.json`. Validation: the fixture test classifies every captured answer.
