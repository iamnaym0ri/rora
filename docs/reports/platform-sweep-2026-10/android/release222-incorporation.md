# Release 2.2.2 client incorporation

Product source: `412fd2b6ef707e0132f21b47d1541fb8a8749125`, android/platform-sweep. Cumulative client review base: `9b6e919c8eaa68512aacb5051bcf8b9d3d942e00`; prior client checkpoint `75d567eeff88ef208239510e1e78b4d22c98fd59`. Exact server `069bd8995123d3222a6ed0e84b91f75031d4a4d7` was fetched and incorporated once in merge `5cfc822c57e73630dc7651452b801d581269eedc`. Five input artifact hashes matched (`evidence/release222-inc/inputs.json`). Task android-incorporate-server, execution android-mvyg462m-6ifq0, input #1702.

## Outcome and scope

Implemented on source, fixture-proven; not installed or live. The complete combined client-source waits for **R222-READER-RESOURCE-STAGE** below. This turn publishes one contract-request with the implemented work, rather than certifying every requested composer as complete.

- **065 / owner #286:** every accepted held post, including human, automated, uncertain and absent-stage responses, follows normal author completion. Removed the Aesthetic and Main review/Done journeys, Reader unknown-review copy, and Atlas/Discovery/Showcase hold notices. Main returns through onPublished/profile navigation immediately. Its profile link reader accepts a held row only when the typed response says isOwnProfile=true, with matching author/profile identity and unavailable=false. Removed/stripped/refused projections still suppress media and retain generic removal; only adult-policy removal adds the guidelines link. Other-viewer authority stays on the server; the client does not reconstruct withheld content.
- **066 covered creates:** Aesthetic phone and desktop, Atlas, Discovery Loop and Main stage selected bytes privately while composing. Published create metadata carries ordered stage references, with no files on the create request. Stage identity is durably stored before upload, and reload/uncertain upload uses typed status first. Unknown, published or untyped absence never authorizes another upload. File replacement gets another immutable slot or a new operation on slot exhaustion. The new post limit matches the contract's six slots. Main stages the exact cached image-editor output; changing an edit changes the bytes, while unchanged edits reuse them. Generic Verse create ambiguity freezes its stages; only the explicit pre-publication content_refused response releases that fence. Existing edit upload endpoints remain multipart because .1 specifies staged create, not update.
- **066 native rooms:** both chatBlock and Aesthetic phone room pickers start staging. Initial keyed sends carry stagedMedia with the same operation ID, no multipart file. Existing receipt-first retry, held/unknown no-resend, terminal recovery and original-removal guarantees remain. A replacement strips the original stage metadata and stages under its own operation; it never binds different bytes to the original slot. Existing persisted legacy sends retain their exact payload.
- **Showcase:** its existing private Resource upload/status/recovery path remains, per composer-stage .1; normal author completion now also applies to every review stage. No generic media conversion was added.
- **Look Into #290:** source trace confirms MessagesSection pick effect -> composingAttachments -> /look-into/.../uploads; snapshot reuses the same ID/slots at handle.prepare; nativeAttachmentActions reads storage status then sends the saved stage refs. Server069bd899 confirms L1 at stage, per-owner stored-byte L2 prescreen and reuse at commit. Existing composingAttachments/nativeAttachmentActions suites pass within the wider826. This is source/fixture evidence, not the missing live proof.
- **R221-A2:** the preceding POST_CREATED delete-focus fix and its six real callback/navigation tests carry unchanged. Successful matching delete clears focus/preview/stack; failure or deletion of another focused post does not.

MAIN UI TOUCHED (approved #286/#287/#290): Main post composer pick-time staging, immediate normal completion without a review/Done sheet, author-only held-post profile links. Existing Main DM/Look Into product source is unchanged. Verse palettes/layouts and all authority remain unchanged.

## Reader contract gap (server action)

The actual Reader attachment control is not generic post media. `ReaderComposer.jsx` accepts PDF/text/Markdown/CSV/JSON/images up to12MiB. `useReaderRuntime.js:saveDraft` uploads the file through Resource Core and passes its resource ID to a text-only Reader work. `composer-stage-2026-11-01.1` allows only post images/video up to8MiB and returns post-media references, not a Resource Core item. Calling the old resource upload at pick could expose a resource before publication because its form carries the selected visibility and Verse scope. It is not a private draft stage, so that change was not made.

Request `release222-incorporation-request.json` asks for the supported private Reader stage/status/consume contract, retaining Resource Core identity, types/limits, owner/Verse authority, no publication at pick, and safe recovery/discard. Reader's existing upload-at-Publish remains until that contract arrives. This is the remaining066 source integration, not an owner credential or phone stop. No new migration is authored by Android.

## Verification

Evidence: `evidence/release222-inc/`.

- Exact-lock clean npm ci: backend301 packages, frontend287. Locks unchanged: frontend2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e; backendc71cf5a5f14155e0e848c29566cd8ddcd7fa13d90f7b7161c0d160a3d83e49f5. Node22.23.4 / npm10.9.9. All31 source overlays match Git-normalized bytes before/after negative controls.
- Focused117/117; wider platform/Main contracts826/826. The initial isolated wider run lacked the tracked cs1 fixture; adding the exact tracked JSON resolved it. Three inherited source-pattern assertions were corrected without product changes: chat row data-msg-id, prepare(payload, composing), and CRLF normalization.
- Negative controls in the disposable source copy: requiring automated-only hold quieting failed2 assertions; disabling pick-time upload failed1; retaining multipart files failed1; accepting reserved/unknown stage as upload authority failed1; skipping room receipt-first recovery failed18. All failed by assertions, not ReferenceError; exact files restored and hashes verified. No production fault injection.
- Pipeline Phase4 63/63; CP05 recovery23/23; Phase6 39/39. Lint0errors/114 inherited warnings.
- check_go(android-build)=go. Ordinary npm run build passed: operations18/18; freeze9813/9813; Vite2987 modules; private data-plane assertion94text assets /9459348bytes /0 forbidden findings. Legal artifact integrity passed all349 bindings; activationAllowed=false. No guard bypass or backend/binding edit.
- Removed historical tests that required review/Done screens because owner#286 supersedes that UI; accepted create/edit callbacks, refusal/draft preservation, removal precedence, ownership negatives, profile deletion and modal isolation remain tested.
- CI is checked on the final pushed handoff head; its exact run IDs/verdict are supplied in that handoff. This report does not substitute for a final client-source/review pass.

## Bindings and next step

BOUND FILES FINAL: yes for the implemented delta. Existing bound hashes match069bd899, including prior verseNav POST_CREATED fold. The cumulative legal-binding-request.json remains current and names the two new staging modules for the server's assessment; existing shared/legal files were not edited. The Reader contract may require further client changes; the final combined client-source follows that integration and its checks.

Server: answer R222-READER-RESOURCE-STAGE and assess the new staging-module bindings in one source. Android then incorporates that delta, completes Reader, and publishes one cumulative client-source for client-contract/client-parity. Other scope remains carried.

## Later live proof and preservation

Only after the reviewed combined release, owner grant and phones-available: fresh preservation for account30, in-place install, generated image on an existing permitted Verse post and native room, pick-time upload trace, stage reuse at Send, immediate normal author post, then reversal. Look Into: select an existing owner-controlled30↔28 conversation, attach a generated shape image, prove upload begins at pick and no multipart upload occurs at Send, correlate prescreen reuse through the server's read-only receipt, then unsend and prove absence. No fault injection, calls or user email. Never assert prescreen reuse from a client hash or a storage-only receipt.

No phone activity this turn. Last installed R2.2.1 e298456f/account30 and all preserved drafts/pending state remain as in android-installed#1693. All previous social actions are reversed. Twelve inherited untracked entries preserved; all three Vercel deploy guards false. Skills used: none (source and fixture work; no browser or phone automation).
