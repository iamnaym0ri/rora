# VERSE-B6S2 revision 2: server turn 13 (26 Oct 2026), server-progress

Task `server-continue-after-source` after server-source `d3a9cf4a` (#845). The coordinator asked for **`server-progress`, not a new `server-source`**, because android is building the DESIGN GATE round on `d3a9cf4a` and the iMac is reviewing it.

Scope (the carry from #130):
1. the LG-S-recipe-02 (O13) declaration;
2. whether design-02 and LG-R-recipe-03 are done or left;
3. the CP-09 database gaps.

Commits: `e02f653f`, `58d1ed2d`, then this report. **No product code changed.**

Machine: `/` 15% used (815G free), `/dev/shm` 0%, memory 6.4Gi available.

## 1. LG-S-recipe-02 (O13): a prepared declaration delta, not applied

`stage2/server/decl-deltas/cp07-declarations.patch` covers the three C6-S2-DECL items:
- **O13:** Showcase `operationalControls` gains three groups, each pointing at commands the client already has. They are links into the wall's own operations, so there is no second management surface and no new endpoint:
  - `wall-identity` (`showcase:edit-statement`, `showcase:share-wall`);
  - `works`, "Works, series and featured" (`showcase:open-works`, `showcase:open-sets`);
  - `materials` (`showcase:open-materials`, `showcase:add-material`).
  A series is a label on each work, and featuring is the work's own action.
- **Showcase moderation:** `false → true` (owner O1).
- **LG-C-recipe-05:** the Channel Hub Create room and Create channel name fields lose `autoFocus`.

**Checked without applying it.** `tests/verseB6S2DeclarationDeltaCheck.mjs` (**11/11**) patches a scratch copy and compiles with the real compiler:
- every payload stays valid;
- the Showcase controls and moderation change as intended;
- Hub `autoFocus` goes from 2 to 0;
- Reader is unchanged;
- **the stored recipe hash is unchanged, so applying it records no drift.**

**Compatibility:**
- **Freeze-neutral:** 9603/9603 on android `047c0189`, both with and without the patch.
- **Stored manifests:** a Verse's stored payload is served while it is valid and revision-matched, so existing Verses take the declarations on their next compile; new Verses get them at creation. Recompiling every existing Showcase or Hub Verse at once would be a row rewrite: an owner decision at release, not done here.
- **Applying it:** with android's matching round, as C6-S2-DECL says.

## 2. Statements

| Item | Done or left |
|---|---|
| **LG-ALL-design-02** (search image) | **Release half done:** `verseB6S2AdminConfigRoutePgProof` V1–V3 (at `d3a9cf4a`) — a released admission is applied through the route and read back; an unverified URL is refused; a changed slot is kept. **Upload/admission half: LEFT.** It needs a storage double for `uploadToBucket` plus the MEDIA_SAFETY admission and release functions on one database |
| **LG-R-recipe-03** (curator profile) | **Server fixes done in set 1:** S2-R-FAV (`verseB6S2CommandPanelSettings`, I 7/7, `4cc22448`). The curator write is carried from Stage 1 (R-11, I). **No database proof: LEFT** |

## 3. CP-09: Reader and Showcase creation on a database

`tests/verseB6S2WorkCreatePgProof.mjs` **6/6**, on postgres:17 with the live table shapes and the live functions (md5-checked against the 21 Oct capture). It runs the real writer (`sharedModels.createVersePost`) with the real B5 operation identity (`requestOperation`):
- **W1, a keyed Reader create:** the row and its receipt read back.
- **W2, a resend:** returns the original, still one row and one receipt.
- **W3, the same key with a changed body:** `409 idempotency_conflict`.
- **W4, a keyed Showcase create:** the title and series read back, with its receipt.
- **W5, an unkeyed create:** goes through `create_verse_post`, with no receipt.

The route layer in front (authority, screening, the Showcase image binding) stays proven in memory (I). The inventory is updated.

## 4. Proposed register states

| ID | From → proposed |
|---|---|
| LG-S-recipe-02 | reported → **prepared** (C6-S2-DECL patch, checked 11/11; applied with android's round) |
| LG-C-recipe-05 (server half) | reproduced → **prepared** (the same patch) |
| LG-R-recipe-01, LG-S-recipe-01 | server write proven in memory → **creation proven on a database (I-PG service)**; the route layer stays I |
| LG-ALL-design-02 | release half proven; **upload half left** |
| LG-R-recipe-03 | server half source-fixed (set 1, I); **database proof left** |

## 5. Limits and next

- **Next on the critical path:** the round-contract review of android's DESIGN GATE client-round when it lands.
- **Left:**
  - the search upload/admission half on a database;
  - a database proof of the curator write;
  - the prepared delta's application (with android's round);
  - the release-time owner decision on recompiling stored manifests.
- No production access, deploy or environment change. Migrations #1–#3 not applied.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › "Edge Cases & Boundary Conditions": measure a change's effects before applying it. Decision: the declaration delta stays a patch, checked for validity, drift, freeze and stored-manifest reach.
- *harden* › retries: a resend with the same key and a changed body is refused, not merged. Proven on the live trigger (W3).

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn.`
