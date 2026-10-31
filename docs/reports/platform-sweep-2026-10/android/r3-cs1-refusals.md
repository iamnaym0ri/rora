# CS-1 client refusal handling, first chunk

PLATFORM-SWEEP r3, `android-fix-continue`, execution `android-mvvm206e-rs5it`. Base `3eef61b3212a2a24bbebf739abd1d13b20a643ce`, the already-published Round 2 client-source (#1413). The older dispatch input #1408 was checked, not reapplied. This containing commit is client-work. Criterion: owner CS-1 addendum dated 30 October 2026; Play policy snapshot 28 October 2026 / Apple 1.2 dependency; MASVS v2.1.0. Canonical finding **PS-SAFE-API-906 remains open**. Proposed disposition for the implemented subset: fixed-unverified on source and fixtures; PS-3.20 stays in_progress.

## Contract and source boundaries

Fetched exact server-work `60111dd39aab49edb06d8af276060040253514cf`, read `contracts/cs1-scan-contract.json`, version `cs1-scan-2026-10-30.1`. SHA-256 `a66c844cd3170d130e5c5c317b32d4cd1d6fe87c7dd31f2a252d6ae454b8a8fa`. The copied fixture is byte-identical to that git object. Both #1408 artifact hashes also match. `inputs.json` records provenance. No server merge occurred: backend/admin/shared remain the incorporated 1bc24f8a tree. Server-work #1410/92c79842 reports the 012 read corrections; it awaits the later combined server-source/review and is not consumed here.

CS-1 has three definite HTTP 400 refusals: `file_too_large_to_check`, `unsupported_media_type` (including embedded-file PDFs), and `invalid_media_bytes`. No new embedded-file-specific code is invented. The first displays **This file is too large to check.** Other codes retain the owner's existing generic `this file can't be used` copy (Q10 and Part 4's generic-copy decision); scanner/provider detail remains hidden. HTTP 503 `media_upload_transient`, unknown results, success shapes and surface MIME allowlists remain unchanged. No audio or DM PDF support was enabled.

## Implemented subset

- Shared media refusal classification now recognizes the new scan-size code. The message queue stops with retry=false; persisted unsent rows retain text and the specific size message. Returning to a conversation cannot replace it with a reselect/retry affordance. Legacy generic rows remain recognized.
- Channel Hub's real attachment transport keeps typed 400 refusals terminal even if a body contains a retryable flag. Its controller and rendered attachment chip show safe copy, keep the draft text, offer removal, and prevent both Retry and Send. A refused file never acquires a cleared stage receipt.
- Verse resource errors and Command Panel outcomes use the same safe copy. The resource form keeps its title, description and visibility, persists text through the existing durable draft mechanism, and clears only the rejected local File/input. A repeated Save cannot resubmit that file.
- Resource recovery still reads status before an explicit same-ID retry. If that retry gets a file refusal, the selected bytes are dropped and the older uncertain operation remains available for status checks. Further checks cannot upload it; no false rollback/absence claim is made.

MAIN UI TOUCHED: authorized DM failure copy/recovery only. Verse changes are the Channel Hub chip and Command Panel resource refusal/recovery behavior. No unrelated appearance changes.

## Evidence

All evidence is **I (isolated fixture)** or **C (source/configuration)**. No P2 physical, D database or O owner-acceptance proof.

- New regression suite on the previous source: 4 passed / **7 failed**, covering missing size refusal, Channel retry classification/copy, and resource copy. After fixes: 14/14 within the focused run.
- Final focused Node run: **83/83**, covering media refusal, admission, whole-request errors, saved DM refusal recovery, resource recovery and previous resource admission states. Three existing Channel suites: **7 + 18 + 8 = 33 checks**, all pass; recorded command results in `channel-contracts.json`.
- Browser: actual `CommandPanelResourcesSection`, real Channel transport/controller and `SwitchboardComposerFrame`; **49 assertions**, no runtime errors, zero external/real API requests. Tests prove all three codes, retained text and durable resource draft, cleared input, no repeated upload, uncertain-first/status-first/same-ID retry, and retained operation after a later refusal. Benign mock PDF bytes only; no scanner or production service called. Screenshots show the isolated, minimally styled functional fixture, not a layout or phone verdict.
- Focused ESLint: 13 files, clean. Diff whitespace check clean. All **349 legal bindings** match; the fulfilled eight-hash request remains current, no bound file edited, BOUND FILES FINAL: yes. Three Vercel deploy guards remain false; activationAllowed=false; dependency lockfiles unchanged.
- Final evidence verifier validates input hashes, contract identity, test results, bindings, guards, protected territories and source hashes. No ordinary build was run for this progress chunk; the preceding ordinary-build pass belongs to 3eef61b3 only.

During verification, source-extraction tests needed their imported `unusableFileError` dependency injected. One unrelated inherited test still looked for Leave in the old Audience component; it now executes the same function in `useVerseLeave.js`, where it was moved earlier. No assertion or product behavior was removed. The first browser harness used the wrong accessible Send label and omitted the synthetic CSRF meta value, causing six **blocked localhost** CSRF requests; the corrected fixture has zero API requests. Initial failures are retained alongside the passing evidence. Own fixture server and browser were stopped.

## Remaining and next

This is deliberately one reusable refusal/recovery chunk, not a claim that all CS-1 clients or pipeline scanning are finished. Next, apply and prove the same contract for remaining Main/Aesthetic/Reader/Showcase composers, profile/Verse visuals and Verse DM/Look Into consumers. Reader work-file selection, for example, currently receives the safe resource message but still needs its selected-file handling checked. These are agent-resolvable continuation items. Later server CS source incorporates once under its dispatched task; do not merge server-work or invent CS-2/5/6 contracts. The 904/014 candidate review of 3eef61b3 continues independently.

No phone touched, install, social action, release, migration application, environment change, store action or owner acceptance. SWEEP-SOCIAL ledger delta: zero; preserved phone state is carried from #1408 only. Twelve inherited untracked entries retained. Skills used: **playwright**, `C:/Users/Joshua/.codex/skills/playwright/SKILL.md`.

CONTEXT FILE: `C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md` at this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-cs1-refusals.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs1-refusals/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
