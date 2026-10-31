# Revision 3 Android media baseline and encoded transforms

Task `android-fix`, execution `android-mvvkwspa-lbr9v`, owner input #1396. Source base: `be9a22ce02278fe30d3699209e8de74c2256f879`, fetched from `origin/android/platform-sweep`; this report is committed with its evidence. No server incorporation or product edit. The twelve inherited untracked entries remain.

**Result:** A16 sender-side timing captured for a DM image, DM video and Aesthetic Verse post. DM PDF selection is unavailable in the installed build. **Recipient pick-to-visible timing remains unverified:** this task had only account 30's A16, with no account 28 observer. Sender previews, author reads and HTTP acknowledgements are not recipient delivery. All three submitted samples were removed and preservation verified.

PS-SAFE-API-912 remains open/in progress, with a baseline and implementation inventory available to server/imac. PS-PRIV-API-911 has a positive A16 feature-detection result, without a call or media test; the wider item remains open. These are coordinator-owned IDs, so no duplicate Android finding was added. Existing Android findings and Round 2 dispositions carry unchanged. Pinned criteria: owner Part 5 CS-6/911 decision, 30 October 2026; MASVS v2.1.0 for the capability boundary. No independent review, installed candidate verification, owner acceptance or release completion is claimed.

## Device, method and limits

- Samsung A16, Android 16, account 30; direct thread 2 verified to contain only accounts 30 and 28. Existing joined Aesthetic Verse used for the post. Every new caption begins `[sweep-test]`.
- Installed source `ccee4b3f`, version 1.0.0+2, APK SHA-256 `46caa42f80c137653ec2be1d8b5bc26ca2a9423daa6be9420c4f60d6ba9c272b`, unchanged before/after. This is the existing development build, not this branch's Round 2 client.
- Exclusive lock 23:05:02.727–23:25:54.844 UTC, 30 October. Initial screen was the static notification shade over Rora; Back dismissed it. No active owner input observed. Final surface `/main/messages`, keyboard hidden, no lock/forward.
- Native picker taps and native Send/Post/Remove actions; CDP only observed network metadata, DOM and React state. No browser-generated click, state setter, request replay, forced API fetch, network change or account switch.
- Local Chromium generated one 320×240 shapes/text PNG (4,956 bytes), one 1.5-second VP8 WebM with the same moving rectangle (7,059 bytes, no audio), and one benign PDF (37,549 bytes). `fixtures.json` records hashes; `generate-fixtures.mjs` records the construction. No camera/microphone or external network used by the generator. PNG reused for the post; this does not prove a verdict-cache hit.
- One sample per supported surface, tiny files, existing device/network conditions. These are observations, not percentiles or performance targets. No upload/provider failure was induced.
- `observe-once.mjs` writes an intent before its one mutation. Its UI lookup/process launch is included in command-dispatch timings. Preview reads are sampled about every 200 ms and start after native picker return; they are conservative observations, not exact render times.
- Pick time below means the phone helper's native selection receipt. Compose dwell includes deliberate typing and orchestration. Server creation/release timestamps are compared only to each other. Host, device and server wall clocks are not assumed synchronized.

## Timings

| Surface / sample | Pick receipt → loaded local preview | Compose dwell before Send/Post command | Send/Post dispatch → HTTP ACK | Pick receipt → HTTP ACK | Recipient visible |
|---|---:|---:|---:|---:|---|
| DM PNG, message 340 | 695 ms | 13,489 ms | 4,950 ms | 18,439 ms | Not observed |
| DM WebM, message 341 | 577 ms | 18,682 ms | 4,890 ms | 23,572 ms | Not observed |
| DM PDF | Unavailable | — | No send/upload | — | Not applicable in this build |
| Aesthetic post PNG, post 3489 | ≤20 ms after picker receipt | 17,303 ms | 2,454 ms | 19,757 ms | Not observed |

Evidence: `dm-image-pick/send.json`, `dm-video-pick/send.json`, `dm-pdf-pick.json`, `post-pick/send.json`, computed by `verify.mjs` into `verification.json`. No upload request was observed during any five-second attach-only window. The DM windows did contain ordinary GET refreshes. The PDF stayed disabled in DocumentsUI, produced no attachment, and generated zero observed requests; `pdf-disabled.png` is the native screenshot. It was never forced into the input or sent. Source `main/messages/lib/attachmentTypes.js:31` and the installed file-input accept list agree: chat accepts images/video, not PDF/audio.

Both DMs used one status-first upload, one stage and one `send-staged` commit. IDs:

| Message | Operation | ACK | Later canonical state | Server creation → release |
|---|---|---|---|---:|
| 340 | `d1869ff6-6d77-44a5-85cc-7fca494dc9be` | 201, checking / under_review_notice | visible / full / released | 3.786 s |
| 341 | `f9f5f352-5a76-4788-a218-af4675366b52` | 201, checking / under_review_notice | visible / full / released | 5.202 s |

Canonical release observations are in `phone-actions.jsonl`: message 340 at 23:10:51.031Z (after reopening); message 341 at 23:14:09.651Z. The server's release stamps were `23:09:37.638692Z` and `23:13:41.632275Z`, respectively. These establish the returned admission state, not an account 28 render timestamp. The sampler selected canonical `[data-message-id]` nodes and first captured them after ACK, so **it did not time the optimistic row before ACK**. Pending text after ACK and the source insertion path are separate evidence. Earlier progress wording about pending content should be read with this limit.

Post 3489 used one multipart `/verses/aesthetic/posts/create`, HTTP 200, `review.status=in_review`. The composer explicitly said only the author could see it until checked. It stayed on that acknowledgement until Done; author profile later showed it, and the generated image was inspected at 23:19:41.982Z (`post-author-view.png`). Main's Joined Verse feed later projected it. Neither projection supplies a clearing timestamp or an independent audience check. No recipient latency or exact post-release time is invented.

## Existing techniques and missing work

Source pins are the installed client `ccee4b3f` and current client base `be9a22ce`; incorporated backend remains `eeb1531515f5dc205f9dce9e617fa4d8968caf42`. Source hashes are in `verification.json`. No later server branch was incorporated.

| Technique | Evidence and disposition |
|---|---|
| Scan on attach | **Missing on sampled clients.** `MessagesSection.jsx:2723` validates files, creates local drafts and saves selection metadata. `mainAttachmentActions.js:68` stages bytes only when the send engine runs. `AestheticPhoneComposer.jsx:407` creates blob previews; `:541`/`:608` uploads inside Submit. Native attach-only windows had no mutation/upload request. |
| Optimistic DM send | **Already implemented on source.** `MessagesSection.jsx:3214–3289` inserts a pending row before enqueueing its reliable send. `sendCopies.js` reconciles by the operation's outcome. This sampler did not resolve its pre-ACK display timing. Preserve this behavior when composing with scan-on-attach. |
| Post sending | Composer shows upload progress and then an explicit review acknowledgement; it does not promise a published audience row before moderation. Treat a local blob preview and the HTTP acceptance separately. |
| Forward/repost reuse | Client sends source thread/message IDs (`MessagesSection.jsx:2020`, `ShareSheetModal.jsx:640`) and does not upload bytes on forward. **That is not same-object reuse:** incorporated `messagingService.js:375,1184` reads and re-stages attachments through admission. This code also exists in Release 1; its diff to eeb15315 adds text screening, without changing that re-stage path. Existing feed sharing sends a content ID and projects the existing post. No forwarding or repost mutation performed here. Server should supply the revised media-reference contract. |
| Hash/verdict cache | Client SHA-256 descriptors in `mainAttachmentActions.js:25` protect reliable file identity. They do not prove a server-computed, scanner-versioned verdict cache. Server owns that CS-6 proof and contract. |
| Rolling scan | No implementation or operation in this task. First full pass remains an owner grant; no background scanner was started. |

CS-1/2/5/6 client changes still wait for published server contracts. PDF availability must be reconciled in that explicit type contract; this task does not widen accepted types. A paired account 28 receiver observer is needed in a coordinated later phone task to finish true pick-to-visible timing. No extra owner command is needed to consume this baseline.

## PS-PRIV-API-911 capability evidence

`encoded-transforms.json`: Android System WebView `com.google.android.webview` **155.0.8059.46**, secure Capacitor origin. `RTCRtpScriptTransform`, `RTCEncodedVideoFrame`, `RTCEncodedAudioFrame`, sender/receiver `createEncodedStreams`, Worker and Web Crypto exist; sender/receiver `transform` properties exist. LiveKit 2.17.2's support predicate (`node_modules/livekit-client/src/e2ee/utils.ts:4–18`) evaluates true. The package and lockfile remain 2.17.2 / `^2.17.2`.

This is feature detection only: no RTCPeerConnection, worker transform, key exchange, call, microphone/camera, native install or encrypted-frame proof. It covers this A16 WebView version, not every supported Android/browser version or iOS. E2EE remains disabled. Launch wording stays: **Calls are encrypted in transit and not recorded.** DMs remain server-readable. No product/store text changed.

## Cleanup and limitations encountered

- Message 340: one DELETE, 200, at 23:12:19Z; message 341: one DELETE, 200, at 23:14:56Z. Both absent after thread reopen at 23:25:53Z, empty composer/zero attachments.
- Post 3489: one owner Remove confirmation, DELETE 200 at 23:24:29Z. Profile reload at 23:25:32Z shows one original post, no tagged sample. No existing post edited/deleted. The stale open focus persisted until Close; receipt plus refreshed profile prove cleanup, not the old open view.
- All three generated Download files hash-checked then removed by exact path; no other file touched. Five draft keys remain. Four original substantive rows are byte-hash identical. Only the pre-existing empty DM envelope refreshed; no new draft/action/mutation remains. Rora session, CSRF, push cookie and push storage hashes are unchanged. Two ordinary Pexels cookies appeared during Verse reads. Whole-journal or all-cookie byte equality is not claimed.
- Ordinary visit/read/view/impression records and expected owner-device notifications remain; these are not erased. Search text used to locate the owned sample was cleared; no test history entry remained. No settings, relationship, report or call action.
- A native text-selection toolbar obscured the first message action menu; a tap opened the OS browser chooser. No browser was selected and no search submitted. Back dismissed it; the guarded unsend attempt issued no DELETE. Later explicit confirmation removed the sample once. Fresh DOM geometry alone cannot detect an OS toolbar; the subsequent screenshot exposed it.
- Aesthetic search timed out; its read error was closed, without a retry or a network change. Cleanup used Main's own projected post → Enter → native Post actions. These are baseline observations, not additional fixes or claims about the unreleased candidate.
- Automatic approval review rejected direct ADB link navigation with only “blocked by policy.” The command did not run, no output file was created, and it was not retried or repackaged. Existing app navigation completed cleanup.
- Passive recorder originally retained an opaque media delivery-status path. It is redacted in tracked evidence and in the recorder before commit. No headers, credentials, payload bytes or signed media URLs are retained in the evidence.

## Verification and handoff state

`node .../evidence/r3-media-baseline/verify.mjs`: PASS. It checks three unique send/create and cleanup receipts, absent PDF upload, timing calculations, all original draft hashes, session/CSRF/push preservation, final lock/forward state, fixture-file removal, unchanged APK and eight unchanged legal-binding request hashes. JSON/source/evidence hashes are recorded. Syntax checks and `git diff --check` accompany the commit; no product suite rerun is warranted for this evidence-only delta.

Proof codes: **P2** physical A16 inputs/screens and installed WebView inspection; **I** no new isolated product fixture validation (generator only); **C** source inventory and hash checks; **D** none; **O** none. Native device evidence is not independent review or owner acceptance.

**MAIN UI TOUCHED: none. BOUND FILES FINAL: yes** (eight hashes unchanged). `activationAllowed=false`; all three Vercel deployment guards remain false. No app build/install, production environment/deploy, migration, store or sub-agent action. Skills used: `rora-android-phone` and `playwright` (local generated-file browser). Normal next task: separately dispatched Round 2 server incorporation once, exact-lockfile guarded build, one delta client-source; then CS client work against published contracts. The server/imac can use this report to plan the remaining recipient and cache/reuse proofs.

Context: `docs/reports/platform-sweep-2026-10/android/context.md` at this report's containing commit.
