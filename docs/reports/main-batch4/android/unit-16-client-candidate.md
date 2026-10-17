# MAIN-B4 U16 / S10 — shared client candidate

Implementation: `e123a011f67732916a224460fe30a0167a00eac6`, on `android/main-batch4`, from clean `f116858fab35d8b831c4597adb81306529676b3e`. The following publication adds evidence and checkpoints only. This is a **client candidate for independent review**, not a combined release, deployed backend, installed correction or owner acceptance.

## Inputs and decisions

- Fetched exact server #197 `84621a152c4c559332ed3fe40b823f071fd25efb`, message `cf342196-f29c-4563-b39c-4344f1a5ad47`; all six supplied artifacts match their raw Git SHA-256 pins. Its ancestor `f26af42ba7f9374af91e117c264f9ff5dc1402ed` supplies C-8.2c/d. [Consumption receipt](server-10-consumption.json).
- C-11.1 containment correction changes no client payload. iMac #201 / `12b53154-e1f5-42a7-81a5-780fe14271a2` passes that exact correction only. B4-S16-R1 release transition/rollback remains a server dependency, without a client contract change.
- Owner section11 decision: catalog listing includes unlisted139/153/219/228/231/234; first-generation Verses are invite-only with no self-join. The matching server catalog/data proposal was not yet published at the last inbox read. This client implements the decision without altering data or bypassing server reads.
- Latest consumed iOS source remains `d98701fe06de43f4d56baabf79e9126cd99de809`: reproduction/evidence, no native runtime delta to merge. Its R12 observations are not proof of this candidate.

## Attachment integration

`attachmentRelease.js` is the single source-bound gate and remains **disabled**, with no release receipt. Existing active caps remain chat12,582,912 and Hub10,485,760 bytes. No route response, environment variable or device override can enable the larger limit. Activation requires reviewed source, matching backend/schema/storage/proxy/processing/capacity receipts and the combined release; it must retain affected review/source bindings.

When enabled, both chat surfaces validate an inclusive **50,000,000 bytes/file**, count3 and selected-file aggregate150,000,000. They upload one file per multipart request, bounded by the server's51,048,576-byte whole-body envelope and240,000ms deadline, then commit one JSON message. Provider GIF import retains its separate12,582,912-byte contract. Hub remains one50,000,000-byte image/PDF/plain-text file, with no video or type widening. Documents keep their original local/server receipt names; DMs continue to disallow document types under the existing contract.

- Main composer handles now select C-8.2a for new file submissions when enabled; text/GIF-only and saved legacy operations retain their original route. Saved staged rows always choose their own engine, including after rollback.
- Ordinary native Look Into uses C-8.2b/c with an account/Verse/thread-scoped journal. File names, types, sizes, SHA-256, ordered slots, text, reply and optional GIF are persisted before dispatch. The upload UUID is the message operation UUID. Current source/cap/type/name checks run before hashing; files upload sequentially.
- Native status is POST with the **exact saved JSON**, no-store, to the native operation route. Only the contractual `absent` object permits a later explicit retry of the same operation/body. Network404,503, authority loss, conflict, expiry, malformed receipts and foreign/expired stages retain uncertainty. No Main status/cancel route or legacy send fallback is used. Published stages require a committed native receipt before proceeding.
- Committed receipts trigger the existing authorized thread read; they do not invent a visible message, media URL, delivery or moderation outcome. Deleted results cannot be recreated. Status reads remain available when the gate closes. Attempted local removal stops sending and retains evidence; it does not claim server cancellation.
- The Messages UI exposes saved native text and filenames with **Check outcome** and explicit **Retry saved submission**. The working composer clears only after persistence. Unrelated ordinary drafts survive recovery and navigation. Exact file reselection is required only for a stage that still needs bytes. Preview URLs are released after the saved operation takes ownership; a preparation failure retains the selected draft.
- Hub's existing actionKey/ordinal/receipt contract remains. Its controller and transport use the shared gated cap; the multipart transport has the240s timeout, validates before building FormData, and receipt parsing accepts the full50MB range even after rollback. Existing reliable action/retry tests are carried; this is not a new proof of every Hub presentation's restart behavior.

## Catalog treatment

Unlisted metadata is retained in recipe shelves and the Public access shelf, consistent with existing public/unlisted preview semantics; invite-only remains separate. Nothing grants content access or membership. Generation is taken only from explicit `catalog_generation`/`catalogGeneration`, never a missing recipe guess. First-generation cards move to Invite-only plus First generation, show invite-only treatment and route nonmembers to Preview. Join dispatch is guarded; preview converts a stale `join` CTA to request-access when explicit generation metadata is present. Existing members retain Enter and valid invite handling remains authoritative on the server. The forthcoming server source must enforce this policy in its catalog filters, preview/admission contracts and exact-ID owner-applied data proposal.

## Verification

- [84 Node tests](unit-16-tests.txt): native stage/commit/status, exact source/target, lost responses, same-file recovery, no fallback, account change, storage failure, malformed acknowledgment, published/expired/foreign stages, gates, Main handle selection, decimal boundaries, retained Hub receipts, catalog sections and existing reliable-action consumers. All pass.
- [23 existing Hub checks](unit-16-hub-tests.txt): controller and attachment isolation pass. [14 runtime files lint clean](unit-16-lint.json).
- Actual application catalog journeys: [Chromium CLI](unit-16-catalog.chromium.txt) and the first result in [WebKit](unit-16-browser.webkit.json), ten cases each. Full ordering, pagination/retry/search, six unlisted IDs in Public, explicit generation in Invite-only, and first-generation Preview shows Request access with no Join. No membership/report mutation was made; the favourite request was intercepted locally.
- Actual application native attachment journeys: [Chromium CLI](unit-16-attachments.chromium.txt), [WebKit](unit-16-attachments.webkit.json). A fixture-only module response enables the gate against fully isolated API responses. Two local PNGs stage sequentially, a mock commit loses its response, the journal survives conversation navigation, status reconciles without a second send, and an unrelated draft survives. Production source remains disabled. These tiny fixture bytes are not50MB device throughput/decode proof.
- [Initial browser failures](unit-16-browser-initial.webkit.json) are retained. Fixtures initially failed to dismiss the expected service-error dialog or used browser Back instead of the embedded preview return. A later attachment fixture targeted the outer row after return; the selected row's child toggle is the stable user control. Final receipts supersede those fixture failures. The first Chromium navigation also hit localhost ERR_NETWORK_CHANGED during module loading and passed after restarting only this owned browser session.
- All309 legal bindings verify; the affected Verse client binding was refreshed and native adapter/gate bindings added. `activationAllowed=false`, other legal fields/backend bindings preserved. All112 ledger IDs remain. Backend, Android/iOS native, infrastructure and deployment configuration are unchanged. Owned CLI session and Vite4198 stopped; diagnostics removed by explicit file paths after recursive cleanup was rejected.

No production request, real message/comment/share/like/report, phone action, build, install, deploy, migration, environment change or protected replay occurred.

## Candidate scope and remaining limits

| Sections | Shared candidate evidence | Still required |
|---|---|---|
| 1 /12 | U4/U8 viewport containment, modal isolation, focus and Create reveal | Combined-R physical keyboard/selection/IME/root-scroll evidence; initial caret remains unverified |
| 2 /3 /14 | U1–U3/U11/U13–U15 shared edit/reply composers, dismissal preservation, honest counts/refresh, Profile expansion | Independent review; older Profile pages beyond the160-row API cap and lost-create receipts remain explicit contract limits |
| 4 /5 | S1–S4/U7 exact native identity, denial handling and protected avatars | Matching server deployment and authorized cross-account/phone image decode; legitimate private-work denial remains |
| 6 /7 /9 | U5/U9–U12/U14 Share/Search, gesture/history, list positions, Look Into toggle/work preview | Native gesture and Caser media observations; existing cross-conversation attachment/GIF/edit limitations remain recorded |
| 8 | U6/S5–S8/U16 previews and gated Main/native/Hub source | Operator capacity/schema/media receipts, activation, large-file/native preview/playback and physical preservation checks |
| 10 /11 | U15 ordering/full catalog and U16 owner policy UI | Server owner-decision source/data proposal, chronology deployment and complete catalog observations |
| 13 /15 | U13/U15 banner descriptor/rendering and canonical report UI/receipts | Backend projection/report-index release receipts, independent review and installed observations |

Publish `client-candidate` now as directed. iMac should review this exact publication, including the new native journal and shared gate. Server should preserve its own backend/shared lineage when assembling; it must not replace it with the client's inherited R12 backend. Matching owner-decision server source can require a bounded client adjustment before assembly. This candidate does not clear B4-S16-R1, authorize activation, establish phone availability, or complete the batch.
