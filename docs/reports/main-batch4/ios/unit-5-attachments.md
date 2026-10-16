# MAIN-B4 iPhone unit 5 — native attachment pickers and R12 preview path

2026-10-16. Task `imac-continue-after-source`, execution `imac-mvas28oc-izkqq`.

R12's iPhone Photo Library picker accepts two selections in one operation. Both
pickers were cancelled before importing any owner file. The shared R12 attachment
card has no image or video renderer, and its video draft has no preview URL.
Those are source findings, not an installed selected-file preview observation.
No runtime fix, new binary, independent clearance or owner acceptance is claimed.

## Binding and method

- Input publication fetched from origin: `a22849a500249081401b35e154734f5eca113d5e`;
  all three supplied artifact hashes match. Starting managed HEAD
  `ee28bbb992f52e46a91e9a1c77c7dfeffe05f683` was clean on `ios/main-batch4`.
- Installed R12: `8de78a8b100e91055ed02401c9864bdb53af21c2`; entry
  `index-CJbl8o7d.js`, account28. Prior installed-artifact binding carries from the
  R12 receipt; this turn did not rehash the installed executable.
- iPhone11 / iOS27.0 (24A437), USB, Xcode26.3 tooling, WDA16.15.0.
  Native XCTest taps and native screenshots/accessibility trees ran under exclusive
  `iphone hold`. Points414×896; captures828×1792. First app-state was foreground4.
- Device window09:52–10:01 UTC. `rora-iphone` and its device README require cancelling
  pickers. Selection marks were made inside Photo Library, then Cancel; Done was
  never pressed. No camera, file-folder navigation, permissions/settings change,
  imported owner asset, text entry or Send action.
- Web Inspector only read DOM/React props and the existing recovery journals.
  Node source diagnostics are isolated evidence, not WebKit behavior.

[Evidence](unit-5-attachments/evidence.json),
[command ledger](unit-5-attachments/actions.jsonl),
[read-only snapshot](unit-5-attachments/surface-snapshot.js),
[offline verifier](unit-5-attachments/verify-evidence.py).
The 11 native PNGs and five raw accessibility trees remain ignored/private because
they contain conversations, the photo library and file locations. Published hashes
and sanitized controls do not enable independent pixel inspection.

## Native sequence and observations

| Step | Native action and observation | Bound inspection |
|---|---|---|
| Empty Main DM | Feed→Messages→first existing conversation. Composer empty, no keyboard. | `empty-dm-composer`: text0, files0, sending false, Send disabled; file input `multiple=true`. |
| System menu | Tap Attach at34,836. iOS offers Photo Library, Take Photo or Video, Choose Files. | `attach-menu-tree`; no custom Rora picker shown. |
| Photo Library | Native tap Photo Library. Settled native picker shows separate Cancel/Done and selectable media. | `photo-library-tree`; initial PNG was taken before the presentation and is retained as such. `photo-library-settled-native` is the settled capture. |
| Two selections | Tap two image tiles at346,360 and70,495 without leaving the picker. Native screenshot and AX show **Show Selected (2)**. | `photo-two-selected-tree` and `photo-two-selected-native`. This proves picker multiselect only, not delivered File objects/count clipping. |
| Photo cancellation | Tap Cancel at42,90. | `after-photo-cancel`: files0, text0, Send disabled, no keyboard/dialog/inert residue. |
| Files cancellation | Reopen Attach→Choose Files. Native Files sheet opens. Tap its Cancel at372,90 without opening a folder or choosing a file. | `files-picker-tree`; `after-files-cancel` again files0/text0/Send disabled. |
| Return | Native Back→Feed. Feed first loads, then displays a read-timeout service notice. Capture and close that notice at288,547. | `settled-feed-state` records the notice/inert2; `closed-notice-feed-state` and `returned-cleanup` record Feed, document0, visual896/offset0, no keyboard/dialog/inert residue. |

The Feed timeout is an unresolved read observation, not evidence of an attachment
failure. The initial Feed-return screenshot is a loading state, not successful Feed
content. The final screen retains the read-error/resume affordance after closing
the notice. No retry or mutation replay was performed; `/me` still returned200.

## Shared source findings for Android

All line references below are at R12 and match the managed runtime files.

1. **B4-I08-1: thumbnail rendering is missing in the shared card.**
   `src/main/messages/components/AttachmentPicker.jsx:14` creates an `Image:` or
   `File:` label with the original draft name. It contains neither `img` nor
   `video`, and no local video preview/play control. `lib/messageNormalize.js:183`
   allocates an object URL only for image MIME types. Thus creating image URLs
   alone cannot display thumbnails, and videos need a bounded preview lifecycle.
   Main and Look Into share this composer. Candidate verification must exercise
   actual selected media; this source finding does not close B4-08.1/08.2 on device.

2. **B4-I08-2: preserve the existing iOS multiselect path.**
   `components/MessageComposer.jsx:94` already sets `multiple` on `NativeFileInput`.
   `src/platform/NativeFileInput.jsx:30,42,81` uses the iOS system chooser, forwards
   `multiple`, and delivers all selected files through the existing account-generation
   guard. The native two-selection observation corroborates the picker capability.
   A custom iOS picker/bridge is not justified by this baseline finding.

3. **B4-I08-3: selection is local; upload is a separate Send path.**
   `MessagesSection.jsx:2653–2678` validates each selected file, appends local draft
   objects, clips to the surface count, revokes overflow, updates saved filename/size
   hints, then clears the input value. Main upload enqueue starts in `sendMainMessage`
   at3080; Look Into upload work starts in `sendLookIntoMessage` at3459. Source review
   found no upload in the selection handler. No network trace of an imported file
   was made, since both native pickers were cancelled.

4. **B4-I08-4: preserve cleanup and cancellation behavior.**
   The empty `picked` array returns without changing composer files. Native
   `onCancel` clears the selection generation, not the composer. Removal revokes
   the target URL (`MessagesSection.jsx:2682`); unmount/context cleanup uses
   `revokeComposerDraft` as well. Cancellation with an already nonempty composer
   remains unverified on device. Saved filename/size hints are not themselves a
   durable copy of file bytes; do not claim restart recovery from those hints alone.

5. **B4-I08-5: original names exist before upload.**
   `makeComposerDraft` retains the original `File` and `File.name`; AttachmentPicker
   uses that name. The isolated PDF-name check confirms this function behavior.
   It does not prove the requested filename through upload, storage projection,
   received-message rendering or native document selection. Main DM PDF selection
   is not currently permitted by the baseline MIME contract.

## Size/type contract baseline for server coordination

| Surface | R12 client per-file bytes | Count | Offered types |
|---|---:|---:|---|
| Main DM / ordinary Look Into DM | 12,582,912 (12 MiB) | 3 | JPEG/PNG/WebP/GIF; MP4/WebM/MOV |
| Look Into Channel Hub channel | 10,485,760 (10 MiB) | 1 | JPEG/PNG/WebP/GIF; PDF/text; no video |

`lib/attachmentTypes.js:40–42` supplies these rules. `MessagesSection.jsx:2596`
selects the single-file policy for `surfaceKind === CHANNEL`. Oversized files are
rejected before creating preview drafts; the existing tests exercise the inclusive
DM limit and next-byte rejection. The notices call the binary thresholds “MB.”
Main's existing multipart parser permits one sentinel byte above its12MiB limit
before downstream rejection; this is not a larger accepted-file contract.

Neither50,000,000 nor52,428,800 bytes is supported by this R12 client. This report
does not choose the new threshold. Server must publish the consistent exact-byte
contract and verify API/parser/proxy/signing/storage/media-processing/aggregate
limits; Android must consume it while preserving per-surface MIME and count rules.
The nominal three-file payload budget is not proof of a multipart request limit.
Do not widen DM documents or Channel Hub videos merely to match another surface.

The exercised native route is WebKit's file input. No app-defined file-size limiter
or custom document/photo picker delegate was found in `ios/App/App`; the camera
cleanup path in SceneDelegate does not apply to these cancelled library pickers.
This is source scope only, not proof that the OS or its conversion/memory behavior
supports50MB. No iOS-native runtime change is proposed in this unit.

## Verification and preservation

- Existing focused test command:
  `node --test rora-frontend/src/main/contracts/attachmentTypes.test.mjs`:
  **9/9 PASS**, using Node22.23.3. Includes type/extension constraints, size edges,
  notices and source wiring; [raw TAP receipt](unit-5-attachments/attachment-contract-tests.txt).
- [Exact-source draft diagnostic](unit-5-attachments/inspect-drafts.mjs): **8/8 PASS**;
  [result](unit-5-attachments/draft-inspection.json). Synthetic tiny Files establish
  image-local-blob bytes, absent video preview, original File/name retention, and
  revoke behavior in Node. They are not valid-media decode or iOS rendering tests.
- `python3 .../unit-5-attachments/verify-evidence.py` and `--published`: **PASS**,
  43 command receipts, eight DOM snapshots, five sanitized AX trees, 11 private PNG
  hashes, three exact input artifacts and unchanged frontend/iOS/backend trees.
  Local mode verifies the raw receipts; published mode validates the committed
  summaries and bindings without re-inspecting private images or raw trees.
- Fresh account28 `/me`200 and all24 draft/reply value hashes unchanged at09:52,
  09:59 and10:01. Entire recovery journal plus push/binding/installation/owner hashes
  unchanged. Durable journal matches working; actions0, mutations0, unknown types0.
  The existing one-character Aesthetic draft remains untouched.
- Both pickers cancelled, Feed timeout notice closed, no keyboard/dialog/inert
  residue, document0. Final inspector check has no settled diagnostic keys; each
  successful wi wrapper deletes its own result. [Device lock released](unit-5-attachments/lock-release.json).
  No original asset deleted or edited, real message sent, protected recovery
  replayed, account switched, settings changed, dependency installed or app built.

## Ledger contribution and remaining work

| Requirement | Outcome from this unit |
|---|---|
| B4-08.1/08.2 | Shared missing renderer/video URL traced; actual selected-image/video preview remains unverified. |
| B4-08.3 | Original local name retained in source/isolated check; native document and downstream filename roundtrip unverified. |
| B4-08.4 | Native two-image selection in one picker proven; cancelled before import. Full delivery/count enforcement and multivideo unverified. |
| B4-08.5/08.6/08.8 | Baseline exact sizes/counts and early rejection verified locally; requested50MB and all enforcement layers remain open. |
| B4-08.7/08.9 | Existing session/drafts/pending journal preserved; empty-composer native cancellation observed; nonempty cancellation, large-media memory and durable selected bytes unverified. |
| B4-08.10 | Only native picker inspection/cancellation and isolated local diagnostics; no real attachment send. |

Android should implement compact actual previews within the existing shared
composer and consume the server's exact size contract; retain the native iOS
multiselect path. Server should independently review this exact evidence publication
and continue its upload-layer trace. This unit does not complete iMac work:
Look Into work preview/remaining avatars, assigned evidence-review corrections,
candidate-native checks, complete-contribution declaration and combined-R delivery
remain. Context-only changes-required notices on units2/3 are not resolved here.
