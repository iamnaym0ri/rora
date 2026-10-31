# Client review corrections R3C-1 and R3C-2

PLATFORM-SWEEP r3, `android-address-contract`, execution `android-mvvqc23j-rwjnn`, input #1426 / `563fe851-8b1a-49cc-8dd9-c49f63b83e15`. Base `594b91410a8ec90aecef0d36e07b8c2700669089` (client-work #1429); reviewed candidate `3eef61b3212a2a24bbebf739abd1d13b20a643ce`. This containing commit is the exact correction diff from 594b9141. Earlier CS-1 work is carried, not changed or re-certified here.

**R3C-1 and R3C-2 are fixed-unverified on source and isolated fixtures.** The requested ordinary-buildable client-source remains pending two inherited server-owned legal binding hashes. This is a progress handoff, not a new client-contract pass, physical pass or release artifact. No owner action is needed for that source prerequisite.

Criteria carried from review: OWASP ASVS 5.0.0 L2, MASVS v2.1, `parent-link-2026-10-30.5`, minor-mode `.1`, owner rule that text matches behavior. No duplicate Android finding replaces server/coordinator IDs.

## Exact corrections

| Review item | Register disposition proposed | Correction |
|---|---|---|
| R3C-1 | PS-AGE-API-904: correction fixed-unverified; overall remains in progress | `parentDataController.js` offers explicit retry only after exact `404 parent_link_operation_not_found`. Retry makes a fresh status read. A matching committed receipt settles with no POST; another exact 404 permits one POST with the saved UUID, URL and exact body. It never generates another UUID. |
| R3C-2 | PS-SAFE-API-014 / PS-LEGAL-API-041 consistency: copy correction fixed-unverified | `settingsRegistry.js` states that this setting controls new conversations, existing Main conversations are unaffected by it, minor-mode friend limits apply unless a linked parent allows more, and Verse direct messages check the setting on every send. |

For R3C-1 the same dispatch path handles initial sends and explicit retries. It verifies durable storage, exact saved request, current account and sibling-operation fences before dispatch. A receipt clears recovery only after durable removal succeeds. Exact write refusals `409 data_deletion_unavailable`, `409 parent_link_not_active`, and `404 parent_link_not_found` clear the request without claiming a deletion. Other responses retain it and check status. A status-endpoint refusal never settles it. Repeated checks, mount, remount and invalidation do not automatically resend. A missing receipt still does not establish that nothing changed or that an earlier request is no longer in transit.

`useParentData.js` exposes retry; `ParentDataPanel.jsx` shows **Retry original deletion** with the saved scopes. The pending request continues to fence link termination and other data actions until settled. Detached saved-data recovery stays status-only; no new access or replay control is added there.

R3C-2 source reads: `backend-logic/roraArch/services/messagingService.js:709,889,937`, `roraArch/contracts/directMessagePolicy.js` (`checkDirectMessagePolicy`, `checkMinorDirectThread`), and the review's `verseArch/verseService.js:8959,9161`. The linked-parent exception was included because the actual `dmsFromFollowedOnly` rule allows it. No backend behavior or contract changed.

R3C-3 is optional and unchanged: a time-limit service 503 still uses the feature's truthful generic failure. Server-owned S-1/S-2 contract wording and #1405 corrections remain with the server.

## Evidence

- **C, exact input:** fetched review commit `65d05055a12b2ae9a899d9f987c446c437af8a18` and reviewed client `3eef61b3`. All three supplied artifact SHA-256 values match the Git objects. Input hashes and source hashes are in `evidence/r3-contract-corrections/verification.json`.
- **I, before:** the server's unchanged reproduction ran against the base controller (same blob as 3eef61b3). It reproduced one failed POST, four 404 status reads, indefinitely pending recovery and refused end-link. The reproduction and observed output are saved beside verification.
- **I, after:** 76/76 focused Node tests pass. Cases include explicit same-request retry, concurrent clicks, a late committed receipt, failed/mismatched fresh status, all three terminal write refusals, unmapped responses, changed journal, sibling operations, failed durability, account retirement, and existing receipt/export/lifecycle/restriction boundaries.
- **I, components:** 77 Chromium assertions pass through the actual parent-link, data and Settings components. End-link is released after a receipt or exact refusal; failed fresh status prevents another POST; remount/check never resend; the copy is visible and wraps at a phone-sized viewport. Zero runtime errors, external requests or real API requests. Synthetic fixture accounts only. Screenshots were visually inspected; this does not establish physical touch parity.
- **I, lint:** five changed JS/JSX files, zero errors or warnings. Scoped `git diff --check` passes. The first browser run reached the Privacy page but its helper still waited for a Parent-link control; the harness was corrected to wait for the Privacy selector, then the full run passed. No product regression was inferred from that harness timeout.
- **C, boundaries:** no backend, shared/legal, iOS, Android-native, package or lockfile changes. Frontend lock SHA-256 `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`. Three deploy guards remain false; legal activation remains false. Own browser and fixture server closed.

## Candidate prerequisite and remaining limits

The ordinary artifact integrity preflight rejects exactly two hashes, both already pending at base 594b9141: `rora-frontend/src/blocks/features/settingsBlock.jsx` and `rora-frontend/src/verses/aestheticPhone/AestheticPhoneSettings.jsx`. **347/349 bindings match; this correction adds no mismatch.** No build was attempted after that decisive preflight and no guard was bypassed. The cumulative eight-file `legal-binding-request.json` contains the exact required hashes. **BOUND FILES FINAL: yes for this narrow correction candidate.** Later CS work may create a separate binding delta.

The server owns the refresh. Coordinator next step: arrange that candidate prerequisite, then schedule the guarded ordinary build and new client-source. Until then this commit is client-work; a candidate with a failing integrity gate is not represented as buildable. Server re-review should cover `594b9141..<containing commit>` for R3C-1/R3C-2, and the carried CS-1 delta only as required by its candidate review; accepted 3eef61b3 facets carry.

iMac #1428 still has no parity verdict: owner native age-range consent is outstanding on its installed 3eef61b3/native2d7e8fe0 composition. No new shared-client parity defect was supplied. There is no physical/live verification this turn. No server source was incorporated; backend/shared/admin remain 1bc24f8a. Remaining CS consumers and CS-2/5/6 are outside this narrow correction turn.

**MAIN UI TOUCHED:** approved 904 Parent Data retry control and recovery copy; approved 014 DM setting description. **SWEEP-SOCIAL ledger delta:** zero; no phone access, install, social action, production read/write, migration, deployment, environment or store action. **Skills used:** Playwright for isolated browser verification. No owner acceptance claimed.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-contract-corrections.md

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/r3-contract-corrections/verification.json

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
