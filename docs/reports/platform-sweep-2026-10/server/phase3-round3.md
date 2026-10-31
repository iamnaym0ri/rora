# PLATFORM-SWEEP Phase 3, revision 3: the child-safety build (server)

Manifest revision 3 (batch brief Part 5: the owner's child-safety addendum of 30 Oct, with its coordinator note). The base is the Round 2 carry server-source `1bc24f8a` (#1401; `phase3-round2.md` §50).

Proof labels: **source** (code read), **fixture** (real code on generated inputs), **disposable DB**, **installed**, **live**. Nothing in this file is live.

## 1. CS-1 chunk 1 (PS-SAFE-API-906, P0): everything that can carry an image reaches pipeline L1

### 1.1 What existed (source)

- **The known-content stage** (`mediaArch/knownContent/admissionStage.js`) sent only images, animated images and videos to the matchers. PDF, audio and text answered `class_not_scanned`.
- **Which surfaces admit which types.** Every upload stages through one of three calls, all into the stage:

  | Entry point | Surfaces | Types (`shared/mediaClasses.js` `SURFACE_MIME`) |
  |---|---|---|
  | `shared/stagedMediaUpload.js:80` (`stageMediaUpload`, `stageMessageAttachmentUpload`) | Main posts and profile media (`shared/mediaUpload.js:24`), Verse resources (`shared/resourceStorage.js:111`), Main DMs (`roraArch/services/mainMessageAttachments.js:117`), Look Into (`roraArch/services/lookIntoMessageAttachments.js:95`) | posts: images + MP4/WebM; chat: images + MP4/WebM/MOV; **resources: images + PDF + text**; profile: images |
  | `verseArch/channelHub/attachments/attachmentService.js:144` | Channel Hub attachments | **images + PDF + text/plain** |
  | `shared/operatorMediaUpload.js:18` | operator imports (`shared/mediaUpload.js:23`) | the legacy byte checks |

- **So PDFs reached storage on two surfaces without L1.** They were then held for a person (the database's `unsupported_media_class` hold): a person looked at a PDF that no automated check had seen.
- **No surface admits audio today.** No parser lists an audio type (the D-010 decision). The audio scan below covers audio wherever a surface admits it later; turning audio on stays the owner's decision.
- **Videos** were scanned as files: Shield samples frames. Cover pictures inside the container were never extracted.

### 1.2 The design

- **One explicit scan list** (`parts/scanPlan.js` `SCAN_PLAN`). Every type the media-class table knows has a plan: `direct`, `video`, `pdf`, `audio` or `text`. A type off the list is refused (`unsupported_media_type`) before anything is scanned, so archives, office documents, SVG and HEIC never enter.
- **An isolated parts worker** (`parts/partsWorker.mjs`, run by `parts/extractParts.js`):
  - it is a separate Node process per file, one at a time with four waiting; the environment holds only PATH and LANG, and the file arrives on stdin;
  - **limits:** the time limit kills the worker; resident memory is read from `/proc/<pid>/status` every 50 ms and killed above its limit; total output is capped;
  - **parts:** every part is decoded and re-encoded by sharp to a flattened RGB JPEG with the long edge bounded, so the matchers never see the file's own encoding.
- **PDFs:**
  - **The engine:** `@hyzyla/pdfium` 3.0.0, a WebAssembly build of PDFium (MIT wrapper; PDFium is BSD-3-Clause/Apache-2.0). It needs no native build.
  - **What reaches the matchers:**
    - every image drawn on a page, recursing into form XObjects (depth 16) and annotation appearances;
    - every stored page thumbnail;
    - every page rendered at 144 DPI (long edge 2,000 px, 4 MP at most).
  - **Images no page draws** (`parts/pdfImageStreams.mjs`): every `N G obj` in the raw file is parsed, earlier revisions included. Each image stream that PDFium did not reach (matched by its raw stream bytes) is decoded by Rora's own decoder and scanned. The decoder covers DCT, Flate with PNG/TIFF predictors, ASCIIHex/85 and RunLength; Gray, RGB, CMYK, ICC, Indexed, Separation and Cal* colour; 1, 2, 4, 8 and 16 bits; and `/Decode`.
  - **Refused as `unsupported_media_type`:** an image stream in an encoding that decoder can't read (JPX, CCITT, JBIG2, LZW, DeviceN), and a PDF that carries an embedded file (it is an archive).
  - **Refused as `invalid_media_bytes`:** a corrupt or password-protected PDF.
- **Audio:**
  - `music-metadata` 12.3.2 (MIT) reads every embedded picture: ID3 APIC in MP3 and in a WAV `id3 ` chunk, and METADATA_BLOCK_PICTURE in OGG.
  - An ID3 GEOB (an encapsulated file) is refused.
  - The sound itself is not scanned: the brief records that the tools work on imagery only.
- **Video:**
  - The file is still sent as uploaded (Shield's frame scan).
  - **Its still pictures** are read by Rora's own walks (`parts/containerImages.mjs`), not by a metadata library:
    - **MP4/MOV:** every metadata item under `ilst` whose value is typed as an image or starts with an image signature. That covers the iTunes `covr`, QuickTime `mdta` artwork keys and binary-typed images.
    - **WebM:** every Matroska AttachedFile. Unknown-size browser recordings are walked by their children.
  - **Refused:**
    - a box that stores still images elsewhere (QuickTime `thmb`/`pict` previews, ISO item images `iloc`/`iinf`/`pitm`);
    - a WebM attachment that isn't declared as an image.
- **Text:** a `data:image/` URI is refused. Markdown and HTML would render it.
- **The stage** (`admissionStage.js`):
  - **Order:** readiness first. If the check isn't ready, the upload is held and no worker starts.
  - **What is sent:** the file and its parts go to every enabled matcher, four at a time.
  - **A match on ANY part:** match handling runs on the **whole original upload**, so the PDF, audio or video bytes are what is sealed as evidence; `context.part` names the part. The answer is the same generic refusal as any byte failure.
  - **Any error:** the upload is held (503, retryable).
  - **Over a limit:** 400 `file_too_large_to_check`, "This file is too large to check." It is never delivered unscanned.
  - **A worker that is busy or can't start:** the upload is held.
- **Routes:**
  - Channel Hub now answers the three refusals as 400 with their media codes (before, they would have been a retryable 503).
  - Verse resource create answers them as 400 (before, everything was 502 `UPLOAD_FAILED`).
  - **Contract:** `contracts/cs1-scan-contract.json` (`cs1-scan-2026-10-30.1`).

### 1.3 Proposed limits (owner-decided: the server proposes them)

| Limit | PDF | Audio / video |
|---|---|---|
| Input size | 20 MB (today's PDF surfaces allow 12 MB and 10 MB) | 50 MB (the message ceiling) |
| Pages | 30, each rendered | — |
| Image streams in the file / drawn images | 200 / 300 | — |
| Pictures | — | 16 |
| One image | 40 MP decoded | 40 MP |
| Distinct images scanned | 120 (identical images count once) | 16 |
| Ignored as too small to match | under 24×24 px (the page render still shows them) | — |
| Render | 144 DPI, long edge 2,000 px, 4 MP | — |
| Time / resident memory | 45 s / 768 MB | 20 s / 512 MB |

The owner may tighten or relax any of these; they are constants in `scanPlan.js` `PART_LIMITS`.

### 1.4 The two other possible entry points (brief CS-1)

- **Link-preview images: not an entry point.**
  - Rora has no fetcher for external links: there is no Open Graph or unfurl fetch anywhere in `backend-logic`.
  - The only preview images are Rora's own share cards (`shareArch/sharePreviewImage.js`). The server composes them from Rora's public media and site origins only, so their sources have already passed admission.
- **Google sign-in photo: not imported.** `roraArch/contracts/oauthContracts.js:26` reads `photos[0]` into `avatar`, but no code stores it, writes it to a profile picture or answers it.
- **Discord: hotlinked, not imported. This needs a decision (UNRESOLVED).**
  - `buildDiscordConnectorSnapshot` (`oauthContracts.js:236`) keeps a `cdn.discordapp.com` avatar URL in the Discord connector's metadata.
  - The client's connector card shows it directly from Discord's CDN (`rora-frontend/src/main/profileActivity/cards/ConnectorActivityCard.jsx:92`).
  - Rora never fetches, stores or serves those bytes, so they never pass L1 or L2.
  - **The options:**
    - (a) keep the hotlink: Discord moderates its own CDN, and Rora does not host the image;
    - (b) import it through the normal admission (L1 and L2) when the connector links or refreshes;
    - (c) stop showing it.
  - **My recommendation: (b).** It is a server change, plus a client change to read the stored image.

### 1.5 What is not in this chunk (next CS-1 chunk)

- **L2 (Vision) on the parts.**
  - **Where L2 lives:** the nudity check runs in the embed worker on objects named in a media admission. A PDF object today waits for a person (the database's `unsupported_media_class`), so a PDF that passes L1 is not delivered until a person reviews it, as before.
  - **The plan:**
    - store the scanned part images as private derived objects next to the upload, but only after L1 clears;
    - list them in the admission as image objects that belong to the PDF, audio or video;
    - let the worker screen them with the same Vision mapping;
    - extend the database's admission build (a migration) so a PDF or audio object whose parts all clear is releasable, and a positive part blocks the whole upload;
    - do the same for video covers, whose frames the worker screens already.
  - L1 and L2 then see exactly the same part images.
- **The verdict cache (CS-6 item 3):** after the parts exist, keyed by the server's sha256.

### 1.6 Proof

| Check | Result |
|---|---|
| I `childSafetyCs1Parts` (new, 17) | **17/17**. Covered:<br>- **the scan list:** every table type has a plan; 10 off-list types, including archives, office documents, SVG and HEIC, are refused with no scan;<br>- **text:** passes unsent; `data:image` is refused;<br>- **PDF:** drawn, Flate-predicted, form, annotation and never-drawn images plus the page reach the matcher as plain JPEGs. A marked image in **each** of those five placements sends the **whole original PDF** to match handling. A part error holds. 31 pages, an embedded file, an undecodable undrawn image and an unopenable PDF are refused with no scan. The 400 body is "This file is too large to check.";<br>- **audio:** MP3, WAV and OGG artwork is scanned; a marked picture seals the original audio; plain audio sends nothing; GEOB is refused;<br>- **video:** MP4 and WebM send the file plus the cover; a marked cover seals the original video. A QuickTime `mdta` binary-typed artwork is found by the box walk. `thmb`, `iloc`, a font attachment and an image disguised as octet-stream are refused;<br>- **the worker:** readiness comes before extraction; it is a separate process with only PATH and LANG; the time, memory, output and input limits answer too large; a start failure holds; with one active and four waiting, the sixth holds;<br>- **staging:** a PDF whose undrawn image matches makes no storage or registry call;<br>- **routes:** the Channel Hub and resource mappings. |
| I `childSafetyL1Stage` + `Chunk2` + `Review` + `LegalHoldGate` | pass (61/61 across the five child-safety files). The old scope test asserted that PDF and audio are not sent; CS-1 reverses that, and the test now asserts the new scope. |
| I whole vitest | **242 files, 3581/3581** |
| node:test `msgMediaSafetyUnits`, `operatorMediaUpload`, `stagedMediaUpload` | **28/28** |
| Benign files only | Every PDF, MP3, WAV, OGG, MP4 and WebM is generated in `tests/helpers/benignMediaFiles.mjs` from solid colour squares. The "match" is a fake matcher keyed on one marker colour. No request leaves the process. |

### 1.7 Dependencies, bindings and release entries

- **Install gate:** `check_go("backend-dependency-update")` answered GO. Then `npm install --save-exact --ignore-scripts @hyzyla/pdfium@3.0.0 music-metadata@12.3.2`.
- **What the lockfile gained:** 13 packages, all MIT except `ieee754` (BSD-3-Clause). None has an install script.
- **Notices:** `mediaArch/knownContent/parts/THIRD_PARTY_NOTICES.md`.
- **Lockfile:** `package-lock.json` sha256 `881f954bb33e75ec…`; `package.json` `18a7f6e7001abfd1…`.
- **Legal bindings refreshed** (4, mechanically): `package.json`, `package-lock.json`, `attachmentService.js`, `verseResourceService.js`. `checkLegalRelease` shows the 4 inherited issues plus android's `rora-frontend` bytes. `activationAllowed=false`.
- **Release-proposal entries for release 2:**
  - no migration and no environment variable in this chunk;
  - the deploy carries the two new packages (`npm ci` from this lockfile);
  - the smoke test adds a benign PDF resource upload (a generated colour square) that clears L1 and waits for review as today, plus one over-limit PDF that answers "This file is too large to check".
- **025** (the dependency round) is now ordinary fix work (r3), still to do. It will change the lockfile again.

## 2. iMac #1405 on the Round 2 carry `1bc24f8a`: the last two offset readers become keyset readers (PS-SAFE-API-012, R3)

**Input:** the iMac's changes-required #1405 (`server-review-1bc24f8a.md` at `29ca951b`). Everything else in the delta was accepted:
- the exact counts and the outstanding-work keyset;
- the stored-hash reads and the 50,000 limit;
- migration 06's stored-hash guard;
- the open list on a stable set;
- #238 (`readEvents`);
- R1/R2/R4.

These carry unchanged. The coordinator's note: fix A and B together, publish server-work (the next server-source carries this fix with CS-1, as one delta).

Criterion: TAKE IT DOWN acceptance as pinned on 28 Oct 2026 (durable continuation, truthful completion); ASVS 5.0.0 L2.

### 2.1 What was wrong

My §49/§50 reasoning, "a read that fits one page is consistent by itself", was wrong. A full first page (500 rows) still needs a second read to learn that nothing follows. If earlier rows leave the set in between, the 501st row moves to offset 499 and that read comes back empty.

- **A (blocking).** The copy finder's reference reader (`stable()`) skipped its re-read after one nonempty page.
  - **The iMac's default-page schedule:** 501 references, with post 1000's five deleted after page 1. Post 9999 was never planned, the run recorded `complete=true`, and migration 06 closed the notice.
  - Migration 06 is right not to catch this: the skipped row was never planned, and all its hashes had been searched.
- **B (lower impact).** The open-notice list paged by offset over a changing filter. A notice closing between pages hid an open one from that read.

### 2.2 The fix

- **`shared/keysetFilter.js`:**
  - `keysetAfter(columns, row)` is the PostgREST logic tree `(a > x) OR (a = x AND b > y) OR …`. Every value is double-quoted, with `"` and `\` backslash-escaped. Production already sends quoted logic trees (`heldMediaService.js:174`).
  - `readAllAfter(build, columns, …)` reads every row strictly after the last tuple it saw. It advances by the rows each answer carried and stops only at an empty page. At `max` rows a one-row probe decides `limited`.
- **A:** references are read by a keyset on their primary key `(bucket, object_key, source_table, source_id)`. A reference that is deleted or deactivated behind the cursor (`sync_media_reference_v1`) can't move another past a boundary. The offset reader `paged()` and the two-pass `stable()` are removed: **no offset read is left in the copy finder.**
- **B:** the notice list is read by a keyset on the immutable `(due_at, reference)` pair; `due_at` is fixed by the database trigger and `reference` is unique. The open list stays complete (no limit). The all-notices view stops at 1,000 and says `truncated`, as accepted.
- **What a keyset can't promise:**
  - **A row that enters the set behind the cursor during one read** (a new copy uploaded while a removal run is reading) isn't seen by that read. That is the same for any read that isn't a snapshot, and it isn't an offset shift.
  - **A copy uploaded after a notice has closed** is outside every run. Its upload passes L1 at admission as usual.
- **Unchanged:** the single-column readers (`keyed`: stages, registry, subject state, Hub attachments), the outstanding-work and hash keysets, migration 06 and the contracts. No phone or client contract change.

### 2.3 Proof

| Check | Result |
|---|---|
| D `takedownRequests.pgproof` (postgres:17) | **16/16** (`evidence/r3-1405/takedownRequests-pgproof.json`). Two new real-SQL schedules:<br>- **A:** the REAL `findIdenticalCopies` through `pgRestSubset` as `service_role`, on five objects with one hash and 501 references. Post 1000's five references are deleted by the database **between the first and second reference SELECT**. Post 9999 is found (101 copies, `scanLimited: false`). The REAL `plan_takedown_removal_v1` and `record_takedown_removal_v1` then close the notice with `post:9999` settled `removed`.<br>- **B:** three open notices share one deadline. With a 1-row cap, the first is closed (`invalid`) between pages, and the REAL list still answers all three.<br>The proof now reads `timestamptz` as PostgREST answers it (ISO text with microseconds). |
| I `takedownCopyRemoval` | **24/24**:<br>- the iMac's default-boundary schedule, corrected: post 9999 is found, removed, and only then complete;<br>- the iMac's 1-row-cap two-reference schedule, corrected;<br>- my earlier two-pass test, rewritten: a mid-read deletion now hides nothing and the scan is complete. |
| I `takedownRequests` (route) | **19/19**: the iMac's open-list schedule (equal deadlines, a 1-row cap, the first closed mid-read) lists all three. |
| I `keysetFilter` (new) | **3/3**:<br>- the tuple shape;<br>- quoting of `, . : ( ) " \`;<br>- predicates on keys holding reserved characters (cursor values included) select exactly the rows after the cursor;<br>- `readAllAfter` through a 1-row cap while earlier rows leave, and `limited` only past `max`. |
| **iMac #1405 fixtures, run unchanged** (`evidence/r3-1405/imac-1405-fixtures.txt`) | All four REPRO assertions now FAIL, meaning the defects no longer reproduce:<br>- **both reference reproductions:** the omitted copy is listed;<br>- **the default-boundary reproduction:** it stops at its first assertion, because the keyset needs a third read to reach post 9999; the corrected version above asserts the full outcome;<br>- **the open-list reproduction:** all three are listed.<br>The iMac's SQL reproductions feed a captured record into migration 06. They show the database can't see a skipped reference; that is why the fix is at the reader, and the real-SQL schedule A above replaces them. |
| Whole vitest | **243 files, 3587/3587** |
| node:test `test:push` (uses `memoryTables`) | **176/176** |

**Test doubles:**
- `memoryTables` and the route test's fake now evaluate quoted logic-tree values, as PostgREST reads them.
- `pgRestSubset` gains `or()`, a real translation to SQL with bound parameters, so the keyset predicate runs on PostgreSQL in the proof.

### 2.4 Release entries

- **No migration changed:** 06 stays `daa0e427…`.
- **No bound file changed.** Android's latest cumulative request (`15b80762`, the same 8 hashes) is already folded; 349/349 combined, `activationAllowed=false`.
- **Published as server-work** (coordinator). The next server-source carries this fix with CS-1 as one delta for the iMac.

## 3. CS-1 chunk 2a (PS-SAFE-API-906, P0; pipeline L2 / D2-L1): the database and worker half of the nudity check on part images

Chunk 1 (§1) sent every part image (PDF pages and images, audio artwork, video covers) through pipeline L1 (Arachnid). Pipeline L2 (Vision, D2-L1) still saw only images and video frames. A PDF that cleared L1 waited for a person (`unsupported_media_class`), and a video's cover pictures were never screened. This chunk is the database and worker half. The API half (storing and registering the parts) is chunk 2b. **This chunk is inert on its own:** until the API registers parts, every admission builds exactly as before (proved below).

### 3.1 The design

- **Where the part images live.** After L1 clears, the API (chunk 2b) stores each part JPEG as an ordinary upload stage of the uploader:
  - authority `owned`, audience `owner`, `intended_use = 'scan_part:<parent sha256>'`, in the parent's private bucket;
  - registered with `register_media_scan_parts_v1`.
- **Why parts stay transient** (the admission names them `partBucket`/`partKey`, never `objectId`/`objectKey`):
  - the stage cleaner (MEDIA_SAFETY 15) keeps only stages an open admission names by `objectId`/`objectKey`;
  - the slot release (MEDIA_SAFETY 07) publishes only those;
  - so parts are never published and never referenced by content, and the existing cleaner removes them 24 hours after reservation;
  - as owned objects they are also removed by the account purge (`owned_media_objects`);
  - no reader serves them to anyone but the uploader's own owned-media authority.
- **The registry** (`media_scan_part_sets`, `media_scan_parts`) records which stored part image belongs to which uploaded file: bucket, key and sha256 of the exact parent bytes. `register_media_scan_parts_v1` refuses:
  - an invalid shape (`media_scan_parts_invalid`);
  - a parent that is not this owner's registered upload of those bytes (`media_scan_parent_unknown`). Both `media_upload_stages` and `channel_hub_attachment_stages` are checked;
  - any part that is not a distinct, stored, private `image/jpeg` stage of this owner, created for this parent, in the same bucket, with that digest (`media_scan_part_unknown`).

  Registering the same bytes again replaces the set.
- **The expansion** (`media_safety_expand_parts_v1`): a `pdf`/`audio`/`video` object with a registered set whose parts are **all** still stored and unexpired gets those parts appended as image objects (`partBucket`, `partKey`, `sha256`, `partOf`, `partKind`, `partOrdinal`). A pdf/audio parent is marked `coveredByParts: n`; a video parent is marked `parts: n` and is still screened itself. Anything less changes nothing, and the object is held for a person exactly as before. Audio with no picture registers no set.
- **The builder** (`media_safety_build_admission_v1`, SENSITIVE: every media message goes through it):
  - it is MEDIA_SAFETY 04's reviewed text with one statement replaced (the class list ignores covered parents) and the expansion call added;
  - it is replaced only when the live definition is exactly the reviewed one (md5 `aef433f5a9ec2b9f6ca58b450c27789e`, read 30 Oct; the reviewed text reproduces it on postgres:17) or already this version. Otherwise the migration stops;
  - the builder's callers are `media_safety_admission_hold_v1` and `media_safety_hub_attachment_hold_v1` (live read).
- **Slot admissions** (Verse resources, the main PDF surface) are written by the API, not the builder. So `service_role` may call the read-only expansion, and chunk 2b uses it for slots: one expansion rule for messages and slots.
- **The worker:**
  - a part is fetched from `partBucket`/`partKey` and digest-checked like any object, and never looked up in the database;
  - a parent is **covered** only when every one of its n parts (distinct sha256 and ordinal, class image, `partOf` = its sha256) is in the same admission. Then the parts decide it, and a positive part refuses the **whole** upload;
  - otherwise the parent stays an unsupported class (hold for a person);
  - the result names every digest (parent and parts), as the decision writer requires;
  - the release validator accepts a pdf/audio object only together with all of its parts.
- **Grants and deletion:**
  - both tables have RLS on, nothing for PUBLIC/anon/authenticated, SELECT for `service_role`;
  - registration and expansion are EXECUTE for `service_role` only; the builder for no API role (its ACL is unchanged);
  - `media_scan_part_sets.owner_user_id` → `rora` ON DELETE CASCADE, classified in `roraArch/contracts/accountDeletion.js` (CASCADE, beside `media_upload_stages`);
  - parts cascade from their set and from their stage.

### 3.2 Proof

| Check | Result |
|---|---|
| D `childSafetyCs1PartsSql.pgproof` (new, postgres:17) | **11/11**:<br>- **guard:** the reviewed 04 text has the live md5; a drifted builder stops migration 15 with nothing applied;<br>- **apply:** only the two marked statements differ; re-apply is idempotent;<br>- **grants:** anon/authenticated read nothing and call nothing; service_role reads, registers and expands, but can't write the tables or call the builder;<br>- **register:** unknown parent, another owner, a stranger's part, another intended use, a forged digest, a duplicated stage and an unknown kind are all refused;<br>- **builder:** a PDF with a complete set builds `checking` with `suitability.image`, three image parts and no `objectKey` on any part. The reviewed builder holds the same PDF `unsupported_media_class`;<br>- **fails closed:** no set, another owner, different bytes, a different class, an expired part, a part being cleaned and an incomplete set (a part stage deleted) all hold for a person;<br>- **video:** covers add `suitability.image` and the video keeps its own check;<br>- **regression:** image, video plus image, text, unresolved and an API hold build identically to the reviewed builder;<br>- **lifecycle:** the cleaner keeps the parent of an open admission but claims every part; the slot-release publish predicate matches no part;<br>- **deletion:** removing the owner removes their sets and parts;<br>- **rollback:** restores the live md5 exactly, drops the registry, and the PDF is held again. |
| I `scan_parts_contract.py` (new, offline worker proof) | **11/11**:<br>- coverage needs every part (a missing part, a wrong count, a bool, a string, 0, another class, a video, a wrong parent, a non-image part, one part listed twice);<br>- all parts clear → release; one positive part → refuse; review → hold; pending, failed or unavailable → never release; an uncovered PDF → `unsupported_media_class`;<br>- the result names parent and parts and validates; a release naming a PDF without all its parts is refused by the validator;<br>- the REAL `screen_admission` and `resolve_admission_object`, compiled from `rora_embed_worker.py` with recorded I/O: parts are fetched from their own location in order, the covered parent is not fetched, there is no database lookup, and the decision writer receives release, or refuse on a positive part; a part without a location fails permanently; an incomplete admission holds. |
| Worker proofs, before and after | `media_policy_contract` OK on both trees. `specialist_and_result_contract`: 11 tests pass and 5 error identically on the base tree (PIL is not installed on rora-Server). The PIL/fastapi proofs can't run here on either tree (environment). No package was installed. |
| Whole vitest | **243 files, 3587/3587** |
| Live read (read-only, `evidence/catalog/cs1-parts-prereq.mjs` → `cs1-parts-prereq-results.json`) | builder md5 `aef433f5…`; its two callers; the new names unused; stage and Channel Hub stage columns; stage grants; **0 PDF or audio admissions live** |

### 3.3 Release entries (release 2)

- **Migration 15** `PLATFORM_SWEEP_2026-10-30_15_scan_parts.sql`, sha256 `01f9ae11a1d53ab81a2b7d3cea46a06bc67b94bd881d05ac5c6ad9f61c193288`. Rollback `…rollback.sql`, sha256 `40a8ec51c8f1611cb458dae6ef14a1d1eba5fd2562074cb252a37d4ebca63fe2`.
  - **Sensitivity: SENSITIVE**, pre-approved (A3). It replaces the hold builder and adds a new FK to `rora`.
  - **Prerequisite:** re-run `evidence/catalog/cs1-parts-prereq.mjs`. The builder md5 must still be `aef433f5…` (the migration refuses otherwise) and the names must be free.
  - **Order:** apply before the backend deploy. The manifest entry ships with the backend; until both are live, a purge would refuse on the unclassified FK and retry (not data-losing).
  - **After apply:** the live catalog (tables, RLS, grants, the three functions); the D-066 runtime read (`service_role` SELECT on both tables and EXECUTE of the expansion); `tests/accountDeletionManifest.pgproof.mjs` against live.
  - **Rollback** keeps all data except this transient registry.
- **The embed worker** must deploy the new worker code with release 2 (an owner deploy step for the worker service). Until it does, an admission with parts is held for a person by the old worker. That fails safe.
- **Bindings refreshed (2):** `backend-logic/roraArch/contracts/accountDeletion.js` (`a36418d4…`) and `embed-worker/rora_embed_worker.py` (`9f341740…`). `checkLegalRelease` shows the 4 inherited issues plus android's `rora-frontend` bytes (android's cumulative request is applied at their next client-source); `activationAllowed=false`.
- No environment variable.

### 3.4 Contract corrections from my client review of android `3eef61b3` (S-1, S-2, R3C-3)

The parent-link contract (`contracts/parent-link-contract.json`, sha256 `f9b8f6fc…`; still `parent-link-2026-10-30.5`, entries in `fixedWithoutVersionChange`) now states the wire exactly, with no wire change:

- the operation status `kind` is `controls_changed` / `data_deleted` for those two operations, and a controls save's `result.controls` is the committed row (S-1). Android's `recordedControls()` and `deleteReceipt()` already read exactly this;
- a 404 means nothing has committed or is running at the moment of the read; a request still in transit can commit afterwards, so the same-key retry of the exact body is the only safe continuation (S-2, behind android's R3C-1);
- the 503 time-limit screen is optional presentation (R3C-3).

### 3.5 Next (chunk 2b)

1. **The API half:**
   - `admissionStage` returns the cleared parts;
   - every upload path stores them as owned `scan_part:<sha>` stages and registers them: `stagedMediaUpload` (posts, DMs, Look Into, resources) and Channel Hub;
   - a storage or registry failure never fails the upload: the parent is then held for a person, as today;
   - slot admissions (Verse resources) expand through `media_safety_expand_parts_v1`;
   - posts: decide whether video covers on posts go through the publication gate's job items.
2. **The end-to-end fixture:** a benign generated PDF clears L1, its parts reach L2 (mocked Vision), the PDF releases; a positive mocked part refuses it.
3. **Then:** the Discord connector avatar import through admission (coordinator decision: option b), and the verdict cache (CS-6 item 3).

## 4. CS-1 chunk 2b (PS-SAFE-API-906, P0; pipeline L2 / D2-L1): the API half, so the nudity check now sees part images

With chunk 2a (§3), a PDF uploaded to a Verse resource or a Channel Hub chat is now screened by L2 on its pages and images, and released or refused automatically, instead of waiting for a person. A video in a DM, Look Into or Verse chat gets its cover pictures screened as well as its frames. **Not yet covered: video covers on posts** (§4.4).

### 4.1 What changed (source)

- **`mediaArch/knownContent/admissionStage.js`:** a cleared upload's answer carries `scanParts`, the part images L1 just cleared (bytes, `image/jpeg`, kind, index). A match or a hold still throws, so only cleared parts ever leave the stage.
- **`mediaArch/knownContent/parts/scanPartStore.js` (new), `storeScanParts`:**
  - each part becomes an upload stage of the uploader through the existing `reserve_media_upload_v1` / storage upload / `finish_media_upload_v1`: authority `owned`, audience `owner`, `intended_use 'scan_part:<parent sha256>'`, `image/jpeg`, in the parent's private bucket, key `scan-parts/<owner>/<parent sha prefix>/<n>-<digest prefix>.jpg`;
  - then `register_media_scan_parts_v1`;
  - the request key comes from the parent and the part's own digest, so a retry reuses the same stages; registering again replaces the set;
  - a lost upload response is accepted only when the stored object holds exactly these bytes;
  - **it never throws.** Any failure leaves no set, so the file waits for a person, as before chunk 2. The log line carries the class, the count and a code, never a bucket, key, digest or byte.
- **Callers:**
  - `shared/stagedMediaUpload.js` runs it after the parent stage is stored. That covers posts, Main DMs, Look Into and Verse resources;
  - `verseArch/channelHub/attachments/attachmentService.js` runs it after the stored bytes are verified, against the Channel Hub stage, with the database's class from the MIME type (`pdf`, not Channel Hub's `document`); an injected store that throws is ignored;
  - images store nothing.
- **Slot admissions** (`shared/mediaAdmission.js`): `expandScanParts` asks the database for the same expansion (`media_safety_expand_parts_v1`), only for files that can carry parts. Any failure returns the objects unchanged, so the file waits for a person. `buildMediaAdmission` keeps the part fields and applies the worker's rule (`coveredByScanParts`: every one of the n parts is listed). A covered PDF needs `suitability.image` and no human hold.
- **`verseArch/resources/resourceMediaAdmission.js`:** expands before building. The Resource's location is stamped on the Resource entry only. **Before this fix it would have been stamped on every entry, so the worker would have fetched the PDF bytes for every part and failed the digest check** (the negative control below shows it).
- **`moderationArch/mediaSafety/heldMediaService.js`:** the portal's held-media summary counts the uploaded files only, never the part images. The review byte path already serves only objects named by `objectId` or `bucket`/`objectKey`, so a part can never be shown.

### 4.2 Proof

| Check | Result |
|---|---|
| D `childSafetyCs1PartsSql.pgproof` | **12/12** (the 11 of §3.2 plus one new check). **API half on real SQL:** the REAL `storeScanParts` as `service_role`, through `pgRestSubset`, calls the reviewed `reserve_media_upload_v1` and `finish_media_upload_v1` (verbatim from 2026-09-10) and `register_media_scan_parts_v1`. The result is two stored, owned, owner-only `scan_part:<sha>` jpeg stages; a retry reuses them. Then the REAL `expandScanParts` + `buildMediaAdmission` (the slot path) and the database's own builder (the message path) see the same parts. Another owner's call is refused (`store_failed`). |
| I `childSafetyCs1PartsStore` (new) | **13/13**:<br>- **the store:** the stage shape and order; idempotent keys; reservation, upload and registration failures register nothing, return `store_failed` and log no key, digest or bucket; a lost upload is accepted only when the bytes match; non-part classes, a bad digest, a non-jpeg part and an unknown kind are refused;<br>- **`stageMediaUpload` with the REAL L1 stage and parts worker:** a benign 2-page PDF Resource registers 2 pages plus its image after the parent is stored; part storage failing still uploads; an image stores nothing; an MP4 registers its cover;<br>- **Channel Hub:** parts are registered after verification, against the Channel Hub stage, with class `pdf`; a throwing store doesn't fail the attachment;<br>- **slot builder rule:** covered, missing part, missing location, no mark;<br>- **`admitResourceMedia`:** the expansion RPC and a `checking` admission with parts that have no `objectKey`; an RPC failure holds `unsupported_media_class`;<br>- **the portal summary** counts files only. |
| Negative control | Reverting only the Resource location fix: the `admitResourceMedia` test fails (1 failed). Restored. |
| I `childSafetyL1Stage` | **16/16**. The entry-point contract now lists `scanPartStore.js` as a storage writer and pins that only `stagedMediaUpload.js` and the Channel Hub service import it, each handing it `known.scanParts` from the stage answer, after the stage. |
| I `childSafetyCs1Parts` + `modMediaSafetyHeldMedia` | pass (44/44 together with the new file) |
| Whole vitest | **244 files, 3600/3600** |
| node:test | `msgMediaSafetyUnits` 23/23, `operatorMediaUpload` 1/1, `stagedMediaUpload` 4/4 |

### 4.3 Release entries (release 2, in addition to §3.3)

- **Bindings refreshed (2):** `backend-logic/shared/stagedMediaUpload.js` (`12a7be36…`) and `backend-logic/verseArch/channelHub/attachments/attachmentService.js` (`5bc7f1eb…`). `checkLegalRelease`: the 4 inherited issues plus android's `rora-frontend` bytes (android's latest cumulative request is folded at the CS server-source, per the coordinator); `activationAllowed=false`.
- **Order:** migration 15 → backend → the embed worker. Without 15, the registration call fails, nothing is registered, and the file waits for a person: safe. Without the new worker, an admission with parts is held: safe.
- **Smoke test** (benign generated files only):
  - a 1-page colour-square PDF Resource clears L1, its page and image are stored as `scan_part` stages, the admission is `checking` with `suitability.image`, and it releases after Vision;
  - the same file's parts are gone from storage 24 hours after the upload (the cleaner).
- No environment variable.
- **CS-6 (latency):** storing parts adds a few small private writes to a PDF, audio or video upload with pictures. Measure it in the CS-6 latency pass.

### 4.4 Open (chunk 2c), then the rest of the CS chain

1. **Video covers on posts.** Posts reach L2 through the per-URL `moderation_media_jobs` path (`asyncMediaReview.js`), not through admissions. Their parts are now stored but not yet screened; L1 already covers them. The fix: the post job's worker path also screens the registered parts of each video it reads, through a read function granted to the media worker role, with the same "every part present" rule. Until then, a post video's cover art is matched against known content (L1) but not checked for nudity (L2). A browser's video element doesn't render an MP4 `covr` atom.
2. **The Discord connector avatar import** through admission (option b, decided).
3. **The verdict cache** (CS-6 item 3). **Then:** CS-2, CS-3, CS-5, CS-6, 911 and 025.

## 5. CS-1 chunk 2c (PS-SAFE-API-906, P0; pipeline L2 / D2-L1): video covers on posts, and videos fail closed everywhere

Chunk 2b left one surface (§4.4): post videos. Planning it showed a second gap, in chunk 2a's own rule. A video is screened on its frames whatever happens, so "an incomplete set changes nothing" left a video's covers unchecked instead of holding it. Both are closed here.

### 5.1 What changed (source)

- **Posts** (`embed-worker/rora_embed_worker.py`, `screen_post_for_publication`):
  - each resolved post video now also screens its registered cover pictures as images, in the same whole-post verdict; a positive cover removes the post exactly as a positive attachment does;
  - the covers come from `VIDEO_PARTS_SQL` (`registered_video_parts`), under the builder's rule: every registered part still a stored private `image/jpeg` stage of the owner, created for exactly these video bytes;
  - `video_part_targets` returns `[]` (no registered covers: the video is screened as before), `None` (a registered set missing any part: the post is held for a person, `screening_unavailable`) or the cover targets;
  - a whole post screens at most `POST_MAX_SCREENS = 64` images and videos; beyond that it is held for a person, never truncated;
  - `resolve_screening_target` now also returns the bucket and key it already read;
  - without migration 15 (no table), the video is screened as before.
- **Admissions** (migration 15's expansion, revised):
  - an incomplete **video** set now lists every registered part **without a location** (`partUnavailable`; one digestless placeholder if even the part rows are gone);
  - the worker answers such a part as a permanent `scan_part_unavailable`, so the admission is held for a person;
  - `covered_by_parts` counts only parts with a location;
  - a PDF or audio file's incomplete set is unchanged: held for a person as an unsupported class.
- **Uploads** (`shared/stagedMediaUpload.js`): a **video** whose L1-cleared covers could not be stored now answers the retryable hold (`media_upload_transient`, 503) instead of being delivered with its covers unchecked by L2. A PDF or audio file in the same situation still uploads and waits for a person. A video without covers stores nothing and is unaffected.

### 5.2 Proof

| Check | Result |
|---|---|
| D `childSafetyCs1PartsSql.pgproof` | **14/14**. Two new checks:<br>- **video fails closed:** one expired cover makes the builder list both registered covers without a location (`partUnavailable`, no `partKey`/`partBucket`/`objectKey`, the registered digests); with every part row gone, one digestless placeholder; a PDF's incomplete set is still simply `awaiting_review`;<br>- **post path:** the worker's `VIDEO_PARTS_SQL`, taken verbatim from `rora_embed_worker.py`, answers both covers of a complete set, null stage columns for an expired cover, and nothing for another owner, another video or different bytes. |
| I `scan_parts_contract.py` | **18/18** (11 from §3.2 plus 7). These run the REAL `screen_post_for_publication` compiled from the worker source, with recorded I/O:<br>- the video and its cover are screened in one verdict and released;<br>- a positive cover removes the post;<br>- an incomplete set holds it (`screening_unavailable`), and the cover is not screened;<br>- no covers: the video as before;<br>- over the budget: held, nothing screened.<br>Also covered: the `video_part_targets` rule (5 shapes), and that a `partUnavailable` part is a permanent failure that never covers. |
| Negative control | Removing only the post-path cover line: 4 of the 7 post tests fail. Restored. |
| I `childSafetyCs1PartsStore` | **14/14** (+1): an MP4 with a cover whose part storage fails answers the 503 hold and registers nothing; a plain MP4 uploads. |
| Whole vitest | **244 files, 3601/3601** |
| node:test | `msgMediaSafetyUnits` 23/23, `operatorMediaUpload` 1/1, `stagedMediaUpload` 4/4 |
| Worker proofs | `media_policy_contract` OK. `specialist_and_result_contract` has the same 5 PIL errors as on the base tree (environment). |

### 5.3 Release entries (release 2; these supersede §3.3's migration hash)

- **Migration 15** `PLATFORM_SWEEP_2026-10-30_15_scan_parts.sql`, now sha256 `dab83d6ae995897f7f824764a509274bf33c669bab9e5170f3dd1e8b898fa282` (the expansion's video branch). Rollback unchanged, `40a8ec51c8f1611cb458dae6ef14a1d1eba5fd2562074cb252a37d4ebca63fe2`. Prerequisite read, order and after-apply checks as in §3.3.
- **Bindings refreshed (2):** `backend-logic/shared/stagedMediaUpload.js` (`f11cf387…`) and `embed-worker/rora_embed_worker.py` (`362bec67…`). `checkLegalRelease`: the 4 inherited issues plus android's `rora-frontend` bytes; `activationAllowed=false`.
- **The embed worker deploy carries the post path.** Until it deploys, a post video's covers get L1 only (as before chunk 2).
- **Smoke test addition:** a benign generated MP4 with a colour-square cover posted in a test Verse is released after Vision screened both the video and the cover.

### 5.4 State of CS-1 and what's next

CS-1 (PS-SAFE-API-906) is complete on source on every surface that admits a PDF, audio or video: L1 since chunk 1, L2 since chunks 2a to 2c. One item remains:

1. **The Discord connector avatar import** through admission, L1 and L2 (option b, decided). Today it is hotlinked from Discord's CDN (§1.4).

Then the verdict cache (CS-6 item 3), CS-2, CS-3, CS-5, CS-6, 911 and 025. At the one CS server-source: android's latest cumulative binding request.

## 6. CS-1: the Discord connector avatar is no longer hotlinked (PS-SAFE-API-906)

The coordinator chose option (b) for the Discord avatar (§1.4): import it through admission, L1 and L2; on a failure or refusal show no avatar; never hotlink. This chunk does the part that is safe on its own (never hotlink) and prepares the import. The import itself needs a decision about one sensitive patch (§6.3).

### 6.1 What changed (source)

- **`roraArch/contracts/oauthContracts.js`:** `buildDiscordConnectorSnapshot` keeps only Discord's avatar **hash** (`discordAvatarHash`: 32 hex, `a_` when animated; anything else is null), never a `cdn.discordapp.com` URL.
- **`roraArch/contracts/connectorContract.js`:**
  - **Both writers** (`linkDiscordConnector` and `refreshDiscordConnectorOnSignIn`) store the identity through `discordIdentity`: the hash, plus an imported image (`avatarMedia`) only while it is the same Discord account's same avatar, otherwise dropped.
  - **The card** (`buildConnectorCardView`) shows only an imported image whose recorded hash is the identity's current one, and only when it is a Rora media reference or the API's own `/media/owned/<uuid>` path; otherwise `null`.
  - **Legacy data:** a hotlinked URL in an existing row is never served again. There are none live: the count below is 0.
- **Client:** no change. `ConnectorActivityCard.jsx` already renders the avatar only when it is present.
- **Not changed:** the sign-in profile normalizer's `avatar` (`extractDiscordProfile`, and Google's `photos[0]`). It has no consumer: nothing stores or serves it (re-checked, as in §1.4).

### 6.2 Proof

| Check | Result |
|---|---|
| I `discordAvatarNoHotlink` (new) | **5/5**:<br>- the snapshot keeps the validated hash only (5 malformed avatars give null) and never contains `cdn.discordapp.com`;<br>- an imported image is kept only for the same account and hash;<br>- the card never serves a legacy hotlinked URL, a stale hash, a Discord or foreign URL, or a traversal path;<br>- both REAL writers, against a mocked `supabase`, store no URL, keep a matching imported image and drop it when the avatar changes. |
| Negative control | Putting back the old card line (`identity.avatar`): 2 of 5 fail. Restored. |
| I `discordConnection` + `discordImport` | pass (19/19 together with the new file) |
| node `authOAuthContract` | Its snapshot check is updated: no URL, a real hash is kept. 87/88. The one failure (`region_required` has no entry in `rora-frontend/src/main/utils/oauthErrorCopy.js`) fails **identically on the base tree**: that copy is android's newer client, not this branch's `rora-frontend`. Re-check it on the combined R. |
| Whole vitest | **245 files, 3606/3606** |
| Live read (read-only, `evidence/catalog/cs1-discord-avatar-prereq.mjs` → results) | **0 Discord connectors**, 0 with a hotlinked avatar, 0 connector slot admissions; the md5s of the two slot functions; `user_connectors` columns, grants and triggers |

### 6.3 The import itself: the cost, and the decision it needs (UNRESOLVED, coordinator)

Importing the avatar through admission reuses everything that exists except three live functions. Each would be patched in place by anchors, exactly as MAIN-B5R2 D10 patched them for the anonymous Verse author's picture (refuse unless every anchor occurs once; skip when already patched):

1. **`media_safety_slot_target_check_v1`** (live md5 `bcc3b532…`): one more pair, `('user_profile','user_connectors')`, with the path `identity.avatarMedia`, the owner's own `discord` row only, subject `<connectorId>:avatarMedia`.
2. **`media_safety_install_slot_v1`** (live md5 `1c3accc8…`): install that path into `user_connectors.metadata` on release.
3. **`authorize_owned_media_v4`: SENSITIVE (media byte authorization).** Today a profile-audience object is viewable by others only when `user_profiles` references it (picture, banner or background). An imported connector avatar would otherwise be visible to its owner only. So the patch must let viewers read an object referenced by a linked Discord connector's `identity.avatarMedia`, under the card's own audience rules (`importAudience`, profile visibility, blocks), restated in SQL.

The API half is small: fetch `https://cdn.discordapp.com/avatars/<id>/<hash>.png?size=256`, with the URL built only from the validated snowflake and hash, a timeout, no redirects, a size cap and an image type. Then `uploadToBucket` (L1), then `admitSlotMedia` (L2), and the card already reads the result.

**The decision (coordinator):**

- **(b1) Build the import now.** Three in-place patches, one of them to media authorization, for a feature with 0 live users.
- **(b2) Keep it as it is now.** No hotlink and no avatar, which is option (b)'s own failure behaviour. Build the import after the seal with the media-authorization patch reviewed on its own. **My recommendation is (b2).** CS-1's requirement is that no unscanned external image is shown, and that holds now.

### 6.4 Release entries

- **Bindings refreshed (3):**
  - `backend-logic/roraArch/contracts/connectorContract.js` (`cf9f3548…`);
  - `backend-logic/roraArch/contracts/oauthContracts.js` (`911e08bc…`);
  - `backend-logic/tests/authOAuthContract.mjs` (`a8b5fb4f…`).
- `checkLegalRelease`: the 4 inherited issues plus android's `rora-frontend` bytes; `activationAllowed=false`.
- No migration, environment variable or client change.

## 7. CS-6 (PS-SAFE-API-912, P2): what already exists, and the L1 verdict cache (item 3)

### 7.1 Measured first: what exists today (source; android's A16 timing is #1408)

| Owner item | Server state |
|---|---|
| 1. Scan while composing | **Exists on the server side.** Every attachment is staged before the send: `stageMessageAttachmentUpload` and the Channel Hub stage route run L1 at staging. A client that uploads on attach gets L1 done before Send is pressed (android's client work). |
| 2. Optimistic sending | **Exists on the server side.** A held message is written with its admission and is invisible to the recipient until release. The sender sees their own copy with its admission state (`ownerAdmissionView`). The in-place failure display is client work. |
| 3. Verdicts by content | **L2 (Vision): exists.** `media_screening_results` is keyed by the worker's own sha256 of the fetched bytes plus capability, provider, model and rendition version. It stores raw signals and re-decides under the current mapping (so a later per-Verse NSFW policy needs no rescan). Reuse is for the same owner only, for 30 days, so there is no cross-user existence or timing oracle. **L1 (Arachnid): did not exist; built here (§7.2).** |
| 4. Reuse on forward | Not checked in this chunk; next. |
| 5. Rolling re-scan | Not built. Its first full pass needs the owner's approval (it can suspend accounts). |
| 6. Local hash list | Later, at scale (no work). |

### 7.2 The L1 verdict cache (source)

- **Migration 16** `PLATFORM_SWEEP_2026-10-30_16_known_content_verdicts.sql`:
  - **`known_content_prior_match_v1(sha256)`:** has Rora already sealed exactly these bytes as a match? It checks the evidence table and the matches still waiting in the database fallback; vendor test images never count. It uses a new partial index on `child_safety_known_content_evidence.content_sha256` (non-test rows).
  - **`known_content_clearances_v1(owner, digests, matcher set, max age)`:** the digests this owner already cleared with this matcher set, at most 7 days old, and not known matches since.
  - **`record_known_content_clearances_v1`:** upserts the clearances and prunes rows older than 7 days.
  - **Table `known_content_clearances`:** owner, digest, matcher-set label and time only; RLS on, no grants; the functions are `service_role` only.
  - **Deletion:** `owner_user_id` → `rora` CASCADE, classified in `accountDeletion.js`.
- **`mediaArch/knownContent/admissionStage.js`:**
  - **Readiness first, unchanged.** A cached clearance never bypasses it.
  - **A known match:** if the whole upload's digest is one, the upload is blocked **without asking any matcher**. It still runs full match handling for this upload (evidence sealed, suspension, case, alert; `context.priorMatch`, provider `rora_prior_match`) and gives the same generic refusal, for any uploader.
  - **Clearances:** items (the file and its parts) whose digest the same owner cleared with the same matcher set within **24 hours** (`CLEARANCE_MAX_AGE_SECONDS`) are not sent again. A PDF's parts still go back for L2 (§4).
  - **What gets recorded:** clearances only after every matcher answered `no_match` for every scanned item. An error, a hold or a match records nothing.
  - **Failures:** every cache call that fails means "scan". The cache can only skip work, never a check that hasn't passed.
  - **Matcher set:** the label `v1:<sorted matcher ids>`, so adding PhotoDNA reuses nothing. Arachnid publishes no hash-list version, so the 24-hour age stands in for one.

### 7.3 Proof

| Check | Result |
|---|---|
| D `childSafetyCs6VerdictCache.pgproof` (new, postgres:17) | **8/8**:<br>- the prerequisite refusal, and apply/re-apply; the partial index is non-test only;<br>- **grants:** anon/authenticated call nothing; service_role calls the three functions but can't touch the table;<br>- **prior match:** evidence and pending rows count, vendor tests don't, a bad digest is refused;<br>- **clearances:** owner, matcher set and age are respected, the age is capped at 7 days, rows are pruned after 7 days, a later match voids a clearance, and input bounds are enforced;<br>- **the REAL stage as service_role through `pgRestSubset`:** a repeat upload asks no matcher; a prior match is blocked unasked and handled for the new uploader;<br>- the owner cascade; the rollback leaves the evidence untouched. |
| I `childSafetyCs6VerdictCache` (new) | **7/7**:<br>- **reuse:** same owner; another owner, another matcher set or an old clearance is scanned;<br>- **PDF:** a repeat asks no matcher and returns the same parts;<br>- **known match:** blocked unasked and handled;<br>- a clearance never outlives a match;<br>- an error records nothing; failing cache calls mean scan; readiness comes first. |
| Negative control | Default `verdictCache = false`: 4 of 7 fail (the 3 "only skip work" tests pass either way, as they should). Restored. |
| Existing L1/CS-1 suites | **75/75**. Two test fakes answered `true` to every RPC; they now answer by name. `childSafetyL1Evidence.pgproof` 28/28; `childSafetyCs1PartsSql.pgproof` 14/14. |
| Whole vitest | **246 files, 3613/3613**; node:test upload suites 28/28 |
| Live read (read-only, `evidence/catalog/cs6-verdicts-prereq.mjs` → results) | the L1 tables are present; the new names are unused; the columns 16 reads exist |

### 7.4 Release entries (release 2)

- **Migration 16**, sha256 `da7e64568c773f866573bd0991d5fdac41053a4ad34eeb324389d2e95114d441`; rollback `359a2b3861264f108173f5d87ca45dd9c33dd63de1f578c21d0ac8536eb4c924`.
  - **Sensitivity:** new table, index and functions; it reads child-safety evidence (digest only) and changes nothing that exists.
  - **Prerequisite read:** `cs6-verdicts-prereq.mjs`.
  - **Order:** apply before the backend. Without 16, the cache calls fail and every upload is scanned as today.
  - **After apply:** the catalog check; the D-066 runtime read is `known_content_clearances_v1` and `known_content_prior_match_v1` as `service_role`; the live manifest proof.
- **Binding refreshed (1):** `accountDeletion.js` (`2aed2c0b…`). `checkLegalRelease`: the 4 inherited issues plus android's bytes; `activationAllowed=false`.
- **Privacy text** (coordinator, Round 4): "To check uploads quickly, Rora remembers for a short time that an upload's exact contents were already checked; it stores a fingerprint of the file, never the file." Recorded for the D8 list.

## 8. CS-2 call rule (PS-AGE-API-907), the CS-5 and 911 audits, and the CS-6 forward question

### 8.1 CS-2 / 16-6b: the minor-mode call rule and blocks at join (source)

- **`roraArch/services/callMinorRule.js` (new), `minorCallPeersAllowed`:** the 16-6 DM rule (`checkMinorDirectThread`: a minor-mode account accepts contact only from its friends unless a linked parent loosened `dmsFromFollowedOnly`), applied in **both directions** to every other person in the call.
  - It fails closed: an unreadable rule, a thrown check or a malformed id denies.
  - The refusal is always `403 {error: "This call isn't available.", code: "call_not_allowed"}`. It says nothing about age or settings.
- **`roraArch/services/callService.js`:**
  - **create:** checks every member of the conversation (Main participants; Verse personas mapped to their accounts);
  - **join:** checks the creator and everyone in the call now;
  - **token** (`/calls/token`, the only point that mints a LiveKit token, so the only thing that opens the room): checks blocks (`verifyCallAccess`) **and** the rule again, against the call as it is now. A block made, or a friendship ended, after someone joined stops new tokens;
  - **a Main call must name its conversation** (`400 thread_required`). An open Main session would be joinable by any signed-in account that knows its id, through `verifyCallAccess`'s open-call branch. The client always sends `threadId` (`MessagesSection.jsx`), so no real caller changes.
- **In-call reporting:** a person can already be reported from a call through the existing `POST /moderation/report`, with `subject_type: user_profile` (Main) or `verse_profile` (a Verse persona) and reasons `spam`/`other`. The call screen's report control is android's and the iMac's. **Not built: attaching the call's metadata** (session id, scope, times) to the report, as the owner's E2EE spec describes. `content_reports` has no field for it, so it needs a small table keyed by the report. That is the next CS-2 server chunk, and I'll publish the request field first so the clients can send it.

### 8.2 CS-5 / 16-2b: already built in Round 2 (audit, source)

- **Unknown age is minor mode** (§40); the exit is the birthday (§42; `minorModeUnknownAgeExit`).
- **At every sign-in** the signed-in user carries `birthdayRequired` when the age isn't known (`roraArch/contracts/sessionUser.js:32`, `sessionGuard.js:94`).
- **`POST /rora/main/auth/complete-birthday`** sets it once, then answers `409 birthday_locked` with the support contact (`birthdayService.js`).
- **The store age signal fills in** where it exists (031).

Tests on this tree: `birthdayCompletion`, `birthdayLock` and `minorModeUnknownAgeExit`, **15/15**. **CS-5's server part is done.** The prompt is the clients' work.

### 8.3 911: one call-setup endpoint (audit, source)

`/calls/create`, `/join`, `/token`, `/end`, `/leave` and `/active` live in one service; `/calls/webhook` is LiveKit's signed callback. Only `POST /rora/main/calls/token` mints a media credential, so encrypted key messages can ride on it later without changing the client flow.

Checked:
- nothing on the server records, transcribes, composites or moderates call media; the webhook reads room events only;
- livekit-server-sdk is ^2.15.

### 8.4 CS-6 item 4 (forward reuse): a coordinator decision (UNRESOLVED)

**Today** (`messagingService.js` `restageForwardAttachment`, media-safety design M04.6): a forwarded attachment becomes a **new private object owned by the forwarder**. It is admitted like any new upload, deliberately with "no borrowed assessment", so L1 and L2 run again (the caches are per owner). That keeps deletion and takedown per owner: the copy-removal-by-hash in 012 covers both copies.

**The owner's item 4** asks for the same stored object, with nothing uploaded or scanned again.

**My recommendation:** keep separate objects (ownership, deletion and takedown semantics unchanged), and reuse the **source's verdicts** for a forward of a **released source the forwarder can see**:
- the L1 clearance of the source's owner and digest;
- the source admission's L2 result.

That reveals nothing to the forwarder, who already sees the content, so there is no oracle. It gives "nothing scanned again" without a shared object. It changes the reviewed M04.6 statement, so it needs a decision first.

### 8.5 Proof

| Check | Result |
|---|---|
| I `callMinorRule` (new) | **6/6**:<br>- **the rule:** both directions, every peer, self ignored, failures and bad ids deny;<br>- **create:** a 16-17 account can't ring a non-friend and a non-friend can't ring it; a friend can; the answer carries no age wording;<br>- **open calls:** an open Main call is refused before any write;<br>- **join:** a non-friend member is refused; a friend joins and gets a token;<br>- **token:** a block after joining, or an ended friendship, stops new tokens, the teen's own included;<br>- an unreadable rule denies; adults are unaffected.<br>The REAL handlers run over an in-memory table double. |
| Negative control | Removing only the token re-check: the block-after-join test fails. Restored. |
| I `callServiceReadiness` | 2/2 (unchanged behaviour before provider checks) |
| I birthday suites | 15/15 |
| Whole vitest | **247 files, 3619/3619** |

### 8.6 Release entries and contract notes (for android and the iMac)

- **Binding refreshed:** `backend-logic/roraArch/services/callService.js` (`37580637…`). No migration and no environment variable.
- **New call answers:**
  - `403 {error, code: "call_not_allowed"}` from `/calls/create`, `/calls/join` and `/calls/token`: show "This call isn't available." with no retry loop;
  - `400 {code: "thread_required"}` for a Main create without `threadId` (no real client sends that).

## 9. The follow rule (owner decision 31 Oct, PS-SAFE-API-014 v2 and PS-AGE-API-907) and the interim privacy disclosure

### 9.1 The follow rule replaces mutual friends (source, fixture)

**The decision:** DMs and calls for a 16-17 account only with accounts the **teen follows**, not mutual friends. Both directions, new and existing threads, and the CS-2 call rule on the same predicate. Blocks always win, and the linked-parent exception stays.

**What "follows" can mean here (source and live, read-only):**
- **A Verse** has a directed follow: a persona's accepted follows are `verse_sub_accounts.acc_settings.following`. Pending requests are kept separately (`follow_requests_sent`).
- **Rora Main has none.** `socialModel` has only `friends` and friend requests. The live catalog read (`evidence/catalog/cs2v2-follow-prereq.mjs` with results: names and counts only, `BEGIN TRANSACTION READ ONLY`) found:
  - no table whose name contains "follow";
  - `friends` with 22 rows, every one with its reverse (always mutual).
  - `verse_sub_accounts.acc_settings` is `jsonb` (the rule also reads a stored JSON string defensively).
- **So on Main, the friend connection stands in:** the one Main connection the teen chooses, by sending or accepting it. It is narrower than any follow, never wider. Whether Main should get a follow is a product question, **UNRESOLVED** (§9.4).

**The rule** (`roraArch/contracts/directMessagePolicy.js` `checkMinorFollowRule`):
- Every minor-mode party (`dmsFromFollowedOnly`, which a linked parent may switch off) must follow the other.
- The requester's own rule is checked first, because its answer depends only on the requester.
- **Answers:**
  - toward a teen, the scope's ordinary refusal: Main "This person only accepts messages from friends." (unchanged); Verse "This person isn't accepting new messages.". Neither says anything about age;
  - the teen's own refusal names its rule: Main "You can only message your friends."; Verse "You can only message people you follow." (policy `following`).
- It **fails closed:** unreadable rules or personas, a malformed party, or a thrown follow read all deny with `policy: unavailable`. That now includes adult-to-adult checks while the age read is down; before, that path ran only for an `everyone` recipient.
- `cachedMinorModeFor` shares one rules read per account across a request (share search, Verse members, call peers). A failed read is not remembered.

**Where it applies:**

| Surface | Before (.1) | Now (.2) |
|---|---|---|
| Main new conversation (`/messages/thread`, `/messages/send` with a target, profile share, feed share to a profile) | toward a teen: friends | **both directions**: toward the teen (unchanged answer) and the teen writing |
| Main existing direct thread (`checkMinorDirectThread`, after the receipt) | toward a teen only | **both directions** |
| Verse DM create and 1:1 send (`contactBoundary.assertDirectMessagePersonas`) | the teen's **Main** friends, through the Main account policy | **the teen's persona follows the other persona**, both directions. A Main friendship plays no part. The other account's own setting still applies (an adult's own `friends` or `none`) |
| Profile-share recipient search | toward a teen | both directions (the teen's list shows `canSend: false` for accounts it doesn't follow) |
| Calls: create, join, token (`callMinorRule.js`, `callService.js`) | Verse personas mapped to accounts, rule on Main friends | **the same follow rule**: in a Verse call the parties are personas; in a Main call, accounts. A persona in a Main call, or an unreadable persona, denies |

**A minor-mode account's own `friends` setting.** Its only other choice is `none`, and `friends` is the 16-6 default. The follow rule now settles it. Otherwise a Verse conversation would still need a Main friendship, which the decision replaces. `none` stays `none`.

**Who it reaches:** the sender direction is new. Unknown-age accounts are in minor mode, but `requireAuth` stops them at `birthday_required` until they add one (§42.1 of Round 2: 31 dormant accounts, none signed in within 90 days). So the sender direction reaches real 16-17 accounts only (live: 1 by the sealed flag).

**Not changed (limits, in the contract):**
- Group messaging: Main groups as before; Verse group sends with more than two members are not re-checked, and Verse group member adds read the Verse `allowDMs` only. Group **calls** are covered.
- Main's people discovery (16-9) still keys on friends.

### 9.2 The interim privacy disclosure (source)

- The full proposal, ready for the owner's grant, is `privacy-interim-notice-proposal.md`.
- **The method:** an added notice in `shared/legal/catalog.json` (`interimNotices["safety-checks-interim"]`), applied to the served privacy document `privacy:2026-09-05:067c5d437baa43d7`, with the owner's exact paragraph (sha256 `254dba5b…`).
  - No document id, hash, acceptance or database row changes, and nothing is activated.
  - It retires itself when the updated policy becomes current.
- **The client render is android's:** `CurrentPolicy.jsx`, a bound file.
- **It can ship before release 2 as a web-only release:** the website bundles the catalog at build time, so it needs a deliberate Vercel deploy of the deployed web commit plus the two changes, under its own owner grant. The phones show it from their next build.
- **Fact check:** every claim is supported by the code. "Nobody at Rora opens or views the material" holds as a statement of practice: the API can't read the evidence, and the facts-only opener never decrypts the image.

### 9.3 Proof

| Check | Result |
|---|---|
| I `minorModeFollowRule` (new; the REAL rules module, policy and Verse boundary over memory tables) | **11/11**:<br>- **Main**, both directions (new and existing), the answers carry no age wording, the parent exception, `none` first;<br>- **Verse:** a followed persona may write although they aren't Main friends and the teen's Main setting is `friends`; a Main friend whose persona the teen doesn't follow is refused; a pending request doesn't count; the teen writes only to personas it follows; an adult's own `friends` setting still applies; the two Verse answers; a stored JSON string is read, and an unreadable one follows nobody;<br>- **fails closed:** rules down (adults too), a missing persona, a malformed party; the cached rules read once per account, and a failure isn't remembered |
| I `callMinorRule` (rewritten on the real rule) | **9/9**: the rule; Main create, join and token (block after join, ended connection, the teen's own token), the parent exception, fail closed, adults unaffected; Verse create (followed persona yes; Main friend's unfollowed persona no, in both directions), join and token (an unfollow stops new tokens), an unreadable persona denies |
| I `contactBoundary` | **5/5** (the persona parties and one shared rules read; a set without the actor's persona fails closed, 503) |
| I `minorMode014` | **25/25** (the teen-writing expectation updated to .2) |
| Negative controls | Removing only the requester's own check: **8 tests fail** across the three suites. Making Verse read Main friends: **5 fail**. Both restored; the restored file matches the bound hash `83bc249a…` |
| Legal | `checkLegalRelease`: the 4 inherited issues plus android's 21 client files; `activationAllowed=false`. `legalRelease`, `appVersionGate` and `riskPolicyRelease` **21/21**; `legalArtifactGuard` **2/2**; `mainBatch5ShareSend` and `msgMediaSafetySend` pass |
| Whole vitest | **248 files, 3634/3634** |

### 9.4 Release entries, contract and open questions

- **Bindings refreshed (3):**
  - `roraArch/contracts/directMessagePolicy.js` `83bc249a…`;
  - `roraArch/services/callService.js` `a8224651…`;
  - `roraArch/services/contactBoundary.js` `92e80d30…`.

  `callMinorRule.js` and `profileShareRecipientsService.js` are not bound sources. No migration and no environment variable.
- **Contract:** `contracts/minor-mode-contract.json` is now **`minor-mode-2026-10-30.2`**: the rule, the call wire, the limits and the client impact.
- **Android, client impact:** no new code, field or shape. Existing handling is enough:
  - a `403 dm_policy_blocked` shows the server's message in the Rora toast and keeps the draft;
  - Verse refusals stay "Contact is unavailable";
  - a `403 call_not_allowed` ends the ringing or joining state with no retry loop, and a token refusal mid-call leaves the room.
- **Android, privacy notice:** the one new client item is the render in `CurrentPolicy.jsx`, with its binding hash.
- **DECIDED (coordinator, 31 Oct, after #1463): (a), friends stand in on Main.** Was UNRESOLVED: Rora Main has no follow.
  - **Recommended:** (a) keep the friend connection as Main's stand-in for launch.
  - **Alternatives:** (b) build a Main follow (new table, endpoints and Main UI, so outside V14 and the sweep); (c) close Main DMs and calls for 16-17 accounts except with a linked parent.
- **Release 2 entry:** none beyond the backend deploy. The web-only privacy release is its own owner grant (`privacy-interim-notice-proposal.md` §4).

## 10. CS-6 item 4 (forward reuse, decided) and the CS-2 in-call report call details

### 10.1 CS-6 item 4: a forward reuses the source's verdicts (source, fixture)

**The decision** (coordinator, 31 Oct, accepting §8.4): keep separate objects (M04.6: ownership, deletion and takedown stay per user). For a forward of a released source the forwarder can already see, reuse the source's L1 clearance and L2 result: a server-side copy and no rescan. The owner was told and may override.

**What the measurement showed first (source):**
- A forward was already a server-side copy: `messagingService.restageForwardAttachment` reads the source's stored bytes, so the client uploads nothing.
- Neither cache could match it, though. Staging runs L1 on the bytes as uploaded, then the safe decoder re-encodes them, and the bucket keeps the decoded bytes. So:
  - the source owner's L1 clearance is for the ORIGINAL digest;
  - a forward staged the STORED bytes and decoded them again, which gives a new digest.
- L2 rows are keyed by the stored object's digest and owner (`media_screening_results`; live: present, 25 completed rows, service_role SELECT and INSERT; `evidence/catalog/cs6-forward-prereq.mjs`).

**What changed:**
- **Proof of source** (`shared/forwardVerdictReuse.js` `verifiedForwardSource`):
  - the bytes read must be exactly a **published** stored object of the source sender: the `media_upload_stages` row's owner, digest and state;
  - an image or animated image only;
  - the forwarder already passed the existing gate (the source is visible to them in full; held, removed or quarantined sources are not found).
- **The copy** (`stagedMediaUpload` `forwardCopy`): proven bytes are already the decoder's output, so they are stored unchanged. The copy keeps the source's digest. Any mismatch takes the ordinary path. Only the Main DM forward sets `forwardCopy`, and a source-inventory test pins that.
- **L1** (`admissionStage` `reuseFrom`):
  - when Rora's matchers clear an upload in that request, staging also records a **derived clearance** for the stored (decoded) bytes, under the same owner and matcher set (`recordDerivedClearance`; migration 16's table and functions, no new migration);
  - a proven forward reuses the source owner's derived clearance, with the same rule as every clearance: the same matcher set, the **24-hour** window, and never past a prior match (checked first). Readiness still comes first;
  - no clearance is recorded for the forwarder, so a forward of a forward is checked again;
  - a cache hit isn't a fresh check, so it records no derived clearance (no age laundering).
- **L2** (`copySourceScreening`, before the forward and its admission job are written):
  - the source owner's completed answers for those bytes, inside the worker's 30-day reuse window, are copied to the forwarder with the **original completion time** (the window is never extended), `ON CONFLICT DO NOTHING`;
  - the worker's ordinary same-owner reuse then finds them, and the decision is still recomputed under the current mapping;
  - any failure means the worker screens as usual.
- **No oracle:** the forwarder already sees the content, and nothing about anyone else's uploads is read for them.

**Limits:**
- **Images only.** A PDF, audio or video forward needs its own registered part set for L2 (chunk 2c), so it is checked as today.
- **Before migration 16 is live** (release 2) the L1 lookups fail, so L1 runs as today. The L2 copy works from the next backend deploy.
- **The 24-hour window** is the reviewed cache rule. A forward of an older source is checked against today's lists at the moment of redistribution. Widening it (up to the table's 7 days) is a coordinator option, not taken.
- **Look Into and Verse DM forwards** keep today's path.

### 10.2 CS-2 / 16-6b: a report filed from inside a call carries the call's details (source, disposable DB)

**The request field first (contract `contracts/call-report-contract.json`, `call-report-2026-10-31.1`):**
- `POST /rora/main/moderation/report` accepts an optional `call_session_id`.
- The 201 answer adds `callContext`: `attached`, `not_attached` or `unavailable`, only when that field was sent. The report is **filed first, in every case**.
- A malformed session id is a 400, and nothing is filed.

**Migration PLATFORM_SWEEP 17** (`PLATFORM_SWEEP_2026-10-31_17_report_call_context.sql`):
- **`content_report_call_contexts`:** one row per report (FK `content_reports` ON DELETE CASCADE). It is a snapshot: session id, scope, Verse key, thread id, mode, session start and end, the reporter's and the reported person's first join and last leave, and the participant count. RLS is on; service_role has SELECT only.
- **`record_report_call_context_v1(report, session)`** (SECURITY DEFINER, service_role only) attaches the details **only when the database's own rows prove** that both were participants of that session, with the scope matching the subject type:
  - the reporter by its ACCOUNT (Main) or **any of its account's personas** (Verse). The client's `subaccount_id` claim plays no part;
  - the subject by the reported account or persona;
  - self-reports, a persona of the reporter's own account, and other subject types attach nothing.
- It answers a fixed vocabulary, never a row.

**Moderators:** `reportContext.describeReportContexts` adds `context.call` to **profile reports only**, so every other report shape is unchanged. Showing it on the portal screen is a follow-up portal change.

**Live read first** (`evidence/catalog/cs2-report-call-prereq.mjs`, read-only, names and counts):
- the columns of `content_reports`, `call_sessions` (id **bigint**) and `call_participants`;
- service_role SELECT on all three;
- the new names are unused;
- 6 sessions and 6 participant rows; **4 sessions are older than 90 days**, so call records have no retention period today (see §10.5).

### 10.3 Proof

| Check | Result |
|---|---|
| I `childSafetyCs6ForwardReuse` (new) | **10/10**:<br>- **L1 stage:** a hit asks no matcher and records nothing for the forwarder; a miss is checked and remembered; window, prior match and readiness come first; a PDF is checked with its parts; a malformed derived digest is ignored;<br>- **staging:** a fresh check records the derived clearance; a proven forward is stored unchanged and asks no matcher; the same bytes without proof are decoded again and differ; a wrong proof takes the ordinary path; a cache hit records no derived clearance;<br>- **helpers:** verification (owner, digest, state, key, class, read failure); the L2 copy (window, owner swap, completion time kept, ignore duplicates, failure → 0);<br>- **wiring:** proof → copy before `addMessage`; `forwardCopy` set by the forward path only |
| Negative controls (forward) | Removing the stage reuse: **2 fail**. Always decoding: **1 fails** (the textured image; a flat colour square is a fixed point of decode and re-encode, so the test now uses a generated gradient with noise). Both restored |
| D `cs2ReportCallContext.pgproof` (postgres:17) | **10/10**:<br>- prerequisite refusal;<br>- idempotent apply;<br>- grants (anon/authenticated nothing; service_role calls and reads, cannot write);<br>- Main attach with a truthful snapshot, once;<br>- five unproven Main cases;<br>- Verse proven by the account's personas (a claimed persona is ignored), own persona and scope mismatch refused;<br>- unknown session or report;<br>- a failure answers `unavailable` and the report stands;<br>- **D-066:** the API's reader and the moderator listing as service_role through `pgRestSubset`;<br>- cascade with the report;<br>- the rollback keeps the rows (renamed aside), and re-apply works |
| Negative control (17) | Dropping the reporter-participation proof: the "reporter who wasn't in the call" case attaches, so the proof fails. Restored |
| I `cs2ReportCallContextRoute` (new) | **3/3**: filed then attached; unproven and failed attaches answer truthfully while the report stands; no field means an unchanged answer; a malformed id is a 400 with nothing filed |
| I report suites | `mainBatch5Reports`, `mainBatch4Reports`, `feedbackVerseLink`, `mainBatch5BugReport` pass, with the listing shape unchanged for non-profile reports |
| I forward and staging suites | 24 files, 494/494 |

### 10.4 Release entries (release 2)

- **Migration 17**, sha256 `f1f6219b1714b2e42cc8a5048b9377dbe2f91b8c55ded438d9041bc7ec581530`; rollback `5bbda34f54a9e64039c81cdb8479d60b415fc81c8851cab08db7d595c81d8bdf`.
  - **Sensitivity:** a new table and a new function on the moderation reports path; no existing table, function, row or grant changes.
  - **Rollback:** data-preserving (the table is renamed aside).
  - **Prerequisite read:** `cs2-report-call-prereq.mjs`.
  - **Order:** any order relative to 15 and 16, before the backend. Without 17, `callContext` answers `unavailable` and the report is filed.
  - **After apply:** the catalog check (table, RLS, grants, function EXECUTE); the D-066 runtime read is `readReportCallContexts` and a `record_report_call_context_v1` call on an unknown report (answers `report_unknown`), as service_role.
- **Forward reuse:** no migration of its own. It uses migration 16, and the L2 copy uses existing grants.
- **Bindings refreshed (5):** `messagingService.js`, `shared/mediaUpload.js`, `shared/stagedMediaUpload.js`, `moderationArch/moderationController.js`, `moderationArch/moderation/reportContext.js`.

### 10.5 Legal-text facts gathered here (for the CS server-source's LEGAL FACTS list)

- **(b) Call details:**
  - `call_sessions` holds the scope, thread, mode, times and room; `call_participants` holds who and when they joined and left.
  - **No retention period is set in code** (live: 4 of 6 sessions are older than 90 days). `call_participants` is purged at account deletion (the deletion manifest).
  - A report's call snapshot lives as long as its report.
  - **PROPOSED:** call session and participant rows are deleted 90 days after the call ends, unless a report holds a snapshot (that is independent of the rows).
- **(e) Screening:** the L1 clearance window is 24 hours at stage, and the table is pruned at 7 days (migration 16). Derived clearances follow the same rule. L2 answers are reused for 30 days (the worker's `REUSE_TTL_SECONDS`); the rows themselves have no prune in code; they are purged with the account (the deletion manifest) (**PROPOSED:** delete 30 days after completion). The remaining facts come with the CS server-source.

## 11. The interim privacy web release, prepared (owner decision 31 Oct, coordinator #254), and PS-SEC-DEP-025 applied

### 11.1 `server/privacy-interim-web` (assembled and checked; not built, not deployed)

- **The live website** (read-only):
  - `vercel inspect rorasocial.com` reads `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN`, aliased to `rorasocial.com`, `app.rorasocial.com` and `www`;
  - the Vercel API gives `gitSource.sha` `55a42b251f6fe49b9eedc4dde94fc4b5e75c78d3` (R4, ref `server/main-batch5-r`), the same as the MAIN-B5 round-4 receipt;
  - no newer production deployment exists. This is the rollback target.
- **The branch**, built with git plumbing (a temporary index; my worktree never left `server/platform-sweep`):
  - `2d6c75830609d978caf1a125ce24f4f53ddf4626`: android's `c37dee83` (CurrentPolicy.jsx and CurrentPolicy.test.mjs), with android's authorship. The `git patch-id` is identical to `c37dee83`, both blobs are equal, and R4's CurrentPolicy.jsx equals `c37dee83`'s parent's;
  - `e3fe4906d4b9d71002ff465d684efe61c64a40d8`: the catalog blob of `2739820c` (R4's catalog equals `2739820c^`'s, so this is exactly R4 plus `interimNotices`), and the `release.json` binding for CurrentPolicy.jsx `1b026e10…` → `ef4d35b2…`. That equals android's `legal-binding-request.json` `required` hash. No other change.
- **Checks on `git archive e3fe4906`:**
  - `assertLegalArtifactIntegrity()` (the web build's own `buildStart` guard) **PASS**: 349 bindings, `activationAllowed=false`;
  - `checkLegalRelease` shows only the 4 inherited issues;
  - `node --test src/pages/legal/CurrentPolicy.test.mjs` **4/4**, run against the branch's real catalog, with the worktree's installed modules linked read-only (nothing installed);
  - the notice applies to the served privacy id, its sha256 is `254dba5b…`, and the only new key is `interimNotices`. `documents`, `current` and `upcoming` are identical to R4.
- **Push:**
  - the guard (`rora-frontend/vercel.json` `git.deploymentEnabled:false`) is present at R4;
  - R4's workflows trigger only on `main` pushes and pull requests, so the push started no Actions run;
  - `vercel ls rora` afterwards shows no new deployment.
- **Not built:** `check_go client-build-check` answered **no** ("not in task server-fix-continue.allowed_side_effects"). The build is grant step B (`privacy-interim-notice-proposal.md` §6), with the deploy (W1), the passive check (V) and the rollback.
- **Passive baseline** (`evidence/interim-web/interim-notice-check.mjs` plus its results):
  - on both hosts, `/privacy` answers 200 and 61 assets are read;
  - `catalogReached` is **true** (the positive control: the served privacy id is in the bundle);
  - `sectionId` and `paragraph` are **false** (no notice served today, as expected).

### 11.2 PS-SEC-DEP-025: applied on source (`check_go backend-dependency-update` GO in this task)

- **Before:** `npm audit --omit=dev` showed 1 critical (proxy-addr), 6 high (axios, body-parser, follow-redirects, multer, sharp, zod) and 1 moderate (qs).
- **Applied:**
  - `npm install --save-exact axios@1.21.0 multer@2.5.0 sharp@0.35.5 body-parser@2.4.0`. The first run wrote caret ranges, so `--save-exact` restored the manifest's exact pins;
  - then `npm audit fix` (no `--force`): proxy-addr 2.0.8, follow-redirects 1.16.2, qs 6.17.1 and zod 4.6.7 (inside `^4.3.6`).
  - Only `backend-logic/package.json` and `package-lock.json` change.
- **Lockfile:** sha256 `c71cf5a5f14155e0e848c29566cd8ddcd7fa13d90f7b7161c0d160a3d83e49f5`; `npm ls --omit=dev` is clean.
- **After:** `npm audit --omit=dev` shows **0**. With dev dependencies included: 2 moderate (nodemon, minimatch), dev only, not shipped.
- **Gates**, on the tree that `npm ci --prefix backend-logic` installed from the lock (the CI's own steps):

| Gate | Result |
|---|---|
| `node --test infra/release/ciGate.test.mjs` | **11/11** |
| Whole vitest | **250 files, 3647/3647** |
| The CI `security-node` proofs (9, disposable postgres:17) | **all pass**: childSafetyL1Evidence 28, heldTexts 20, accountDeletionReview 11, takedownRequests 16, leastPrivilegeGrants 10, auditReaderRole 19, parentLinks 19, parentControls 30, ageSignalSequences 11 |
| Round 3 proofs on the same tree | CS-1 parts SQL 14/14, CS-6 verdict cache 8/8, migration 17 10/10 |

- **Bindings refreshed (2):** `backend-logic/package.json` and `backend-logic/package-lock.json`. `checkLegalRelease` shows the 4 inherited issues plus android's 21 client files.
- **At release 2:** no install at the grant. The grant session verifies the lock sha in R and `npm audit --omit=dev` (0 critical/high), and Railway's `npm ci` installs this lock.

## 12. CS-3 (PS-SAFE-API-908, P1): reported DM conversations preserved under the 1-year hold (source, disposable DB)

**The owner's item:** on a child-safety report or an L1 match, preserve the related DM thread for a bounded window around the reported content: message ids, text and timestamps.
- It goes under the same 1-year legal hold and access restriction.
- It goes into the restricted export (ids and text only; media stays sealed).
- Purpose: enticement and trafficking, which the REPORT Act added, mostly happen in DMs.

**What existed (source):**
- MAIN-B5's `child_safety_preservations` snapshots **posts and comments only**, when a moderator removes a CSAM-reported item.
- CHILD-SAFETY-L1 evidence records a match's `conversation_id`, for **Main** uploads only.
- No DM text was preserved anywhere.
- `submitReport` doesn't check that a DM reporter is in the conversation. So the preservation must prove that itself, or anyone could freeze a stranger's conversation for a year.

**Live reads first** (`evidence/catalog/cs3-dm-preservation-prereq.mjs` and `cs3-media-refs-prereq.mjs`, read-only, names and counts):
- the columns of the Main and Verse message, thread and participant tables, the evidence and the cases;
- no triggers on `content_reports` or the evidence table;
- 0 `csam` reports, 0 non-test evidence rows, 2 cases;
- `main_messages` (35) and `dm_messages` (1) register their media in `media_storage_references`;
- `touch_media_fence_v1` and `child_safety_operator_session_v1` are present.

**Migration PLATFORM_SWEEP 18** (`PLATFORM_SWEEP_2026-10-31_18_child_safety_conversations.sql`):
- **Triggers** (atomic with their event):
  - `content_reports` AFTER INSERT when the reason is `csam` and the subject is a Main or Verse DM message, an account (the reporter's direct Main conversation with it) or a Verse persona (the direct Verse conversation);
  - `child_safety_known_content_evidence` AFTER INSERT for a real match with a `conversation_id`.
  - Both are **exception-guarded**: a preservation that fails can never block the report or the L1 match record. It is recorded in `child_safety_conversation_preservation_failures` (state code and message only) and retried by `retry_child_safety_conversation_preservations_v1` (service_role).
- **Who:** the reporter (or the uploader) must be a participant, from the database's own rows. A Verse participant is proven through **its account's personas**; the client's persona claim plays no part. Otherwise nothing is preserved, and the report stands as before.
- **The window:** the anchor (the reported message; for a match or a profile report, the event's time), up to 100 messages at or before it from the 30 days before, and up to 50 after it from the 7 days after that exist at preservation.
  - Each message keeps: id, sender (account; persona for Verse), sent, edited and visible times, the stored text column **and the sealed copy** with its binding context, and the attachment count.
  - The sealed copy is the AES-GCM envelope bound to the original row (`main_messages:<id>:body`, `dm_messages:<id>:content`). It opens only with the application's key, which the database never holds.
  - No media bytes are copied. Participants are kept with their account ids and usernames at preservation.
- **Media:** for a reported DM message, the message's child-safety case is opened (origin `user_report`, as the L1 path opens its own) or reused under the one-open-case index. The message's own stored objects are then held in `child_safety_preserved_media` (the table the byte-removal gate refuses), each taken under its storage fence. An object whose removal had already begun is recorded `held: false` with its fence state, **never claimed**.
- **Restricted:** four new tables with RLS on and **no privilege for anon, authenticated or service_role**. `export_child_safety_conversation_v1` is root only, needs a live privileged session and a 3-300 character purpose, writes every use to `child_safety_conversation_access_log`, and returns ids, times and text only (no media location). It is wired to no route.
- **Retention:** `preserve_until >= preserved_at + 1 year`. Nothing prunes these rows (the evidence precedent). No column references `rora`, so the copy outlives the messages and the accounts. This is the deletion manifest's "evidence has a separate restricted retention review".

**The API:**
- **`matchHandling.describeSurface`:** a Verse DM upload names its thread (`verse/<type>/dm/<uuid>` and Look Into's `verse-dm/…/<uuid>/…`), so a match there preserves that conversation. A Main thread id is digits, a Verse one a uuid.
- **`accountLifecycleScheduler` `known_content_recovery`:** the job now also runs `retryConversationPreservations`. Both always run, the first failure is the job's answer, and there are no counts out. A preservation still failing after 3 attempts fails the job, so the operator alert fires; its text now reads "match record or conversation preservation".
- **The owner's opener:** `moderationArch/childSafety/preservedConversationText.js` and `scripts/openPreservedConversation.mjs`.
  - Input: the export rows. Output: a 0600 file with the ids, times and text, the sealed copies opened with the protected-data key.
  - It refuses an envelope whose recorded context isn't its own row, and rows of two preservations.
  - It prints counts only.

**Runbook addition** (the owner's direct session, for a CyberTipline report):
1. Find the preservation: `SELECT preservation_id, trigger_kind, message_count, preserved_at FROM child_safety_preserved_conversations WHERE case_reference = '<case>' OR content_report_id = '<report>'` (metadata only).
2. Export it: `SELECT json_agg(e) FROM export_child_safety_conversation_v1('<preservation>', '<root actor>', '<live session>', '<purpose>') e`, saved to a file. The access is logged.
3. Open it: `node scripts/openPreservedConversation.mjs export.json opened.json`, with the backend's protected-data keys in the environment.
4. Attach the text to the report. Never forward media: it stays sealed.

### 12.1 Proof

| Check | Result |
|---|---|
| D `cs3ConversationPreservation.pgproof` (postgres:17; messages sealed with a fixture key) | **15/15**:<br>- prerequisite refusal; idempotent apply with both triggers;<br>- **restricted:** anon, authenticated and service_role read none of the 4 tables and call neither the preservation nor the export; service_role calls only the retry;<br>- **the window:** 151 messages = the anchor + 100 earlier + 50 later; the older-than-30-days and later-than-7-days messages are excluded; sealed copies with contexts; participants;<br>- **case and media:** case opened (`user_report`, no opener); the live object held, the one whose removal began recorded `held: false`;<br>- once per report; a second participant's report reuses the case;<br>- **nothing preserved** for an outsider, another reason or a missing message, and each report stands;<br>- **profile reports:** the direct Main conversation; none for a self-report or with no conversation;<br>- **Verse:** proven by account personas, persona reports, the reporter's own persona refused;<br>- **L1 match:** preserved under the match's case (Main and Verse); none for a vendor test image, an uploader outside the conversation, or no conversation;<br>- **a failure** (fence function hidden) doesn't block the report; it is recorded (42883), and the retry completes it through the API's own wrapper as service_role;<br>- a stuck failure fails the job; before 18 the retry is a no-op;<br>- **the export:** admin, no session and no purpose refused; 151 rows with no media location; access logged; the opener opens every sealed copy and refuses a foreign context;<br>- the copy outlives deleted messages and a deleted account;<br>- rollback keeps every row (renamed aside), and re-apply works |
| Real bug found by the guard | With no anchor message, `m.id::text = v_anchor` is NULL, which broke the NOT NULL `is_anchor` and preserved nothing. The trigger recorded it as a failure, as designed, and the proof caught it. Fixed with `coalesce(…, false)` |
| Negative controls | Removing the participant check: the outsider case preserves, so the proof fails. Removing the trigger's exception guard: the report insert itself fails. Both restored |
| I `cs3ConversationPreservation` (new) | **5/5**: surface conversation ids; the recovery job runs both and answers the first failure; the retry wrapper (no-op, applied, stuck with counts only, unavailable); the opener's stored, marker and empty bodies and its refusals |
| Whole vitest | **251 files, 3652/3652** |

### 12.2 Release entries and legal facts

- **Migration 18**, sha256 `9262d23109a63ed8216639027d31c5d1df7f2a34c96bdc0dae61a52a2589d6e5`; rollback `798a11f13e39dab881432eb3ecee9b76905786cddb71ac4364224b619d0ae6a9` (§16 folded in the `child_grooming` reason; before that `79c14387…` / `96d52e21…`).
  - **Sensitivity:** child-safety evidence and legal hold; two new triggers on existing tables, both exception-guarded; it opens child-safety cases for reported DM messages; no existing table, function, row, RLS or grant changes.
  - **Rollback:** data-preserving (the rows are kept, renamed aside).
  - **Prerequisite reads:** the two `cs3-*` scripts.
  - **Order:** after 01 and 04 (the evidence), any order relative to 15-17, before the backend. Without 18 the retry is a no-op, and nothing is preserved.
  - **After apply:** the catalog check (4 tables with RLS on and no API privileges; 2 triggers; function EXECUTE only for the retry by service_role). The D-066 runtime read is `retry_child_safety_conversation_preservations_v1` as service_role (answers counts), and a direct read of each table as service_role (refused, 42501).
- **Bindings refreshed:** `roraArch/services/accountLifecycleScheduler.js`.
- **LEGAL FACT (a), set in code:**
  - **window:** the reported message, up to 100 messages at or before it from the 30 days before, and up to 50 after it from the 7 days after that exist when it is preserved;
  - **retention:** at least 1 year (`preserve_until`), never pruned automatically;
  - **access:** root only, logged.
  - The window values are set in code; the owner may change them.
- **Not in this chunk (limits):**
  - **A reason for enticement or grooming:** the only member-selectable child-safety reason is `csam`. A grooming report filed as "Other" doesn't preserve. Adding one is a report-reasons change (a CHECK and the Report overlay list), so the owner decides it.
  - **Group conversations:** the window covers Main group threads too (a reported group message), but a profile report looks for direct conversations only.
  - **Portal:** the case screen doesn't show the conversation preservation yet (`admin-portal-build` is GO in this task; a follow-up).
  - **NCMEC registration:** the owner can now say the related messages are included (brief Part 5 §3), once 18 is live.

## 13. CS-6 item 2: the send contract under the owner's 31 Oct decision (answers android CS6-PRESEND-1, #1479)

**The decision** (coordinator note on #1479):
- **Item 1** (scan while composing) is **deferred until after release 2**: no pre-send API.
- **Item 2:** confirm what today's flow does and build only the gaps. The rules:
  - no visible scan state anywhere;
  - the sender's media behaves like text;
  - the recipient sees nothing until every check passes, then sees the message at its send-time position;
  - markers never differ for held media;
  - a block removes the sender's copy like a moderation removal;
  - a scanner error is retried automatically, fails closed, then shows "Couldn't be sent";
  - for posts, the author sees it at once and others once it clears.

**The contract:** `contracts/cs6-send-contract.json`, **`cs6-send-2026-10-31.1`**. It supersedes C6 §2, the sender labels. C6 §1, the wire, is unchanged.

**What exists (source):**

| Owner rule | Server today |
|---|---|
| Recipient sees nothing until cleared | A held row has `visible_at` NULL and is never delivered (MEDIA_SAFETY 02/05). Unread counts, read marks and the inbox snapshot use delivery order. |
| No push or preview before release | `dmNotificationProducer` skips held messages, and the release re-arms them. Doorbells, the unread signal, inbox events and activity run once from the release outbox (06/07). |
| Send-time position | History pages keep `(created_at, id)`; since pages follow delivery order (`nextSince`). |
| Markers don't differ | No per-message held or delivered field goes to another participant; the read mark is the newest delivered message. |
| Block = moderation removal | An L2 or human refusal reaches the owner as `removed_notice` with an owner-safe reason (never a child-safety code), plus `admission.state: refused`. L1 refuses at upload with the generic definite 400. |
| Posts | The read filter shows the author's held post (`under_review_notice`) and returns nothing to others. |
| Sender wire | `_moderation.admission.state` ∈ `checking`, `awaiting_review`, `released`, `refused`. The client now renders the first three as a normal sent message. |

**The two gaps (server, still to build; their wire is fixed in the contract):**
- **G1, owner media while held.** An open admission sets the subject `soft_hidden` / `pending_review`, and `authorize_owned_media_v4` then refuses every viewer, the owner included: posts (`visibility_state<>'visible' OR decision_state='pending_review'`), Main DM and Verse DM branches. So today a sender or author can't open their own media until it clears.
  - **Fix:** a guarded in-place patch, live-md5 anchored, as MAIN_B5R2 D10 did. It allows only `p_viewer = owner` when the only hiding reason is an open admission (`checking` or `awaiting_review`). Removals stay refused to everyone.
  - **Until it lands:** clients render such media as still loading.
- **G2, scanner error → "Couldn't be sent".** The worker retries provider and config failures (up to 8 attempts in function mode), then holds them for a person (`awaiting_review`, `screening_unavailable` or `required_capability_unavailable`).
  - **Fix:** for message subjects, the exhausted retries end the admission terminally (never delivered, no human-queue entry), and the owner view says `admission.state: failed`.
  - **To check before building:** the database mechanics (a state or a reason), so that a scanner failure never counts as a moderation removal against the user.
  - Posts keep today's hold for a person.

**Proof:** `tests/cs6SendContract.test.mjs` **3/3**.
- The contract's examples equal `ownerAdmissionView`'s output for `checking`, `awaiting_review`, `released`, `refused` and a child-safety refusal (no reason shown).
- `failed` is pinned as not yet produced.
- The read filter's owner views (`removed_notice`, `under_review_notice`) are pinned in source.

**Order from here:** G1 and G2 (with their proofs), the `child_grooming` report reason (#256), then the ONE CS server-source.

## 14. CS-6 item 2 gap G1 (PS-SAFE-API-912, P2): the sender or author opens their own media while it is checked (source, disposable DB)

**The rule** (owner, 31 Oct; contract `cs6-send-2026-10-31.2`): the sender's media behaves like text, and the author sees a post at once. Before this, an open admission hid the subject, and both byte authorities refused every viewer, the owner included. So a sender's own held attachment answered 404 to its sender.

### 14.1 What changed (source)

- **Migration 19** `PLATFORM_SWEEP_2026-10-31_19_owner_held_media.sql` (sha256 `ce99cdb3…`; rollback `097b72ae…`):
  - **`media_owner_held_view_v1(subject_type, subject_id)`** is true only when the subject's ONLY hiding reason is the open check. The database's own rows prove it:
    - **Messages** (Main DM, Verse DM, Verse chat):
      - the state is `soft_hidden` or `quarantined`, with `pending_review`;
      - the current admission (`metadata.admission.admissionId`) is `checking` or `awaiting_review`, and no admission of the subject is `refused`;
      - the admission is not restricted (`media_safety_admission_restricted_v1`: no child-safety code, no open case, no specialist match or suspicion);
      - every reason code on the state is one the admission produced: its hold reason, its suitability codes, a person's `hold` codes, or the operational hold codes. A state another writer changed (a text decision, a report action) fails.
    - **Posts:**
      - the publication gate's machine hold: `soft_hidden` + `pending_review`, no person's action, not cleared;
      - `publicationGate.holdReason` is `uncertain_result`, `provider_unavailable` or `unsupported_format`;
      - not restricted, and only operational reason codes.
    - Anything else is false, and every comparison is NULL-safe (`coalesce(…, false)`).
  - **`authorize_owned_media_v4`** is patched in place: each of its 5 moderation RETURN guards becomes `(<live guard> AND NOT coalesce(p_viewer=o.owner_user_id AND media_owner_held_view_v1(…), false))`.
    - Without the `coalesce`, an anonymous viewer (`p_viewer` NULL) would make the guard NULL and skip the RETURN (fail open). The proof's anonymous rows pin this.
    - The definition must have the live md5 `d341e136…` (read 31 Oct), and the anchors must occur exactly as expected: post 1, Main DM 1, Verse DM 1, Verse chat 2. Otherwise it refuses and changes nothing; a second run changes nothing. The patched md5 is `1592aaed67aacbe012d5030725b3fbe1`.
  - **`get_channel_hub_attachment_access_target_v2(message, attachment, viewer)`** is the live v1 body plus `owner_held`. It answers the sender (the send receipt's actor) while the admission is open and the helper holds. v1 is unchanged.
- **API** (`verseArch/channelHub/attachments/attachmentModel.js`, `attachmentService.js`):
  - The model calls v2 with the viewer. It falls back to v1 only when v2 is absent (`PGRST202`/`42883`), so the backend tolerates 19 being absent.
  - The service also accepts the sender's own `under_review_notice` view, but only when the database returned `owner_held` and the viewer is the message's sender.
- **Delivery stays private:** `resolveMediaDelivery` tries the anonymous authority first, so owner bytes while held are always PRIVATE (never public or shared-cacheable).
- **Limit:** a post that the worker or a person holds for review (`quarantined`) keeps today's author view: the under-review notice, media not served. Recorded in the contract (`sender.media.limits`).
- **Contract** `cs6-send-2026-10-31.2`: the wire is unchanged (the bytes route answers 200 instead of 404 to the owner). Clients keep the "still loading" rendering of an own held 404 until release 2 is live.

### 14.2 Proof

- **`node tests/cs6OwnerHeldMedia.pgproof.mjs`: 10/10** on disposable PostgreSQL 17.11. It runs the LIVE authorities captured read-only on 31 Oct (`tests/fixtures/cs6OwnerHeldMediaLive-2026-10-31.sql`, sha256 `8fe2d732…`, generated by `evidence/catalog/cs6-g1-fixture.mjs` from `cs6-g1g2-prereq-results.json`).
  - **G0:** 13 functions are md5-identical to production.
  - **G1 (the gap, and the negative control):** before 19, the owner is refused on every branch and on Channel Hub v1.
  - **G2:** a drifted function is refused and nothing changes (the helper is rolled back with it). The migration applies, and a re-run is a no-op.
  - **G3:** on 4 message branches × checking / held for review / a person's hold, the owner reads; the peer, a stranger and an anonymous viewer never do.
  - **G4:** these stay refused to the owner: refused, a restricted code, an open child-safety case (then a resolved case, which reads), a foreign reason code, no admission, a person's refusal, and an earlier refused revision.
  - **G5:** released messages read as before.
  - **G6:** the author reads during the post gate's 3 machine-hold reasons and nobody else does. These stay refused to the author: a text hold, a person's hold, a human clear marker, a worker quarantine, restricted, removed, no gate, an open case.
  - **G7:** Channel Hub v2 gives the sender the row (`owner_held` true) while checking or held; others get nothing; refused and restricted get nothing; released is unchanged; v1 is unchanged.
  - **G8:** SECURITY DEFINER, EXECUTE for service_role only. **D-066:** service_role calls `authorize_owned_media`, the helper and v2; anon is refused.
  - **G9:** the rollback restores md5 `d341e136…` exactly and drops v2 and the helper (the gap returns). A second rollback changes nothing, and re-applying works.
- **`npx vitest run tests/cs6OwnerHeldChannelHub.test.mjs`: 8/8.** Service: the sender is served only with `owner_held` + their held view; peer, unmarked, removal and omitted are refused; released is unchanged. Model: v2 with the viewer; v1 fallback only on a missing function; other errors propagate. **Negative control on the base code: 4 fail** (the new behaviour) and 4 pass (the unchanged refusals).
- **Other suites:**
  - `channelHubPrivateAttachmentLifecycle.contract.mjs` 14/14 (same on the base);
  - `cs6SendContract` 3/3 (version `.2`);
  - **whole vitest 3663/3663, 0 failed files.**
- **Live read** (`evidence/catalog/cs6-g1g2-prereq.mjs`, read-only, names and counts only):
  - 3 open admissions (`awaiting_review`, `verse_resource` slot subjects: no state row, not served by these branches);
  - 1 post at `soft_hidden` + `pending_review` with a gate marker;
  - 13 posts and 1 Main DM message quarantined without an admission or gate marker (unchanged: they fail the helper).

### 14.3 Release entries (release 2)

- **Migration 19:** sha256 `e8fb44ffa8b4a399a20703e4074d495fbc773a2606e36fd560d04b48daab55e7` (was `ce99cdb3…` before §15 added `failed` to its v2 list); rollback `097b72ae0d931284f5c439be3e1f3a7125bc8b2c4632f6c37b28e0f421d701b8`.
  - **Sensitivity:** SENSITIVE by kind (media byte authorization). It only adds access, only for the owner, only while the check is open. Pre-approved (A3).
  - **Order:** any order after MEDIA_SAFETY 01-09 (live). No data is written.
  - **Before applying:** re-run `evidence/catalog/cs6-g1g2-prereq.mjs` and confirm the `authorize_owned_media_v4` md5 is still `d341e136…` (19 refuses otherwise).
  - **Verify after applying:** the md5 is `1592aaed67aacbe012d5030725b3fbe1`; the helper and v2 have EXECUTE for service_role only. D-066: one service_role call of v2.
- **Binding refreshed (1):** `backend-logic/verseArch/channelHub/attachments/attachmentService.js` → `578a78c4…`. `checkLegalRelease` shows the 4 inherited issues plus android's `rora-frontend` bytes (folded at the CS server-source). `activationAllowed=false`.

**Next:** G2 (exhausted scanner retries end a MESSAGE admission terminally as `failed`; first check the mechanics so it never counts as a moderation removal), then the `child_grooming` reason (#256), then the ONE CS server-source.

## 15. CS-6 item 2 gap G2 (PS-SAFE-API-912, P2): a message whose checks could not be completed ends as "Couldn't be sent" (source, disposable DB)

**The rule** (owner, 31 Oct; contract `cs6-send-2026-10-31.3`): a scanner error is retried automatically, fails closed, then shows "Couldn't be sent". Before this, both writers ended an exhausted scan in a hold for a person (admission `awaiting_review`). The message then waited for a reviewer with nothing to look at, and the sender saw a normal sent message forever.

**The coordinator's CS-6 item 5 decision** (rolling re-scan) is recorded: item 5 is built after release 2, together with item 1. Until then the no-backfill rule (PS-U.05) governs live behaviour, and it is not in release 2.

### 15.1 What changed (source)

- **Migration 20** `PLATFORM_SWEEP_2026-10-31_20_screening_failed.sql` (sha256 `bf025426…`; rollback `2ed9a181…`):
  - **`media_admissions_state_check`** gains `failed`. It is added NOT VALID, then validated (live: 38 rows, all valid).
  - **`media_safety_fail_message_admission_v1`** is the one writer of `failed`. It acts only on a MESSAGE admission that is still `checking` and NOT child-safety restricted; a restricted one raises (RMS04), because a person always reviews a child-safety signal.
    - It sets `failed` + `screening_unavailable`.
    - When the subject's state is exactly the admission hold (soft_hidden + pending_review, no person's action), it becomes **soft_hidden + clean** with `["screening_unavailable"]`. The message stays hidden from everyone and is out of every queue (queues read pending_review/flagged). It is never `removed` or `actioned`, which is what counts against an account (`privilegeRouter` counts `removed`).
    - It syncs the envelope and appends one `auto_flagged` event (admissionState `failed`, job, attempt).
  - **Six md5-guarded in-place patches.** Each must match the live md5 and contain its one anchor exactly once; a re-run is a no-op.
    - `media_safety_fail_job_v1` (`9d26afac…` → `052a6c1f…`): on the last attempt, a non-restricted checking MESSAGE goes to the new writer.
    - `media_safety_apply_automated_decision_v1` (`854d1d1b…` → `1f198235…`): a worker `hold_review` goes to the new writer only when all of these hold:
      - the subject is a MESSAGE and the result says `decision.exhausted`;
      - the writer did not choose the hold itself (`reason` NULL) and there is no anomaly;
      - the decision and suitability codes are only `screening_unavailable` / `required_capability_unavailable`;
      - there is no child-safety match, suspicion or restricted review, and the admission is not restricted.
    - `media_safety_release_guard_v1` (`d8e5fb24…` → `268ee550…`), `media_safety_held_target_v1` (`17e03f35…` → `f7b5d3c3…`) and `get_channel_hub_attachment_access_target` (`b60c975a…` → `0352e18d…`): `failed` keeps a message hidden (no visible state, no inbox event, no bytes).
    - `media_safety_human_decision_v1` (`fa8eb5d2…` → `006bfdbe…`): a failed admission is final (`review_conflict`). `media_safety_release_v1` already refuses it.
  - **Migration 19's v2 byte target** also lists `failed` (19's sha is now `e8fb44ff…`; 19's proof is still 10/10).
- **Worker** (`embed-worker`):
  - `media_assessment.decide_subject` sets `decision.exhausted` only when every hold reason came from retries that ran out, and nothing was refused, found, pending or child-safety-flagged.
  - `media_result.build_result` carries the flag.
  - `rora_embed_worker`: the writer's `screening_failed` → job action `failed` (counted `failed`), on both the decision and the job paths.
  - An older database ignores the flag, and an older worker never sends it, so deploy order doesn't matter.
- **API owner view:**
  - `shared/mediaAdmission.js` `ownerAdmissionView` produces `failed` (no reasonCode, stage automated).
  - The read filter maps a `failed` marker (no reason, automated) and treats `failed` as decided: it never announces it against a mismatched ledger row.
  - `ADMISSION_STATES.FAILED` is added.
- **The sender's Retry** is a NEW operation (the client deletes the failed copy through the ordinary owned delete; `mutateOwnedMessage` keys on the sender, not on delivery).
- **Limit (unchanged, recorded in the contract):** a provider timeout or permanent failure is held for a person at once (not retried). Posts and slot subjects keep today's hold for a person.

### 15.2 Proof

- **`node tests/cs6ScreeningFailed.pgproof.mjs`: 9/9** on disposable PostgreSQL 17.11. It runs the LIVE writers, guards and triggers captured read-only on 31 Oct (`tests/fixtures/cs6ScreeningFailedLive-2026-10-31.sql`, sha256 `ecb162e1…`, from `evidence/catalog/cs6-g2-fixture.mjs`; tables the capture lacks are minimal and named in the header).
  - **S0:** 12 md5-identical to production.
  - **S1 (the gap, and the negative control):** before 20, both writers put an exhausted message in a person's queue.
  - **S2:** drift is refused with nothing changed (the constraint and new function roll back with it); applying works; a re-run is a no-op.
  - **S3:** the job writer's last attempt ends a Main DM, Verse DM and Verse chat message as failed: the state, subject, envelope, job and one event all match. Attempt 3 of 8 still retries.
  - **S4:** the decision writer: an exhausted hold ends as failed (both operational codes). These go to a person: no flag, a policy code, mixed codes, a suitability code, suspicion, restricted review, empty codes.
  - **S5:** restricted (a case, a code), posts and slot subjects are never ended as failed. The writer itself returns stale for a non-message and raises for a restricted one.
  - **S6:** failed stays hidden: the release guard gives RMS01; the inbox event is dropped; there are no Channel Hub v1 bytes (control: released serves them); clear, hold and refuse each get `review_conflict`.
  - **S7:** SECURITY DEFINER, EXECUTE for service_role and `rora_media_worker` only. **D-066:** the worker's runtime identity ends a message as failed through `media_safety_fail_job_v1`, and reads no table directly.
  - **S8:** the rollback restores all six live md5s and drops the writer. With failed rows present, the constraint keeps `failed`, a NOTICE gives the count, and no row is rewritten. Without them (synthetic rows removed), the six states return. Re-applying works.
- **`python3 -I embed-worker/proofs/scan_failed_contract.py`: 8/8.** It covers the flag's exact cases, `build_result` + `validate_result`, and `screen_admission`/`finalize_function_job` compiled from the worker source (the older-database path keeps `review`). **Negative control on the base worker: 7 fail and 1 passes** (the unchanged older-database path).
- **Other worker proofs:** `scan_parts_contract` 18/18. `specialist_and_result`, `vision_rendition`, `video_adapter` and `safety_unanswered` fail identically on base and new (no PIL on rora-Server).
- **API tests:**
  - `modMediaSafetyReadFilter` + `cs6SendContract`: 16/16. **On base: 3 fail** (the new failed view) and the recipient case passes on both.
  - `cs6OwnerHeldChannelHub` 8/8.
  - **Whole vitest 3666/3666, 0 failed files.**
  - node:test files importing the changed modules: `msgMediaSafetyRelease` 14/14, `msgMediaSafetyUnits` 23/23, `publicationGate.pgproof` 9/9, `seedAssetReports.pgproof` 5/5. `publicationGateEdits.pgproof` needs a private `--state=` file (environmental, like `phase6DmStack`).
- **Live read** (`evidence/catalog/cs6-g1g2-prereq.mjs`, extended: the write guard, the supersede trigger, the `moderation_events` constraints and columns, the triggers): no admission is `checking`; 38 rows; the worker role holds EXECUTE on both writers.

### 15.3 Release entries (release 2)

- **Migration 20:** sha256 `bf025426c15a4f99c51ee669d03ddc147841c6102e67b421ee0c0d842b0cb432`; rollback `2ed9a181c3da74f7dd61f714c83a09a84fd48c77f55911b34eda1c1d357d93e1`.
  - **Sensitivity:** SENSITIVE (a constraint on an existing table; the media-safety writers). It only withholds. Pre-approved (A3).
  - **Order:** after 19. The embed worker deploy (already in release 2 for CS-1 parts) carries the flag.
  - **Before applying:** re-run `cs6-g1g2-prereq.mjs`; the six md5s must still be the live ones (20 refuses otherwise).
  - **Verify after applying:** the constraint lists `failed`; the six patched md5s above; the new function has EXECUTE for service_role and `rora_media_worker` only. D-066: a worker-role call of `media_safety_fail_job_v1` on a non-existent job answers `stale`, read-only in effect.
- **Bindings refreshed (3):** `readFilter.js` → `3f765f92…`, `embed-worker/rora_embed_worker.py` → `b701d783…`, `moderationArch/shared/contracts.js` → `2b234a1e…`. `checkLegalRelease`: the 4 inherited issues plus android's `rora-frontend` bytes. `activationAllowed=false`.

**Next:** the `child_grooming` report reason (#256), then the ONE CS server-source (LEGAL FACTS a-g; android's latest cumulative binding request, with hashes verified).

## 16. The `child_grooming` report reason (owner decision 31 Oct, CS-3 / PS-SAFE-API-908), and the interim web release receipt

### 16.1 The reason (source, disposable DB)

**The decision:** label "A child is being groomed or exploited", code `child_grooming`. It routes to the child-safety queue like `csam` and triggers the same DM conversation preservation (migration 18: the same window and 1-year hold).

**What changed:**
- **API vocabulary** (`moderationArch/shared/contracts.js`):
  - `REASON_CODES.CHILD_GROOMING` is added;
  - `MAIN_REPORT_REASONS` lists it directly after CSAM (`detailsRequired` false), so `GET /rora/main/moderation/report-reasons` serves it and `POST /report` accepts it;
  - it joins `CHILD_SAFETY_RESTRICTED_CODES`. The portal therefore pins such reports in the child-safety section (`childSafetyReasonCodes`), the subject goes only through the child-safety workflow, and its owner is never told the reason (`ownerSafeReasonCode` null).
- **It is NOT added to `HARD_POLICY_REASONS`:** one report doesn't quarantine on arrival (csam does); the ordinary thresholds apply. This is recorded in the contract as a one-line coordinator or owner choice.
- **Migration 18** (now sha256 `9262d231…`; rollback `798a11f1…`; still source-only, so the reason is folded in rather than added as a new migration):
  - `content_reports_reason_code_check` accepts it: a superset, NOT VALID then validated (live: 3 reports, all `spam`).
  - `media_safety_restricted_codes_v1` lists it. The function is replaced only from its live md5 `feff0b11…`. Live, no index, constraint or view uses it; four functions call it.
  - The report trigger and the preservation function accept `csam` or `child_grooming` (NULL-safe).
  - The prerequisite check now also requires the restricted set.
  - **Rollback:** the restricted set returns to its exact live definition. The constraint returns to its live list only when no report uses the code; otherwise it keeps it with a NOTICE and rewrites no row.
- **The same restricted set in all four places:** API, database, portal (`rora-admin-portal/src/lib/constants.js` reason list and label, `mediaSafety.js`) and the media worker (`media_policy.py`). The portal change ships with the portal dist rebuild, which is already a release-2 grant step.
- **Contract `report-reasons-2026-10-31.1`** (`contracts/report-reasons-contract.json`). For android: add the entry after csam in `rora-frontend/src/main/moderation/reportCatalog.js`. Before release 2 the live server refuses the code. Never select it on a real account.

### 16.2 Proof

- **`node tests/cs3ConversationPreservation.pgproof.mjs`: 17/17** (2 new checks).
  - **Before 18:** the LIVE reason constraint refuses `child_grooming` (23514), and the LIVE restricted set is md5-identical and lacks it.
  - **After 18:** it is accepted and restricted (the exact array). A participant's `child_grooming` report on a Main DM message preserves the conversation exactly as csam does: the anchor, 151 messages, the 1-year hold, the case opened or reused. An outsider's report preserves nothing.
  - **Rollback:** the restricted set returns to `feff0b11…` exactly; the constraint keeps the code with a NOTICE because reports use it; re-applying works.
- **`npx vitest run tests/reportReasonsContract.test.mjs`: 5/5.**
  - The list order and label equal the contract.
  - It is restricted, child-safety-queued, owner-safe and not hard policy.
  - The database, portal and worker restricted sets equal the API's. The database list has never carried the API-only L1 code `child_safety_match`, and that stays unchanged.
  - Migration 18's reason constraint equals the API's reportable vocabulary exactly.
  - Both preservation conditions name the reason.
- **Updated pins:**
  - `mainBatch5Reports` (eleven reasons);
  - `embed-worker/proofs/media_policy_contract.py` 18/18;
  - `mainBatch5ReportReasons.pgproof` 9/9: the B5 migration's list is now "the vocabulary without 18's later addition".
- **Other suites:**
  - `cs2ReportCallContext.pgproof` 10/10;
  - **whole vitest 3671/3671, 0 failed files**;
  - node:test `msgMediaSafetyRelease` 14/14, `msgMediaSafetyUnits` 23/23, `publicationGate.pgproof` 9/9, `seedAssetReports.pgproof` 5/5, `privPortalMount` 10/10;
  - worker `scan_parts` 18/18, `scan_failed` 8/8.
- **Live read** (`evidence/catalog/cs3-grooming-prereq.mjs`, read-only, names and counts only):
  - the report constraints;
  - report counts by reason (3, all `spam`);
  - no index, constraint or view on the restricted set (four calling functions);
  - no trigger on `content_reports`;
  - the case constraints.

### 16.3 The interim privacy web release: LIVE-VERIFIED (PS-LEGAL-API-042 interim)

- **Applied by the owner-granted direct session, 31 Oct 06:43-06:53Z.**
  - Vercel `dpl_4Ac9eiFvndW8XD5cXZrmdwqqquXK` from `server/privacy-interim-web` `e3fe4906` serves rorasocial.com, app. and www.
  - The passive check found section `safety-checks-interim` and its paragraph on both hosts (false before the deploy).
  - Rollback target: `dpl_5zYtrzG7igbziiHaAMGC8AH2FyUN`. The API is unchanged (`662e3cf2`).
- **The receipt** is copied verbatim from `a57cfc6d` to `interim-web-deploy-receipt.md` (sha256 `0ef63406…`).
- **`findings.json` 042:** `interim.state` is live-verified. The finding stays open for the full revision at the seal.
- **Release 2 carries the same notice:** `shared/legal/catalog.json` here equals `e3fe4906`'s (no diff), and `CurrentPolicy.jsx` (`c37dee83`) is on android's branch. The CS server-source folds its binding.

### 16.4 Release entries (release 2)

- **Migration 18:** the new sha256 and rollback are above (§12.2 is updated). It still runs after 01 and 04. SENSITIVE: a constraint on an existing table plus the restricted set; it only widens what is protected. Pre-approved.
- **Before applying 18:** confirm `media_safety_restricted_codes_v1` md5 is still `feff0b11…` (18 refuses otherwise).
- **Verify after applying:** the reason constraint lists `child_grooming`, and the restricted array ends with `child_grooming`.
- **Binding refreshed (1):** `moderationArch/shared/contracts.js` → `f64f2fd0…`. `checkLegalRelease`: the 4 inherited issues plus android's `rora-frontend` bytes. `activationAllowed=false`.

**Next:** the ONE CS server-source: LEGAL FACTS (a)-(g), plus android's latest cumulative binding request (verify every hash at that commit and name it). The iMac reviews it as one delta from `1bc24f8a` (the #1405 facets carry).

## 17. The CS server-source (one delta from the Round 2 carry `1bc24f8a`): what it carries, the LEGAL FACTS, and the bindings

### 17.1 What the iMac reviews (one delta, `1bc24f8a` → this source)

The #1405 facets that were accepted on `1bc24f8a` carry by identity. New since then:

| § | Item | Register | Migration (sha256 / rollback) |
|---|---|---|---|
| §2 | #1405 A/B: the copy finder and open-notice lists are keyset readers (`shared/keysetFilter.js`) | PS-SAFE-API-012 | — |
| §1, §3–§5 | CS-1: explicit scan list; the isolated parts worker; PDF, audio and video parts through L1 and L2; whole-upload match handling; `file_too_large_to_check`; video covers on posts; incomplete video sets fail closed | PS-SAFE-API-906 (P0) | 15 `dab83d6a…` / `40a8ec51…` |
| §6 | CS-1: the Discord connector avatar is no longer hotlinked (decision b2) | 906 | — |
| §7 | CS-6 item 3: the L1 verdict cache (24 h at stage, 7-day prune) | PS-SAFE-API-912 | 16 `da7e6456…` / `359a2b38…` |
| §8, §9 | CS-2 / 16-6b: minor-mode call rule and blocks at join, on the owner's follow rule (`minor-mode-2026-10-30.2`; Main stand-in: friends the teen sent or accepted) | PS-AGE-API-907, PS-SAFE-API-014 | — |
| §10 | CS-6 item 4: a forward reuses the source's verdicts; CS-2: in-call report details (`call-report-2026-10-31.1`) | 912, 907 | 17 `f1f6219b…` / `5bbda34f…` |
| §9.2, §11, §16.3 | The interim privacy notice (catalog `interimNotices`; LIVE on the web since 31 Oct); PS-SEC-DEP-025 applied (lock `c71cf5a5…`) | PS-LEGAL-API-042, PS-SEC-DEP-025 | — |
| §12, §16 | CS-3: reported DM conversations preserved under the 1-year hold; the owner's `child_grooming` reason (`report-reasons-2026-10-31.1`) | PS-SAFE-API-908 | 18 `9262d231…` / `798a11f1…` |
| §13–§15 | CS-6 item 2: the send contract (`cs6-send-2026-10-31.3`); G1 owner media while held; G2 `failed` | 912 | 19 `e8fb44ff…` / `097b72ae…`; 20 `bf025426…` / `2ed9a181…` |

- **Unchanged and audited:** 911 (one call-setup endpoint; nothing sees call media) and CS-5 (built in Round 2) (§8.2, §8.3).
- **Deferred by decision:**
  - CS-4 (waits for NCMEC);
  - CS-6 items 1 and 5 (after release 2, coordinator);
  - the Discord import (post-seal).
- **Every migration** is source-only, pre-approved (A3), proven on a disposable Postgres with a data-preserving rollback, and applied only at the release-2 grant, in the order of context §2.3 (each entry lists its prerequisite reads).

### 17.2 LEGAL FACTS (from code; PROPOSED where code sets no period)

- **(a) Preserved DM conversation (CS-3):**
  - **Window:** the reported message (or, for an account or persona report or an L1 match, the event's time), plus up to 100 earlier messages from the 30 days before and up to 50 later messages from the 7 days after.
  - **What is kept:** ids, sender, times, the stored text and its sealed copy. No media bytes are copied.
  - **Hold:** at least 1 year, never pruned automatically. It outlives the messages and the accounts.
  - **Triggers:** csam and `child_grooming` reports by a participant, and L1 matches in a conversation.
- **(b) Call details:**
  - `call_sessions` holds the scope, thread, mode, times and room; `call_participants` holds who joined and left, and when.
  - No retention is set in code. Participant rows are purged at account deletion. A report's call snapshot lives as long as its report.
  - Calls are encrypted in transit and never recorded.
  - **PROPOSED:** delete call rows 90 days after the call ends.
- **(c) Deletion after the 30-day recovery deadline:** no time bound in code. The purge starts on the next scheduler run, then waits at the root-only copy review (PS-DEL-API-008), and a stall alerts the operator. **PROPOSED:** review and erasure complete within 30 days after the deadline.
- **(d) Push tokens and time zone** (`push_installations`, `mobileRetentionService.cleanupPushRetention`):
  - A device row (token, time zone) is deleted 90 days after it is disabled, or after it is detached from its account (`RORA_PUSH_INSTALLATION_RETENTION_DAYS`, floor 90).
  - Push delivery records are deleted 30 days after they end.
  - An attachment expires 90 days after its last registration (`ATTACHMENT_TTL_DAYS`), and then gets no pushes. The row itself is removed only when disabled or detached.
  - **PROPOSED:** also delete a row 90 days after its attachment expires.
- **(e) Screening results and fingerprints** (confirmed):
  - L1 clearances are reused for 24 hours (`CLEARANCE_MAX_AGE_SECONDS`) and pruned after 7 days (migration 16). A clearance is void as soon as the same bytes are a known match.
  - L2 answers are reused for 30 days (`REUSE_TTL_SECONDS`). The rows have no prune in code; they are purged with the account. **PROPOSED:** delete 30 days after completion.
  - L1 match evidence: sealed, held for at least 1 year.
- **(f) TAKE IT DOWN request records** (migration 06): the record of the notice has no delete grant and its notice fields are frozen at receipt, so it is kept indefinitely today; it has no account reference, so it is unaffected by account deletion. **PROPOSED:** keep 3 years after the request closes, then delete by an operator step.
- **(g) Parent-link events** (migrations 12/13): no prune in code. They are deleted with the link or with either account (cascade). An ended link and its log otherwise remain. **PROPOSED:** delete 1 year after the link ends.

### 17.3 Bindings (android's cumulative request folded)

- **The fold:** android's `docs/reports/platform-sweep-2026-10/android/legal-binding-request.json` at **`fc15e432ef3a4b256c247b278535d107ccebb3ff`** (client-work #1491), 13 files.
  - Every `required` hash was verified against that commit's blobs (13/13).
  - 7 entries were refreshed: `settingsBlock.jsx`, `AestheticPhoneSettings.jsx`, `SettingsDangerZone.jsx`, `CurrentPolicy.jsx` (`ef4d35b2…`, identical to the live interim renderer `c37dee83`), `nativeAttachmentActions.js`, `ReportUserModal.jsx`, `reportSubmission.js`. The other 6 already matched.
- **Combined view** (this tree + android's `fc15e432` `rora-frontend`): `checkLegalRelease` reports only the 4 inherited issues, so 349/349 bindings match. `activationAllowed=false`.
- **What android still adds** (its request says `boundFilesFinal: false`: the Verse, Hub and post consumers, and the grooming reason): it comes with android's final CS client-source, and I apply it at my client review or at assembly.
- **On this tree alone,** `checkLegalRelease` shows android's newer client bytes as mismatches. That is expected: the server tree carries older client files.

## 18. The iMac's #1500 on the CS server-source `42359007`: R1-R4 corrected together (correction delta)

**The verdict** (`imac/server-review-42359007.md`, `dc000f5e`): changes-required on four defect groups. Every other facet was accepted and carries (#1405 A/B, 907/014, the 908 success path and `child_grooming`, G1, 912 items 3/4 apart from R3, 025, 042, 910/911). This section is the correction delta for the next review.

### 18.1 R1 (PS-SAFE-API-906, P0): an indirect value in an image dictionary hid an embedded image

- **The defect:** `pdfImageStreams.mjs` read `/Subtype` without following a reference, so `/Subtype 6 0 R` (→ `/Image`) was not inventoried. An image no page draws then went unscanned.
- **The fix (same class):**
  - **References are followed** (chains of up to 8, cycle-safe) for `/Subtype` AND for every key the decoder reads: Width, Height, Filter (arrays too), DecodeParms (dictionaries one level deep), BitsPerComponent, Decode and ImageMask. ColorSpace keeps its references, because `colorChannels` follows them itself and an ICCBased space needs its stream reference.
  - **Without this,** an indirect `/Filter` could have been decoded as raw pixels: the class is closed, not only the reproduced case.
  - **A `/Subtype` that can't be followed** (a missing object, a cycle, or an object inside a compressed stream) is reported `unresolved`, with no bytes, so the worker refuses the whole PDF (`unsupported_media_type`). It fails closed.
- **Proof** (the real PDFium worker, on rora-Server):
  - `childSafetyCs1Parts` gains 4 checks:
    - the iMac's three exact PDFs (`tests/fixtures/cs1-r1/`) each inventory their one JPEG;
    - a mocked match on an unused image with an indirect `/Subtype` (and on one with an indirect Subtype, Width, Height and Filter) sends the WHOLE ORIGINAL PDF through match handling (`pdf_stream`);
    - clean, that image is its own part;
    - an unfollowable `/Subtype` is refused with nothing sent.
  - `childSafetyCs1PartsStore` gains 1 check: the indirect-subtype part is stored and registered, so it reaches L2.
  - Suite total 36/36. **On the base inventory, 5 fail.**

### 18.2 R2 (PS-SAFE-API-908, P1): a failed preservation could be marked resolved after its source disappeared

- **The defect:** a preservation error left only an id. The retry ignored the preservation's NULL answer, so after the message was deleted it reported `resolved` with nothing preserved.
- **The fix** (migration 18, still source-only):
  - **On failure, the trigger keeps the conversation at once,** as a messages-only snapshot (`preserve_child_safety_conversation_v1(..., p_media => false)`, `media_state 'pending'`), and records the failure as stage `media` with that preservation. A later edit, deletion or purge can't lose it.
  - **The retry finishes the case and the media holds** (`complete_child_safety_preservation_media_v1`; a hold made later runs a full year from then).
  - **If even the snapshot failed** (stage `snapshot`), the retry tries the full preservation again, then the snapshot.
  - **A failure is resolved ONLY with a durable result.** A source that is gone is marked `unrecoverable` (reason `source_unavailable`): never resolved, never retried again, and it stays open and counts as stuck, so the recovery job fails and the operator is alerted.
  - A found preservation whose media is still pending is never resolved early.
  - The case and media holding live in two shared helpers (`child_safety_message_case_v1`, `child_safety_hold_conversation_media_v1`), used by the first preservation and by its completion.
- **Proof:** `cs3ConversationPreservation.pgproof` **19/19** (2 new; the failure check updated, because a snapshot now exists at once).
  - Failure → edit → deletion of the message and the thread → retry: the report-time text stands unchanged, media complete, resolved.
  - Full and snapshot both fail (a fixture outage), then the reported message, and the match's conversation, are deleted → retry: report AND match failures become unrecoverable (not resolved, not retried, open and stuck), the job fails with `child_safety_preservation_stuck`, and an intact source in the same run is preserved and resolved.

### 18.3 R3 (PS-SAFE-API-912 / 906): a match found on a part didn't void that part's clearance

- **The defect:** evidence is the whole original (correct), but the prior-match check knew only whole-file digests. A part matched inside another file stayed reusable from its earlier clearance.
- **The fix:**
  - **Migration 16** (source-only) adds `known_content_matched_digests`: every matched part's SERVER digest, per evidence row. RLS is on, there are no grants, vendor tests never count, and it is kept as long as the evidence.
    - `index_known_content_matched_digests_v1(evidence, digests)` takes `vendor_test` from the evidence row and is idempotent.
    - `known_content_prior_match_v1` now also reads the index and a pending operation's `p_evidence.matchedSha256s`.
    - `known_content_prior_matches_v1` answers a whole set at once.
    - Because `known_content_clearances_v1` excludes prior matches, the earlier clearance is void.
  - **The stage** (`admissionStage.js`) checks the file AND every part digest before any clearance or forward reuse. A hit runs whole-upload match handling and blocks. A live part match passes the matched part's digest to match handling.
  - **The handler** (`matchHandling.js`) carries the validated digests in the durable operation and indexes them right after the record. **The bucket record or database copy is removed only after the index holds them.** Recovery indexes before it clears, on every path (database-held, bucket, spool via bucket).
  - **Rollback:** the index is kept, renamed aside; a second rollback merges its rows into the kept copy. It is never dropped.
- **Proof:**
  - `childSafetyCs6VerdictCache.pgproof` **9/9**. The new R3 check covers the index function (refuses unrecorded evidence, malformed digests, idempotent, vendor test excluded), prior matches by index and by pending operation, and the set function. It then runs the reviewer's scenario through the REAL stage as service_role: owner 9's clearance, owner 8's container matching on that image as a part, then owner 9's re-upload, a forward of it and another container all blocked with no matcher asked, and the clearance void. The rollback check covers keep-aside and merge.
  - `childSafetyL1Review` **18/18** (4 new):
    - the operation's digests are validated;
    - the index comes after the record;
    - a failed index keeps the bucket record and the database copy until recovery indexes them (never recorded twice);
    - a whole-file match indexes nothing.
  - `childSafetyL1Evidence.pgproof` 28/28: its pinned steps object gains `indexed`.
- **Limit:** while the database is down for the index write, the part digest is known only from the durable operation. The prior-match check reads database-held operations, not bucket records, until recovery runs. During such an outage the stage's own cache calls also fail, which means the matchers are asked again.

### 18.4 R4 (PS-SAFE-API-912): G2 could strand a separate text-policy review

- **The defect:** a text verdict on an admission-held message quarantines it (`admissionTextEscalatedAt`). G2 then ended the admission `failed` on exhausted retries, and a failed admission is final for people, so the policy review could no longer be decided.
- **The fix** (migration 20, source-only):
  - **`media_safety_pure_operational_hold_v1(admission)`:** `failed` is only for a subject whose state is still exactly the admission's own hold. That means soft_hidden + pending_review, no person's action or clear, no text escalation, and only operational codes or the admission's own hold reason. Anything else keeps today's hold for a person (awaiting_review): the held-media queue lists it and people decide it. It is NULL-safe (undecidable means not pure). Both writers check it, and the writer itself refuses a non-pure hold (RMS04).
  - **Also closed (same class):** the decision writer's hold and refuse branches REPLACED the subject's reason codes, erasing the text-policy reason. Both now merge (a second anchor in the same md5-guarded patch). The patch helper now takes several anchors per function.
- **Proof:** `cs6ScreeningFailed.pgproof` **10/10**.
  - The new S9 covers a text quarantine and a text removal through both writers: both are held for a person, the policy reason is kept, and hold and refuse decisions apply.
  - It also covers the writer's own refusal and a pure hold.
  - The denominator is now dynamic (the reviewer's note).
  - The fixture gains the live `privilege_audit_log` columns, because the human-decision path writes it.

### 18.5 The reviewer's reproductions on this tree (`evidence/r3-review-42359007/`)

- **`reviewerG2Policy`, unmodified:** stops at its REPRO (`held_for_review`, not `screening_failed`).
- **`reviewerCs3Preservation`, adapted** by one stale assertion (my old proof's "nothing preserved right after the failure"): stops at its REPRO, because a preservation exists right after the failed attempt.
- **`reviewerPartMatchCache`, adapted** by one line: the persistence stub stores the evidence id as the production writer does. The unmodified stub inserts a generated id, so the real index write correctly refuses `known_content_evidence_not_recorded`, a harness artifact. It stops at its REPRO: owner 9's repeat upload is refused as `blocked`.
- Details are in the evidence README.

### 18.6 Suites and release entries

- **Whole vitest 3680/3680, 0 failed files.**
- node:test `msgMediaSafetyUnits` 23/23, `operatorMediaUpload` 1/1, `stagedMediaUpload` 4/4.
- pgproofs: `childSafetyCs1PartsSql` 14/14, `childSafetyL1Evidence` 28/28, `cs6OwnerHeldMedia` 10/10 (unchanged code).
- **No bound file changed this turn,** so there was no binding refresh. `checkLegalRelease`: the 4 inherited issues plus android's client bytes (the combined view is 349/349, unchanged from §17.3). `activationAllowed=false`.
- **Migration hashes** (these supersede §7.4, §12.2/§16.4 and §15.3):

  | Migration | sha256 | Rollback |
  |---|---|---|
  | 16 | `94c834f07af65054919a517e2c0794b9c23a23c7f3b05eaa450f32622bc2bd39` | `e36ee26e17aab8a0fad64bfbb62a8566c7e20301e9bf36000532b56ca107570b` |
  | 18 | `fa36dc918eb42559db774e9bb4a6cf2dcb6aa156fc92315ca0ef9cb2f2630c91` | `5a6030d78e98281c51946735a5da192e902fecd4c3dc2cb1005442e394ced241` |
  | 20 | `5de99954df73aa26d33f5c1054c56e21ce4d88a9d8d7d6ce7331a4602f44b6e3` | `f79daf2017f71f25c8b22af7e05509af0d897d69b798e04e96e845d67dd7f7e3` |

  - 20's patched md5s are now fail_job `17d6d2ab…` and apply `d1dbb3a6…`; the others are unchanged (§15.3).
  - The other migrations are unchanged: 15 `dab83d6a…`, 17 `f1f6219b…`, 19 `e8fb44ff…`.

## 19. android #1502's two server-owned follow-ups, and the ONE CS server-source (a delta from `42359007`)

**Inputs:** `cs-incorporation-followups.json` on `android/platform-sweep` at `2957cbd4` (CS-INC-FREEZE, CS-GROOMING-VERSE-LOCAL). This source is one delta from the iMac's last reviewed CS source `42359007`: R1-R4 (§18, `19169f60`) plus §19.1 and §19.2.

### 19.1 CS-INC-FREEZE (PS-SAFE-API-906): the one intentional helper delta, reconciled

- **The cause:** android's approved CS-1 client change `a7e56ba1` adds the local refusal helper `unusableFileError` (`rora-frontend/src/blocks/features/commandPanelResourcesSection.jsx:603`). A definite file refusal clears only the refused file and keeps title, description and visibility, so an unsafe file can't be resent. The freeze baseline records the helpers each embedded HTTP destination imports, so `embedded.resources.http.viaImportedHelper` gained one entry. Every direct and `viaClient` HTTP destination is unchanged.
- **The correction** (exactly one line; nothing else regenerated, and no gate bypassed): in `backend-logic/tests/commandPanelFreeze/frozen/destination-behaviour.json`, `embedded.resources.http.viaImportedHelper` gains `"unusableFileError"` in sorted position (16 of 26). `git diff` is `+1`.
- **Proof** (`tests/commandPanelFreeze.contract.mjs`, in a combined tree: this branch's `backend-logic` and `shared` plus android's `rora-frontend` via `git archive`):

  | Tree | Before | After |
  |---|---|---|
  | android `2957cbd4` | 9812/9813 (android's failure, reproduced) | 9813/9813 |
  | android `41743f16` (latest) | — | 9813/9813, also with §19.2's route change |

  On this branch alone (the old client) the test reads 9812/9813. That's expected: the server branch doesn't carry android's client.
- **For android:** take the line from this source. The helper stays.

### 19.2 CS-GROOMING-VERSE-LOCAL (PS-SAFE-API-908): child-safety reasons never reach Verse moderators

- **The gap (android):** the Verse-local report sheet (`ReportTargetSheet`, `POST /verses/:id/moderation/reports`) offered only the eight Verse reasons. Its copy says Verse moderators review the report. Contract `.1` covered only the global route.
- **The fix (server-side routing; contract `report-reasons-2026-10-31.2`, `verseLocal`):**
  - The route schema accepts `csam` and `child_grooming` in addition to the eight. `VERSE_MODERATION_REASONS` is unchanged, so they never become Verse moderation reasons.
  - After the same auth, limit and Verse access, `moderationRoutes` hands a child-safety reason to `verseArch/services/verseChildSafetyReport.js`, before `createReport`. Nothing is written to `verse_moderation_reports` and no Verse audit row is created, so no Verse moderator, Verse owner or ordinary queue sees it.
  - The server checks the target belongs to this Verse (`ensureTargetBelongsToVerse`), maps it to its canonical global subject, and files it through `reportingService.submitReport` → `content_reports`: the restricted set, the pinned child-safety section, the owner never told, and for a person migration 18's conversation preservation.
  - The guarantee doesn't depend on what the client renders.
- **Canonical mappings:**

  | Verse target | Global subject | Notes |
  |---|---|---|
  | `message` | `verse_chat_message` / the chat message id | Must be in this Verse |
  | `post` | `post` / the `rora_posts` id | The global resolver sets the origin and Verse type from the row, and attributes only the reporter's own persona; your own post is 400 |
  | `user` | `verse_profile` / the member's active persona in this Verse | Migration 18 preserves their direct Verse conversation; yourself is 400 `report_own_content` |
  | `channel`, `verse`, `resource`, `prompt`, everything else | — | 422 `child_safety_target_unsupported`, nothing filed: there is no global child-safety subject |

- **Responses:**
  - Success: `201 { childSafety: true, reportId, status, available: true, traceId }`, with no `report` object.
  - `409 report_duplicate` means it was already filed (show it as sent).
  - Typed 400/404/503/500 as in the contract. Ordinary reasons are byte-for-byte unchanged.
- **Copy for android** (no line names Verse moderators):
  - intro: "Child-safety reports go straight to Rora for child-safety review."
  - details placeholder: "Add context (optional)"
  - success: "Thanks. Your report has been sent to Rora for child-safety review."
  - labels: the global ones.
  - Offer the two reasons only on message, post and user targets. Never alias them to other or sexual_content.
- **Verified non-leak:** no `verseArch` code reads `content_reports`. Verse code reads only a subject's visibility state from the global repository.
- **Not hard policy** (DECIDED, the coordinator, 31 Oct): recorded in contract `serverEffects.notHardPolicy`.
- **Proof:**
  - `verseChildSafetyReportRouting.test.mjs` **8/8**. It uses the real router and the real Verse target resolution over memory tables, with the global `submitReport` as a recorder (proven in its own suites). It covers:
    - both reasons on a message;
    - a post and a person, with their canonical subjects;
    - four unsupported targets refused;
    - a foreign message, a ghost member, self and an outsider refused, with nothing filed;
    - a 409 passed through;
    - ordinary reasons still filing a Verse report;
    - an unknown reason refused.
    - **Base negative control:** with HEAD's route and schema, 5 of 8 fail. The 3 unchanged-behaviour checks pass on both.
  - `reportReasonsContract` **6/6**. The new pin covers the `.2` version; the reasons being restricted and absent from `VERSE_MODERATION_REASONS`; the mapping equalling the service targets and global subject types; the labels equalling the global ones; the copy never saying "moderator"; and migration 18's trigger covering `verse_profile`.
  - Related suites: `verseB6ReportRecovery`, `verseB6S2Governance` and `verseB6CommandPanelOps` all pass (the five files total 175/175).
  - The node contract `commandPanelExecution` gives 150/150 and `contentModerationServiceContract` 37/37.
  - `verseLifecycleReadPaths` is 13/1 on both HEAD and this tree (inherited preview check). The live-DB contract scripts (resourcePacks, hybridClubResourceAdapters, verseResourceModeration, moderationPlaneHardening, resourcePackFileBacked) can't run offline, because no production reads are allowed.

### 19.3 Suites and release entries

- **Whole vitest 3689/3689, 0 failed files** (+9 new).
- **No bound file changed,** so there was no binding refresh. `checkLegalRelease`: the 4 inherited issues plus android's client bytes. `activationAllowed=false`.
- **Migrations unchanged** from §18.6 (no SQL this turn).
- **Release 2:** the Verse-local route change is backend bytes and ships with the release-2 API. Android's sheet change ships in the same combined release. Before then, the live route answers 400 for these reasons.

## 20. The iMac's #1517 on `211f625c`: R3-A and R3-B corrected together (correction delta)

- **Task:** `server-address-review` (exec `server-mvw5nmgq-tjjvm`), from the iMac's changes-required #1517 on `211f625c`.
- **Accepted and carried by source identity:** R1, R2 and R4 (§18), §19 (CS-INC-FREEZE, CS-GROOMING-VERSE-LOCAL), the R3 normal path, and every facet accepted in #1500 and before. This delta touches only the R3 correction: the known-content admission stage, the match handler, one new module, tests, and one mechanical binding refresh (§20.4).
- **Proof labels:** C source, I isolated fixture, D disposable PostgreSQL. No phone, production or owner step.

### 20.1 R3-A (PS-SAFE-API-912 / 906): a match the database could not yet answer for left an older clearance reusable

- **The defect (reproduced first on `211f625c`):** the index INSERT fails (SQL 57014) after the match is recorded. The bucket record is kept for recovery, but `known_content_prior_match_v1` reads only evidence rows, the index and the database fallback. A healthy read before recovery runs then reuses owner 9's clearance (`reused: 1`).
- **The class:** a known match is invisible to admission whenever its only durable copy is outside the database. That covers three cases: an index failure; a record failure with the bucket record written; and Storage plus the database both down (the local spool).
- **The rule now:** no clearance or forward source clearance is reused unless every known match is visible to admission. Five layers:
  1. **Database fence (`matchHandling.js` step 4b).** A real match that is not both recorded and indexed is also held in the existing database fallback (migration 04, `hold_known_content_pending_v1`). That fallback's operation names the whole upload's digest and every matched part's digest, and `known_content_prior_match_v1` already reads both. So one healthy write makes the match known to every process before recovery runs. It is the same write-once operation recovery replays (idempotent on the evidence id); the ciphertext goes with it only when Storage doesn't hold it. A vendor test is never held for this. `steps.fenced` says whether it held.
  2. **In-process fence (`matchFence.js`, new).** The stage adds the server's digests of every non-test match (the whole upload and each matched part) the moment the matcher answers, before match handling starts. Any fenced digest is a prior match. This also closes the concurrent case: the same bytes arriving while match handling is still running are blocked, not reused.
  3. **Durable fence.** Before any clearance is reused, the stage reads the outstanding durable match records: the evidence bucket's `known-content/pending/` folder and the local spool. Their non-test digests join the fence. A record naming these bytes makes the upload a known match (blocked, no matcher asked, handled). If the records can't all be read (a listing error, 100 or more outstanding, an unreadable or malformed record, an unreadable spool, a saturated fence), **nothing is reused** and the upload is scanned. The cost is one Storage listing (normally an empty folder) plus one spool `readdir`, paid only when a reuse is about to happen. Records are write-once, so each is read once per process.
  4. **Tri-state lookup.** A prior-match lookup that fails now means "no reuse". Before, a failed lookup fell through to the clearance read.
  5. **Recovery is unchanged:** it records, indexes and then settles both copies (fallback row and bucket record) on every path, so the fence is only needed until then.
- **Status-first recovery and whole-original evidence are kept:** `recordStatusFirst`, `putExactlyOnce`, the seal of the whole original and every recovery path are untouched.
- **No SQL changed.** The fence uses migration 04's existing function and migration 16's existing reads. Migration hashes are unchanged from §18.6.
- **Inherent bound (stated, not a gap):** another process can't know of a match before the matching process has written anything, that is, between the matcher's answer and the first durable write. That is the ordinary concurrency of two simultaneous checks. Within one process, layer 2 closes even that window.

### 20.2 R3-B (PS-SAFE-API-912 / 906): only the first match in a completed batch was indexed

- **The defect (reproduced first on `211f625c`):** `outcomes.find` took only the first matched part, so a second part matched in the same batch kept its clearance.
- **The fix (`admissionStage.js`):** EVERY item the completed batch matched counts. No further batch is sent after a match (unchanged).
  - An item is a **real match** when any matcher's match on it is not the vendor's test classification.
  - Only real matches' digests are fenced and passed as `matchedSha256s` (and so indexed). A vendor test image never counts.
  - All matched items' answers go to match handling, the lead first. The lead (`context.part`) is the first real match. The upload is a vendor test only when every match on every item is one.
  - **Also closed (same class):** a vendor-test part matched before a real part in one batch used to make the whole upload a vendor test. It went unsealed, unsuspended and with no case. It is now a real match.
- **Handler detail:** `p_match.providers` is de-duplicated (several matched parts from one provider).

### 20.3 Proof

- **`childSafetyR3Fence.pgproof` 8/8 (D, new).** Migrations 01, 04 and 16 applied verbatim beside the live-shaped L1 base (`tests/helpers/childSafetyL1Base.mjs`, moved verbatim out of `childSafetyL1Evidence.pgproof`). The REAL stage, handler, fence and recovery run as service_role. A "fresh stage" is a second process with an empty in-process fence.
  1. **The reviewer's R3-A case:** a real SQL 57014 trigger on the index INSERT. The match is recorded, `fenced: database`, and the fallback holds `matchedSha256s` with no ciphertext. The database voids the clearance. A fresh process blocks owner 81's repeat and owner 82's forward of it, asks no matcher, and handles both. Recovery then indexes, clears the fallback row and removes the bucket record, the evidence is preserved, and the bytes are still blocked.
  2. **No database write succeeds** (record, status, index and hold all fail): only the bucket record exists, and the database knows nothing. A fresh process reads the record and blocks the repeat and the forward. Unrelated cleared bytes are scanned while the folder is unreadable and reused once it is readable. Recovery records and indexes.
  3. **Storage and the database down:** only the spool holds the record. A fresh process on the same host reads it and blocks. Recovery moves it, records it and preserves the bytes.
  4. **The reviewer's R3-B case:** two parts match in batch one. Both digests are in the operation and the index, and no later batch is sent. A fresh process blocks each part for its owner and a forward.
  5. **Mixed** (a vendor test first, a real match second): a real match with a case and preserved bytes. The lead is the real part, and only it is indexed. The test part's clearance is still reused, in the same process and a fresh one.
  6. **Vendor tests only:** recorded as a test. Nothing is indexed, held or fenced, and both clearances are still reused.
  7. **In process:** the same bytes arriving while match handling waits are blocked, and no matcher is asked.
  8. **Clean state:** recovery settles everything, the pending folder and the fallback are empty, and unrelated cleared bytes are reused.
- **Negative control:** the same proof on the base `211f625c` code: **7 of 8 fail** (the clean-state check passes).
- **The reviewer's reproductions on this tree** (`evidence/r3-review-211f625c/`): unadapted, both stop at their earlier carried check, because their fake client has no `storage.from()` and reuse now needs the pending folder readable. With two marked `ADAPTED` lines each (a readable `list`/`download`), both **stop at their REPRO step:**
  - R3-A: the repeat is refused `invalid_media_bytes` by `blockAsPriorMatch` instead of `reused: 1`;
  - R3-B: `matchedSha256s` holds both part digests.
- **`childSafetyR3Fence.test` 7/7 (I, new).** It covers what a record names; refresh with bucket and spool; every fail-closed edge; a failed read retried; a failed prior lookup meaning scan; a pending bucket record blocking the owner and a forward; and R3-B with a vendor-test lead.
- **Changed proofs:**
  - `childSafetyCs6VerdictCache.pgproof` 9/9, `childSafetyCs6VerdictCache.test`, `childSafetyCs6ForwardReuse.test`: their fakes gain an empty, readable pending folder. Without one, reuse is now correctly refused; the tests' assertions are unchanged.
  - `childSafetyL1Evidence.pgproof` 28/28: the pinned steps object gains `fenced: null`; its base schema moved to the helper.
- **Carried checks rerun:** `cs3ConversationPreservation.pgproof` 19/19, `childSafetyCs1PartsSql.pgproof` 14/14, `channelHubPrivateAttachmentLifecycle.contract` 14/14.
- **Whole vitest: 256 files, 3696/3696, 0 failed** (+7 new).

### 20.4 Bindings and release entries

- **Binding refresh (standing LEGAL BINDINGS directive, mechanical):** android's latest cumulative `legal-binding-request.json` at `2e0c31c97be3176fdf5bea517100448266bab97e` (#1515; base `55e6369c`, merged server `211f625c`) lists 14 files. All 14 hashes were verified against that commit. 13 already matched. **One refreshed:** `rora-frontend/src/main/sections/FeedSection.jsx` `86405a98…` → `99107557…`.
- **Combined view:** 349/349 with android `2e0c31c9`. `checkLegalRelease` on this tree alone shows the 4 inherited issues plus android's client bytes (expected). `activationAllowed=false`. None of the changed backend files is bound.
- **Migrations unchanged** from §18.6 (no SQL this turn). The fence ships with the release-2 API. It relies on migration 04 (live since release 1) and migration 16 (release 2).
- **MAIN UI TOUCHED: none.** No client contract changed: the fence is server-internal, and the user-facing answers are unchanged (`invalid_media_bytes` for a match, `media_upload_transient` for a hold).

## 21. Android's FINAL legal-binding request (#1534): a bindings-only delta from `60d18b34`

- **Task:** `server-contract-request` (exec `server-mvwa36ct-ib87e`), from android's #1534 at `268a7e428c97dca958a811849411cc64bffabbfa` (base `cfd1187b`; merged server `60d18b34`). It is a FINAL cumulative request: BOUND FILES FINAL yes, 14 files, artifact sha256 `094d4cfe…`. Coordinator-approved: fold only the request.
- **Context:** the iMac passed `60d18b34` (#1523, the R3-A/R3-B correction). Everything there carries unchanged.
- **Verified:** all 14 requested hashes equal the file bytes at `268a7e42`, and every path is a bound path. 13 already matched `release.json`.
- **Refreshed (one entry):** `rora-frontend/src/verses/aestheticPhone/AestheticPhonePostFocus.jsx` `76faafc4…` → `082cdc32eaad344f2ae85acde268f00338f973291b89eb50f0b7e247cdd76058`.
- **Combined view:** 349/349 against android `268a7e42` (348/349 before). `checkLegalRelease` on this tree alone shows only the 4 inherited issues plus android's client bytes. `activationAllowed=false`.
- **Nothing else changed:** no backend, contract, SQL or migration bytes. Migration hashes are as in §18.6.
- **Not built (coordinator deferral, recorded in android's request):** CS6-ROOM-RETRY and CS6-HUB-RELEASE-RECEIPT (`cs6-room-recovery-request.json`) are not part of release 2. The client ships its Remove-only room fallback and keeps released Hub replacements without canonical receipts.

## 22. Android's PS-UX-IOS-720 request (#1570): a freeze and binding delta from `7bff04a5`

- **Task:** `server-contract-request`, exec `server-mvwro517-6oflp`.
- **Input:** android `8c76f5018be2b935750ba35dbb26b5f044f20f41` (#1570), a delta from `6b725e84`. It changes `rora-frontend/src/verseNav.jsx` (the audience launcher is kept under operator opt-out) and adds a new launcher test.
- **Request file:** `ps720-server-refresh-request.json`, sha256 `493b6818…`. The coordinator approved folding it exactly. No product code changed on the server side.

### 22.1 Method: each hash verified against 8c76f501's bytes

1. `git archive 8c76f501` went into a temp tree. Its `backend-logic`, `shared`, `infra`, `rora-admin-portal` and `.github` equal `7bff04a5`. `tests/commandPanelFreeze/regenerate.mjs` ran there, and the output was copied aside.
2. The regenerated files were compared with the committed ones leaf by leaf:
   - `destination-behaviour`, `dynamic-templates` and `matrix-summary` are byte-identical;
   - `intent-surface` changes 133 leaves: 3 `bodyHash` values, plus positional `line` and `bodyChars`;
   - `command-inventory` changes 333 leaves: 126 `handlerBodyHash` values, plus positional `verseNavLine`.
3. The positional fields are deliberately not compared by `commandPanelFreeze.contract.mjs:180` ("`line` and `bodyChars` stay out deliberately … `bodyHash` already certifies the content"), and `verseNavLine` is not in `FROZEN_COMMAND_PROPERTIES`. They are left as committed. No field was regenerated broadly.
4. Every non-positional difference is exactly a requested entry:
   - **Intent arms:**
     - EXIT_VERSE `030c6f51e47e07ae` → `42189610aa38e494`;
     - OPEN_COMMAND_PANEL `edfb6d6c3198855c` → `cb72f1a0f2de8e21`;
     - OPEN_COMMAND_HELP `f0aa822a4d5fbc61` → `24cba4422525cbfb`.
   - **Inventory rows:** 126 (`recipeKey`+`id`, no duplicates): OPEN_COMMAND_PANEL 119 and OPEN_COMMAND_HELP 7. They are set-equal to the request, with 0 old/required mismatches. Each row's `intent` equals the request's.
   - **Unchanged:** authority, capability gates, endpoints (`destinationHttp`), payload shapes and every other compared property.
5. The edits were applied by JSON round-trip, which was verified exact on both files first. The resulting diff is exactly 3 `bodyHash` lines and 126 `handlerBodyHash` lines, nothing else.

### 22.2 Legal binding

- `legal-binding-request.json` at `8c76f501` (cumulative, 15 files; BOUND FILES FINAL: yes) asks for only `verseNav.jsx` to be refreshed.
- `sha256(8c76f501:rora-frontend/src/verseNav.jsx)` = `373856b7ebbe8509d89cca250089cf8df19343acbd7b3ea056621019aaf160d0`. It replaces `6b64024e…`, and that one line is the only change.
- `activationAllowed=false`.

### 22.3 Verification on the combined tree (8c76f501 plus these three files)

- Freeze 9813/9813; operations 18/18.
- Phase 6 39/39; parity 7/7 (61440); authority 51/51.
- `verseCommandPanel.launcherOptOut` 22/22.
- Whole backend vitest: 807 files, 3696/3696.
- Bindings 349/349 against `8c76f501`.
- `checkLegalRelease`: the 4 inherited issues only.
- **The server tree alone** (its older client) is expected to show the 129 freeze diffs and 348/349 bindings until android incorporates this source. That is the same pattern as §19.

### 22.4 New file hashes

```
00ce2069cac6c389349adcd797d307d61d953725f110a820ab274b73e89cab97  backend-logic/tests/commandPanelFreeze/frozen/command-inventory.json
6818e92d62f7a7eef69612fb1c80bb7fa472d27d0e629376e3e6c29d47efb31f  backend-logic/tests/commandPanelFreeze/frozen/intent-surface.json
d2ba744300010b4fca9dbc4baf7a12853192bdff21f34408061a74aa7f88ce68  shared/legal/release.json
```

### 22.5 For android

- Incorporate this source once. It changes only the two frozen files and the one binding line.
- Then run the guarded ordinary build on the exact lockfile, the required suites and CI.
- Then publish ONE cumulative client-source, a delta from `53483b81`.
- No contract changed. MAIN UI TOUCHED: none from the server side.
