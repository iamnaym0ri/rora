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
