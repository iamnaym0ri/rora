# Round 2: authoritative Showcase upload recovery

PLATFORM-SWEEP r2 / `android-fix-continue`, execution `android-mvu1bu3h-uk2rs`. Base: `05eba9b20a464d0effc05c19ce9da98249ede3b1`, client-work #1222. This report belongs to its containing client-work commit. All four dispatch artifact hashes match; the original 12 untracked entries are retained.

## Scope and source pins

**PS-FUNC-IOS-717 stays open P1, with the client status-recovery subset implemented.** Pinned criterion: PLATFORM-SWEEP Part 2 section 6 B media upload/publish and resilience, 28 October 2026, under owner-approved Part 4 scope of 29 October. No duplicate Android finding. Own 23 findings and their states are unchanged.

The single inbox read consumed #1217–#1221 together and also received newly published #1224. Server-work `8948152eda85589a371a316badb66cf928d333f0` was fetched and inspected for the already-authorized 717 work. Its published `upload-status-2026-10-29.1` is treated as a fixture contract. **No server branch was merged, no backend file was edited, and no Round 2 endpoint is assumed deployed.** Pinned copies and hashes are in [verification.json](evidence/round2-upload-status/verification.json):

- `docs/reports/platform-sweep-2026-10/server/contracts/upload-status-contract.json`, SHA256 `dfc68891656ee4bd89bd524c7cb30bdc1f5422efad51ed6eb5b37c0d9c8b85f2`.
- `docs/reports/platform-sweep-2026-10/server/evidence/catalog/r717-upload-reconcile-results.json`, SHA256 `155c8885335cb9e722f5c4097669c9219b6dd25e4916a934c4bbe20a6f9c812e`.

## What changed

`useShowcaseRuntime.js` now reads `GET /verses/:id/showcase/media/uploads/:uploadId` through the existing Axios client. A narrowly scoped GET-only local-outcome rule lets the composer display the failed read while preserving existing auth, CSRF and unrelated Main notice behavior.

`showcaseDraftRecovery.js` validates the returned upload identity, state, staged receipt and cleanup result before changing the durable row. **Check image only reads**: it never uploads, publishes, removes media or deletes the local draft.

| Published state | Client behavior |
|---|---|
| `absent` | Retains text and the original coordinate, clears the missing-image marker, permits a subsequent explicit local discard or a new image selection |
| `in_flight` | Retains the request and blocks replacement, publication and discard; user may check again |
| `staged`, review pending/clear | Recovers only the resource identity; no image URL or response extras are stored; publication still needs an explicit action |
| `bound` | Keeps the draft protected from republishing or deleting the saved work; directs the user to close it and check the gallery |
| `discarded`, cleanup complete | A pending removal may finish locally after explicit confirmation, without another DELETE |
| `discarded`, retry required | Keeps the receipt; an explicit retry uses the same known resource. If the resource receipt is missing, no deletion path is guessed |
| Failed, malformed, foreign-identity or unknown reply | Keeps the original request and draft; does not interpret a 404 or 503 as absence |

A running image operation is tracked across editor remounts in this document, so a replacement editor cannot read absence and retire its identity while the original request is still running. Delayed status replies cannot overwrite a changed coordinate, save intent or resource receipt. Valid delayed replies preserve newer text. The existing account-generation boundary retires replies from a previous account.

DELETE acknowledgement now requires the published cleanup result. `retry_required` preserves the durable removal intent and requires a status read before a subsequent explicit retry. An unrecognised or legacy `queued` cleanup result is retained for checking, not treated as completed removal. A server 409 after the read keeps the pending intent, so a work that became bound during the race cannot be deleted or republished. Replacement preserves its original replacement key until removal is confirmed.

No upload bytes are automatically retried. The original filename is not proof of identical bytes after a reload. A known in-flight upload therefore remains protected while the user checks for its receipt; no new file is sent under its old identity.

## Evidence

**C/source and I/isolated fixture only.** [Evidence directory](evidence/round2-upload-status/).

- **38/38 Node tests:** 24 recovery tests plus 14 existing/extended Showcase operation tests. Covers all status classes, invalid replies, failure and storage boundaries, changed account/coordinate, newer text, running upload after remount, late receipt races, lost DELETE, cleanup retry, bound-after-check refusal, replacement identity and narrow GET outcome ownership.
- **44 new browser checks:** actual composer, durable store and runtime `readUpload` callback at 390px/320px, with Axios fixture responses. The exact GET URL and local-outcome flag are asserted. Covers explicit absent cleanup, staged recovery/reload, in-flight/bound/refused/mismatched states, missing cleanup receipt, pending removal recovery/retry and delayed reply after navigation. Zero external or real API requests.
- **23 earlier browser checks repeated** because the mutation helpers changed: draft close/reopen, confirmation focus/Back, lost upload/DELETE, late upload, work-save protection, staged replacement and late replacement all pass. The prior script was replayed with only its local server port changed; its executed code is captured in `prior-browser.txt`.
- **Focused ESLint:** zero errors/warnings. `git diff --check` passes. Screenshots inspected; no horizontal overflow in the new 320px check. Browser Back/geometry does not certify native touch, keyboard or phone parity.
- Direct legal integrity check still reports exactly the **six carried** binding mismatches from #1222; this delta adds none. `activationAllowed=false`; all three Vercel deployment guards are false. No ordinary build, native artifact or install was attempted. `check_go(android-build)` permitted the local fixture server; the named browser and server were stopped afterward.

Fixture: `rora-frontend/tests/fixtures/platform-sweep-showcase.jsx`, DEV/loopback guarded, synthetic account/Verse 999 only. Probe: `platform-sweep-upload-status.browser.mjs`. The first new unit run exposed an undefined-property comparison in the test's legacy fixture; it was corrected to match persisted JSON. The final 38-test run passes. The initial browser load's favicon 404 is unrelated to application behavior; the guarded probes substitute it locally.

## Original iPhone residue and remaining limits

The server's read-only production receipt at `2026-10-29T20:56:43.757Z` reports no storage-stage rows, no Resource, no referencing Work and zero staged Work images for the original account 28 / Verse 215 upload `ca58256e-0edb-4d0f-9c3c-009accc9efe6`. This replaces **UNKNOWN** with **server-reconciled absent**, attributed to that server evidence. Android performed no production read or write. The local iPhone row `draft:showcase:1:215:new` is still preserved: iMac owns its guarded, confirmed local cleanup and proof. This source contains no hardcoded exception for that upload.

Two contract limits remain fail-closed:

1. `bound` carries no saved Work identity. Automatic reconciliation/retirement cannot be proved by this shape. The client keeps the draft and blocks republishing/deletion. Server should provide an authoritative Work reference or a bounded reconciliation recipe before automatic retirement is added.
2. `discarded/retry_required` carries no resource ID. If the draft lost that receipt, the existing DELETE endpoint cannot be called safely. Server should return the caller-owned removal identity or a documented retry keyed by upload ID. The client retains the draft meanwhile.

These are agent-resolvable handoff dependencies, not owner permission requests. The ordinary path with a retained receipt supports explicit retry. 717 still needs independent client review, a released status endpoint, both-phone parity and iMac cleanup before closure.

## Other carried inputs and next work

- iMac #1220 remains changes-required on server `7d5d944b`: revocation revision race, durable signup protection and registration-bound timezone validity. Accepted subsets carry; no independent review pass is inferred here. #1217's `ageSignalPending` / `timeZoneRecorded` fields remain follow-up client integration notes.
- Server #1224 now publishes 901/905 signup gates, 057 app-version, held-text and birthday-lock shapes. The next coherent client chunk can use them as fixtures, including 902's documented `409 birthday_locked` completion receipt. They were not implemented in this upload-recovery turn.
- The six legal bindings requested at #1222 still need refresh at this client head. #1224 says the older #1215 two-file request is applied on the server branch; that branch is not merged here, and the four newer birthday files remain distinct.
- Owner #1221 reports Round 1 release `662e3cf2f48468b657189c424bf9c95a12ab5f41` live. This is separate from Round 2. No `deploy-verified` input was provided for this task, so no phone build/install or benign-upload proof is claimed. Round 1 retains the unchanged-client/no-rebuild rule once its release verification task is dispatched.
- 400 share-script/CSP origins, held-text implementation, iOS native bridge/provider setup, ordinary build and guarded A16 proof, independent reviews and final store evidence remain open as recorded in context.

**MAIN UI TOUCHED: none.** Existing Showcase recovery controls/notices changed; Main consumers, visual design, palettes, discussion projection and permissions remain unchanged.

**SWEEP-SOCIAL ledger delta: zero.** Own ledger/findings bytes unchanged; no phone access, owner-account mutation, production operation, deploy, environment or store action. **Skills used:** [Playwright](C:/Users/Joshua/.codex/skills/playwright/SKILL.md), CLI with local fixtures. No subagent.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at the containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-upload-status.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-upload-status/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
