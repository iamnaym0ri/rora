# Round 2: Look Into held sends and edits

Base: `3ad374fb669708ae8f1e750fcd90496a526d03ac` (client-work #1330). Source: containing commit on `android/platform-sweep`. Execution: `android-mvv7av2r-uzhmf`, causation `9fb6dc2c-9f01-4a1e-8f0a-6c3d9d185d71`. Start check: the Channel Hub checkpoint and its handoff were complete; this is the next authorized chunk. The base was fetched and all three input artifacts matched their supplied SHA-256 values.

## State and behavior

PS-SAFE-API-011: Look Into direct-message and Channel Hub create/edit handling implemented and fixture-verified; proposed overall state remains open (partial, fixed on source for these paths). PS-3.04 remains in_progress. No Android finding is invented for the server-owned 011 row. Pinned criteria carry: Apple 1.2 and Google Play UGC as pinned 28 October 2026; ASVS 5.0.0 L2 for context separation. This report does not re-assess those criteria.

`MessagesSection.jsx` now distinguishes HTTP 202/content_held from delivery. A matched, text-only hold appears only in the sender's review panel; the submitted draft clears, the optimistic row disappears, and no delivered row or read marker is fabricated. A held edit leaves the current message unchanged. Drafts survive refusal, screening outage, a malformed acknowledgement and a lost response. Existing global refusal feedback already supplied the local guidelines link; explicit handler classification avoids an additional generic failure notice, and handles Channel Hub's typed transport errors. Staged attachment failure feedback keeps its original durable submission and does not reinterpret a later refusal as proof the earlier attempt never wrote.

`heldLookIntoMessage.js` checks the actual server .6 route shapes. Look Into direct creates use verseKey; native edits use verseType. Reads accept the correct alias while checking Verse instance, conversation or channel, edited message, and kind. Channel Hub creates retain the transport's exact action namespace. Scope changes, account changes and stale reads cannot place held text into another conversation. Media cannot be accepted as a held text receipt. Unsupported work-discussion targets stay with their existing discussion controller.

Review reads reuse the existing own-record paging hook. After a restart they restore holds without another submission. Removal from that list causes an authorized canonical read; it never proves delivery or causes a replay. Delayed acknowledgements do not clear newer drafts. A send lock prevents concurrent direct submissions; a retired flight cannot release a newer flight's lock. Late upload progress is scoped to its originating conversation.

## Verification (source and isolated fixtures)

- I: 87 Node tests pass, 0 fail. Includes 15 new identity/refusal tests, the existing held-text .5/.6 and Verse tests, 14 native attachment recovery tests, and Look Into return/work-preview checks. Exact command and output: `evidence/round2-held-lookinto/node-tests.txt`.
- I: six-file ESLint, 0 errors / 0 warnings; command recorded in `lint.txt`.
- I: 79 actual-component Chromium assertions pass, 0 page errors, 0 external / real API requests. Browser result and screenshots are recorded in the evidence directory. The real MessagesSection, held hook, notices, transport and durable composer run with an isolated fake account and a strict Axios adapter. Only canary text is submitted. External and real API requests are blocked and counted. Desktop and 412px browser views are not physical-phone evidence.
- I: exact-base negative controls load MessagesSection from the fetched base through a serve-only Vite plugin. The old direct and Channel Hub paths clear a held send without review feedback. Its existing global refusal notice passes and is carried, not claimed as a new fix. Current paths pass held create/edit, restart, refusal, outage, malformed/lost reply, read denial, late scope results and ordinary direct-send checks.
- C: input hashes, touched source/evidence hashes, territory equality, unchanged iOS and deployment/legal guards are recorded in `verification.json`. The 12 original untracked entries are preserved.
- P2 / D / O: none. No independent review, ordinary build, install, physical observation, production verification or owner acceptance is claimed. check_go allowed android-build for this local serve-only fixture. Owned Vite 4241 and Playwright sweep-lookinto are closed before handoff.

Fixture development corrected navigation to the phone-sized target picker and accounted for the composer being disabled during a send; these were fixture steps, not product failures. The final replay uses the intended UI paths. No failed development run is counted as a pass.

## Boundaries and next work

MAIN UI TOUCHED: the approved 011 Look Into sender-review panel, held create/edit disposition, draft preservation and refusal feedback. No redesign. The existing Verse identities, native communication route bodies and permissions are unchanged. SWEEP-SOCIAL ledger delta: none. No device lock or phone action; the recorded preservation state is historical, not a fresh read. Skills used: playwright, for local browser automation.

Five legal-binding mismatches remain exactly as tracked by `legal-binding-request.json`: Auth.jsx, Login.jsx, oauthErrorCopy.js, settingsBlock.jsx and AestheticPhoneSettings.jsx. This delta changes no bound file; no refresh requested. Server/backend/admin/shared trees still equal eeb15315 (.6 contract); iOS is unchanged. activationAllowed and Vercel git.deploymentEnabled remain false.

Unkeyed direct sends and native edits still lack a normal durable operation receipt. A missing review, or canonical text matching a draft, cannot prove their outcome. This chunk neither blindly retries them nor invents receipt semantics. Original staged attachment recovery remains intact. Actual A16/iPhone behavior, provider-backed filtering and the final combined release remain unverified.

Next: finish the remaining 011 legacy comment surfaces, then build 904 against an exact dispatched server-source. The existing 904 request is already received. Server-work bfc406cb reports the curator/Hub profile pre-write/refuse-only correction in context; it was not merged or reviewed here and is not a new contract request. Candidate-only legal refresh, ordinary guarded build and independent contract/parity reviews still follow the full fix set.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-held-lookinto.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-held-lookinto/verification.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
