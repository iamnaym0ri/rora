# VERSE-B6S2 revision 2: server turn 25 (26 Oct 2026), the CP-05 server-source

Task `server-continue` (exec `server-mvpnn6qd-59lnr`) on my server-progress #900 (`eacfbbce`).

**Coordinator:** publish ONE server-source on top of `eacfbbce` now. My CP-04 round-contract passed (#903), android is idle with increment 3 on the critical path, and the iMac's pass on `3c2f9194` binds to that round, not to this source.

**Commits:**
- turn 23: `67bdfec8`, `3c279eef`, `eacfbbce`;
- turn 24: `5fd6c47a`, the review;
- this turn: `471d20c6` (code, tests, fixture), then this report's commit, which is the published source.

## What this source carries

### (1) Everything in `eacfbbce` (turn 23; reports `cp-r2-turn23.md`, `cp05-contract-map.md`)

- CP03-FREEZE-WIN-02: `moduleDir` / fileURLToPath, W6/W7.
- SR-MIG2-LEDGER-01: the ledger names its DROP.
- C6-S2-PACKS (O10).
- C6-S2-SVC-OFFER (S11/O1).
- C6-S2-RES-LIFE (restore; P8b).
- C6-S2-LIFE (8 lifecycle fixtures from postgres:17).
- The design-visual fixtures.
- The whole-folder C6-S2-RS fixture check.

### (2) SR-PACK-GENERIC-01: the Verse Starter Kit is Channel Hub's (coordinator decision under O10)

- **Why:** the kit's words name a chat community's features: Channel Hub's own `pin-welcome` setup step ("Pin a welcome message"), moderators, "say hello", a co-host.
- **Change:** `compatibleRecipeKeys: ["channel_hub"]`. The archetype stays open; the recipe decides, so a Verse whose instance lacks an archetype isn't refused. The description is reworded. Version and items are unchanged, so earlier imports are untouched.
- **The decision's condition holds and is a test:** every supported recipe keeps at least one compatible pack. Reader, Showcase, Hearth, Open Hours, Collection Atlas and Discovery Loop each have their own.
- **Tests:**
  - `resourcePacksContract` **59/59**: the kit is compatible with `channel_hub` (with or without an archetype); incompatible with the six others and with a recipe-less Verse; imports into a Channel Hub Verse (Library only); refused for a recipe-less Verse with nothing written.
  - The file-backed contract's owner-only check now imports the kit into a seeded Channel Hub Verse. It still passes, and the file is 29/32 as before (inherited failures, identical).
  - Discovery and Atlas fail identically before and after.

### (3) SR-CP04-PG-ACCESS-01 and SR-CP04-PG-VREPORT-01: CP-04 rows get their D links (I-PG route, postgres:17)

Added to `verseB6S2CommandPanelWritesPgProof.mjs`. The request table is the live shape; the grants table and `approve_channel_access_request_v1` are sections 1–3 of the Stage 1 migration, read from the file verbatim.

| Check | Proves |
|---|---|
| X0–X2 | a member requests access to a restricted channel (201, reads back pending); a second pending request is 409 `REQUEST_PENDING` (still one) |
| X3 | a moderator can't decide (O9): 403, no write |
| X4–X5 | the owner approves: the request reads back approved by the owner, one active grant tied to it, one audit row. The same approval again is `replayed` with the same grant |
| X6 | the exact grant read: active (owner); a moderator is 403 |
| X7–X9 | a moderator can't withdraw (403, no write). The owner withdraws: the row reads back revoked with `revoked_at` (history kept), and the exact read says revoked. Withdrawing again is 404 `CHANNEL_GRANT_NOT_FOUND` with the row unchanged |
| X10–X11 | a re-request is declined (denied by the owner); the same decline is `replayed` with no write; approving a declined request is 404 `ACCESS_REQUEST_UNAVAILABLE` |
| V1–V3 (Reader **and** Showcase Verses) | a member reports the Verse itself through the route (201, `target_type:"verse"`); the duplicate; a non-member is refused with no write |

**Note:** the 403 for a non-owner access decision says "Only the verse owner can manage rooms" (`_requireVerseOwner`'s shared sentence). That's true about the owner and odd about rooms. The client words it from the status, so there is no change here.

### (4) SR-LIFE-CODE-01: Leave again is typed

`POST /rora/main/verses/leave` for a member who already left now answers `400 {message, code:"VERSE_ALREADY_LEFT"}`. The code is additive and the message is unchanged. `verseHubService.js` is re-bound in `shared/legal/release.json`, and the fixture `lifecycle.leave.already-left` is refreshed. L5 asserts the code.

### Contract map

`stage2/server/cp05-contract-map.md` now names the published contracts at `471d20c6` (S2-20 + S2-21) and lists the CP-04 rows' new D links. **Android builds increment 3 from this source.**

## Tests

Full record: `stage2/evidence/s2-r2-turn25-tests.txt`.

| Run | Result |
|---|---|
| `resourcePacksContract` | **59/59** |
| Panel writes I-PG (two runs) | **83/83**, 83/83. The same file on the `5fd6c47a` code: 81/83; only L5 and LF fail, as expected |
| Freeze on android `3c2f9194` + this backend | 9813/9813, operations 18/18, isolation 17 clean; scanner 24/24; Phase 6 39/39 |
| **Whole backend vitest** | **2870/2876**, the same 6 inherited failures |
| Legal | `verseHubService.js` re-bound; `checkLegalRelease`: the 4 inherited issues; `activationAllowed=false` |

Carried unchanged from turn 23: `verseB6S2Cp05Readiness` 94/94; resource integrity 55/55; design visual 31/31; scanner 24/24 from a checkout with spaces.

## Proposed register states

| ID | Proposed |
|---|---|
| SR-PACK-GENERIC-01 | reported → **source-fixed** (decision applied) |
| LG-ALL-res-10 (O10) | server half **source-fixed**; client: CP05-PACKS-COPY-01 |
| LG-C-members-12, CP04-GRANTS-UNAVAILABLE-01 | server **D link added** (X0–X11) |
| LG-ALL-mod-01, LG-R-mod-06, LG-S-mod-07 | server **D link added** (V1–V3, Reader and Showcase) |
| SR-CP04-PG-ACCESS-01, SR-CP04-PG-VREPORT-01 | reported → **done** (proofs) |
| SR-LIFE-CODE-01 | reported → **source-fixed** |
| Turn 23 items (CP03-FREEZE-WIN-02, SR-MIG2-LEDGER-01, LG-ALL-SVC-01, LG-ALL-res-06/-07, LG-ALL-LIFE-01, LG-ALL-AUD-04) | as proposed in turn 23; published now for the iMac's review |

## Limits

- Open, server: SR-ORPHAN-VIS-01 (replaced creation visuals) and SR-TEST-INH-01.
- Not captured as fixtures (the contracts are complete): POS, RFAV/RNOTES, PACKS, the links half of RES-SCOPES.
- No production access, deploy or environment change. Migrations #1–#4 are written, not applied.

**Skills used** (Impeccable `08d5b470`, text only):
- *clarify* › "Errors and permissions": a pack is offered only where its words are true, and "you already left" is a code, not a sentence to parse. **Decisions:** SR-PACK-GENERIC-01, VERSE_ALREADY_LEFT.
- *harden* › "Test error scenarios": every new database proof includes the refused actor and the repeat with no write (X3, X7, X9, X11, V3).

`MAIN UI TOUCHED: none` (the Leave route is Main's backend; its answer gains an additive code, and no Main UI changes). `VERSE DIRECTION: none this turn.`
