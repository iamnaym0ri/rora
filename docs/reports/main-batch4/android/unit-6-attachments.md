# U6 — shared local attachment previews and iPhone unit 5 consumption

2026-10-16. Task `android-incorporate-ios`, execution `android-mvaszydd-p976q`. Clean start `cd3975343f5f41ee815b2a5b4587a26109bb0706`, branch `android/main-batch4`. Implementation [`565e3c44cea1d14c4fcf101c06cf5a4b9fef6258`](https://github.com/iamnaym0ri/rora/commit/565e3c44cea1d14c4fcf101c06cf5a4b9fef6258); following checkpoint is evidence/ledger/index only. Partial section 8 source progress, not a client candidate or 50 MB release.

## Exact input and native evidence

Fetched iOS [`0f5dcf68bdade33fd6af723b69c52f285e0a6342`](https://github.com/iamnaym0ri/rora/commit/0f5dcf68bdade33fd6af723b69c52f285e0a6342), #96 / `f99fb2ab-0a6b-4736-b45f-cd59dfa2e437`. All four supplied hashes match [integrity](unit-6-integrity.json). Its frontend/native/backend/shared runtime is unchanged from R12; there is no iOS runtime contribution to merge.

Ledger input `I3` means the iMac's unit 5 report: native WDA on installed R12 selected two image tiles in one Photo Library visit, then cancelled before import. Files was also cancelled. This establishes native picker multiselect and empty-composer cancellation only. It does not establish delivered File objects, selected-image/video rendering, document filename roundtrip, nonempty cancellation or 50 MB capability. Its 24 draft/reply values, journal and bindings were preserved; no social write occurred. Its later Feed read timeout remains an unresolved read observation, not an attachment failure. Private native screenshots were not independently inspected by Android.

## Implemented

- `makeComposerDraft` now creates local object URLs for accepted videos as well as images. It preserves the exact File, original name/type/size and existing owner cleanup. No base64 copy, upload, media-origin substitution or durable receipt is created by previewing.
- Shared `AttachmentPicker` renders actual compact images and videos. Videos have an explicit Play button, native inline controls and metadata preload. Starting one pauses other local previews. Interrupted playback is not reported as a decode failure; unsupported/invalid media has a truthful preview-unavailable message while the selected file remains available to remove. No autoplay.
- Documents remain filename cards with the original local name; no fabricated media preview. Long names retain their full DOM text/title and full accessible Remove label. Each remove control has a 44px target.
- The selected-file row scrolls internally in one horizontal row, with 88px media boxes and 156px cards. This bounds composer height while preserving access to all three permitted DM attachments. Image decoding is lazy/asynchronous; video uses metadata preload. Large-media peak memory has not been certified.

`MessageComposer`, `NativeFileInput`, `MessagesSection` selection/send/recovery handlers and all attachment type/count/size rules are unchanged. Main DMs, ordinary Look Into DMs and Look Into Channel Hub reuse this same renderer. The existing system multiple-file picker stays intact. The Channel Hub contract still permits images/PDF/text, one file, and no video; DM documents remain disallowed. The selected-file owner, not the visual card, owns the URL so an optimistic/pending send is not broken by the card leaving the composer. Its existing remove/context/unmount/job cleanup now includes video URLs.

## Focused verification and limits

`attachmentTypes.test.mjs`:9/9; `messagesSendReconcile.test.mjs`:7/7. The latter carries the existing prepare-before-clear and operation-bound reconciliation checks. ESLint passes for both changed JS/JSX files. All 306 legal bindings match, activation=false; none of these sources needs rebinding. Backend/native/shared and the selection/send/recovery consumers remain unchanged.

The [fixture preparer](prepare-attachments-probe.py) mounts the actual `MessageComposer`, `NativeFileInput`, `AttachmentPicker` and draft functions. It copies the current selection/removal handler text directly from `MessagesSection` and provides isolated state setters. It does not claim a full mounted MessagesSection or a new uncertain-send end-to-end test. All functional probes block external traffic and perform no real send. Media is existing repository test material: bundled default-avatar PNG and the synthetic encoder MP4 (`452cb3ca4139a5d67a1adb849d3ca49cebbf4051f17db9ffa09c6147373c16a3`,12823 bytes).

| Evidence | Result |
| --- | --- |
| [Chromium full preview journey](unit-6-final.chromium.txt) | Actual PNG and MP4 decode, advancing local playback, one playing video, three files from one input change, empty/cancel preservation, count clipping, early baseline-size refusal, removal/unmount release, original PDF name, Channel type refusal and truthful corrupt-image fallback. Four allocated URLs (including clipped overflow), all four released; zero sends. |
| [WebKit functional journeys](unit-6-functional.webkit.json) | Actual image decode, invalid-video fallback, nonempty cancellation, URL removal/unmount, original document name, Channel count 1 and large-text layout pass. **Valid local video playback is not covered by these passing journeys.** |
| [Large-text Chromium](unit-6-layout-themed.chromium.txt) and WebKit |320×568 with 24px root font: internal scrolling reaches the final 44×44 remove control; document width stays 320. Screenshots inspected: [Chromium](unit-6-chromium-large-text.png), [WebKit](unit-6-webkit-large-text.png). |
| [Chromium video screenshot](unit-6-chromium-video-playing.png) | Actual test-pattern frame and playback controls visible in the compact preview. Browser evidence only. |

**Windows WebKit video gap:** the strict preview journey fails because valid local MP4 blob playback is refused. [Initial failure](unit-6-first.webkit.json) and [component diagnostic](unit-6-diagnostic.webkit.json) are retained. A plain video element, without the new component, loads the same MP4 over localhost HTTP but rejects its blob URL with media error 4. This repeats [with routing](unit-6-codecs.webkit.json) and [without routing](unit-6-codecs-unrouted.webkit.json). The WebM fixture also rejects blob loading; its HTTP path times out. This establishes a local-browser limitation for the exercised path, not proof that iPhone behaves the same or that the iPhone defect is fixed. No data-URL or upload workaround was added. iMac should verify actual selected-file playback on the combined native candidate and report any necessary native URI adaptation.

Retained harness history: [first Chromium call](unit-6-first.chromium.txt) ran before the asynchronous named-browser open finished and failed without executing the probe; rerun after open passed. Initial [Chromium functional](unit-6-decode.chromium.txt) and [layout](unit-6-layout.chromium.txt) runs preceded adding the application's theme/font imports to the fixture. Final themed results above supersede them for layout. Codec failures are not reclassified as passing playback tests.

Reproduce: prepare the fixture, serve its empty-env Vite config on 127.0.0.1:4195, use the CLI to run `attachment-previews.cjs`/`attachment-layout.cjs`. Existing `run-comments-browser.mjs webkit <label> ...` runs `attachment-fallbacks.cjs`, `attachment-layout.cjs` and the plain `attachment-codecs.cjs` diagnostic. [Verifier](verify-unit-6.mjs) checks exact artifacts, unchanged consumers, source hashes, final evidence and the retained WebKit limitation.

## Pending contract and delivery work

Current enforced client limits remain **12,582,912 bytes/count 3** for chat and **10,485,760 bytes/count 1** for Channel Hub. The requested 50 MB threshold is not implemented or silently interpreted here. Server C-8.x must define the exact per-file bytes and aggregate policy across API/body/proxy, upload signing/storage and processing, retaining per-surface types/counts. Android will consume that publication. Independent UI units can continue, so this is not a blocking contract-request handoff.

B4-08.1/.2/.3/.4/.7/.9/.10 have limited source/browser or native-baseline evidence recorded separately; none is owner accepted. Both-phone selected previews, iPhone local-video decode, actual imported multivideo/count handling, nonempty native cancellation, large-media memory, downstream original filenames and 50 MB/aggregate enforcement remain open. Existing saved filename/size hints still require exact-file reselection after restart; they are not durable byte storage. No selected-byte restart-recovery closure is claimed.

Latest consumed server remains 59f9d63c; newer context-only server publications await validated dispatch. Latest consumed iOS is 0f5dcf68. No build/install, phone access, production requests/actions, native edits or protected replay. Named browser/Vite diagnostics stopped and archived inside the ignored local output. Next independent unit remains shared comments coverage/focus and Messages history, subject to peer tasks.
