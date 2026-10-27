# VERSE-B6S2 revision 2: server turn 14 (26 Oct 2026), server-progress

Task `server-continue` (execution `server-mvouv1c0-4l4zg`), after server-progress #849. The coordinator approved one more bounded turn on `d3a9cf4a` while android builds the DESIGN GATE round. It asked for `server-progress`, not a new `server-source`.

Scope: the two database proofs left in #849:
1. **LG-ALL-design-02**, the upload/admission half;
2. **LG-R-recipe-03**, the curator write.

Rule: tests and proof code only, unless a proof exposes a real defect.

**Commits:**
- `8e0e1693`: the curator proof;
- `74f50e47`: **a product fix the design proof exposed** (§2);
- `a9d4c9d3`: the design proof and a harness fix;
- then this report's commit.

**Machine:** `/` 15% used (813G free); `/dev/shm` 0%.

## 1. LG-ALL-design-02: the search image, upload to live, on one database

`tests/verseB6S2DesignVisualUploadPgProof.mjs`: **30/30** on embedded Postgres, with the repository's Config Core chain.

**The lane production takes.** `authorityAwareWriters` is on (per live `/health`), and the Verse is made canonical by the production cutover (`canonicalizeVerse`).

### What is real and what is a double

| Step | Real | Double or supplied |
|---|---|---|
| Route | the handler `updateVerseDesignVisual`, behind the route's real multer `fileFilter` (type set and `Idempotency-Key` attempt key) | busboy's multipart parse is skipped |
| Upload | `uploadToBucket` → `stageMediaUpload`; `reserve_media_upload_v1`, `finish_media_upload_v1` (2026-09-10) and `register_media_upload_alias_v1`, with `owned_media_objects` and `media_upload_stages` | **storage:** an in-memory byte store that records each object in `storage.objects` (the row `finish` checks) and a private `storage.buckets` row |
| Admit | `admitVerseVisual` → MEDIA_SAFETY 01 `media_admissions`, with the 04 write guard (slot target check), job and supersede triggers | none |
| Screen | the worker's database path (08): `media_safety_claim_jobs_v1` → `media_safety_apply_automated_decision_v1` → 07 `media_safety_release_v1` / `install_slot_v1` → the 06 outbox | **the screening result is supplied** (no classifier runs) |
| Deliver | `drainReleaseOutbox` over the 06 claim, record-effect and complete functions; the Verse handler → `applyReleasedVerseDesignVisual` → `updateVerseAdminConfig` → a Config Core revision | the realtime emit and the CDN dispatch are recorders |
| Neighbours | none | `account_is_hidden` and `media_account_unavailable_v1` answer false; the policy, subject-state, job, event and child-safety tables are minimal |

### Results

| Check | Result |
|---|---|
| **U1** owner upload | `202 pending`, with the checking view. Storage holds one object under `verse/<id>/design/search/`. The stage reads back `stored` with the stored bytes' digest. The owned object carries its alias. **One admission:** `verse_visual`, `<id>:browseAnimationUrl`, `checking`, whose object is that stage and whose target is the Verse's `showcase.browseAnimationUrl` (canonical form, no previous value). **One job.** The live config is unchanged |
| **U1b** the same request again with its `Idempotency-Key` (lost answer) | `202`, the same admission; no second storage write; one stage, object, admission and job; the alias once |
| **U2** owner GET while it is checked | the live slot is empty; `pending.search` is `checking` |
| **U3** refusals | a non-owner (403), an unknown slot, no file, a text file (the route's filter), bytes that aren't the PNG they claim (400 `invalid_media_bytes`), and `refuse_new` (503): **no storage call, object, stage, admission or job** |
| **U4** screening releases it | `released`, delivery `slot`. The canonical Verse is **not** installed by the database (`installed:false`, `canonicalWriter:true`). The stage is published. One outbox row and one `cleared` event. Still revision 1 |
| **U5** the drainer delivers it | **Revision 2** carries the image in its config and projection; the frozen `builder_config` is untouched. The row is done, with its effects recorded. **The owner's GET shows it live on the approved media path** (§2) and nothing pending |
| **U6** a second drain | claims nothing; the revision is unchanged |
| **U7** a second image refused by screening | the live image stays; the GET shows `refused` with its reason; no outbox row; the stage is never published |
| **U8** two uploads before screening | the first is superseded and its job skipped; only the second is released and applied (revision 3) |
| **U9** the position guard (§2) | it accepts the GET's projected URL as `expectedUrl`, refuses another image with 409, and its `currentUrl` is projected |

**What this proof still doesn't cover:**
- the multipart parse;
- the real storage service;
- the classifier;
- a legacy (non-canonical) Verse, where `install_slot` writes `builder_config` itself.

## 2. Defect found and fixed: the design visuals GET answered the private storage origin

**Defect.** `GET /verses/:id/design/visuals` returned `showcase.heroImageUrl`, `backgroundImageUrl` and `browseAnimationUrl` exactly as stored. The upload path stores canonical storage-origin URLs (`<SUPABASE_URL>/storage/v1/object/public/…`), like every config image. Every other Verse read projects them to the approved media path; this one didn't. The Command Panel draws these values into `backgroundImage: url(…)` (`commandPanelDesignSection.jsx`), so its live-image previews named private storage.

- **Reproduced:** U5 and U7 fail on the unfixed handler (evidence §1a).
- **Phone effect: not observed by me.** It should show as a blank current-image preview in the Design section on both phones. The iMac and android can confirm on device.

**Fix (`74f50e47`, `verseService.js` only):**
- `showcase` goes through `projectMediaDeep`, which is the identity when media references aren't configured.
- `planVerseDesignVisualPosition` compares `expectedUrl` in canonical form, so the projected URL still matches. Its 409 `currentUrl` is projected.
- **The client needs no change:** it renders what the GET answers, and it sends no `expectedUrl` today.
- **Contract:** C6-S2-POS "URL form", revision **S2-13**.
- **Release proposal:** §4.
- **Legal:** re-bound `verseService.js` only; the same 4 inherited issues; `activationAllowed=false`.

**Harness fix.** `pgRestSubset` now sends an array written into a json/jsonb column as JSON, as PostgREST does. Before, pg sent `media_admissions.objects` as a Postgres array literal. Every other proof that uses it is unchanged: 13/13, 6/6, 6/6, 53/53, 62/62.

## 3. LG-R-recipe-03: the curator write on a database

`tests/verseB6S2ReaderCuratorPgProof.mjs` (**6/6**, postgres:17, `8e0e1693`) runs the real `readerRoutes` handlers:
- **C1:** `PATCH …/reader/curator/me` by the owner reads back, and the notes are kept.
- **C2:** a member gets `403 READER_PUBLICATION_FORBIDDEN`, with no write.
- **C3:** an over-long bio or an unsafe link is refused (400), with no write.
- **C4:** `PUT …/reader/curator/favourites` saves. An archived work (409) and four works (400) are refused, with no write.
- **C5 (S2-R-FAV):** after an archive, the answer drops the stale favourite and the stored list is kept.

## 4. Tests

Full record: `stage2/evidence/s2-r2-turn14-tests.txt`.
- Design upload proof **30/30** (27/29 before the fix); curator 6/6.
- Every proof that uses the helper: as above.
- `verseB6S2CommandPanelSettings` 17/17; `verseNativeVisualSettings.contract` 7/7.
- **Whole backend vitest: 2757/2763**, the same 6 inherited failures as turn 12.

## 5. Proposed register states

| ID | From → proposed |
|---|---|
| LG-ALL-design-02 | release half proven → **server write proven end to end on a database (I-PG route)**: upload, admission, screening release, delivery and read back; refusals write nothing |
| S2-DVIS-URL-01 (new, server) | found → **source-fixed** (`74f50e47`): the design visuals GET answers the approved media path. Physical confirmation (the current-image previews) is the iMac's or android's |
| LG-R-recipe-03 | server half source-fixed (I) → **curator write proven on a database (I-PG route)** |

## 6. Limits and next

- **Next on the critical path:** the round-contract review of android's DESIGN GATE client-round when it lands. C6-S2-DECL stays prepared, not applied, until android's CP-07 round.
- **Left:**
  - the stored-manifest recompile decision (owner, at release);
  - E2;
  - the W-2 smoke;
  - the Phase 4 assertion;
  - S2-SH-CFGCORE-01.
- **This turn:** no production access, deploy or environment change. Migrations #1–#3 not applied.

**Skills used** (Impeccable `08d5b470`, text only):
- *harden* › "Edge Cases & Boundary Conditions":
  - a lost answer resent with its key;
  - two uploads racing to one slot;
  - a refusal after a live image exists.
  - **Decision:** each is proven to leave one stage, one admission and the right live value, not assumed.
- *clarify* › "Errors and permissions": the owner sees why an image isn't live (`refused`, with its reason). **Decision:** U7 asserts the reason reaches the owner's view.

`MAIN UI TOUCHED: none.` `VERSE DIRECTION: none this turn` (the GET fix changes no look, only the URL form a preview loads from).
