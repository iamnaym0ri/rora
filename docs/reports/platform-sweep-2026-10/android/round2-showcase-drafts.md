# Round 2: Showcase draft discard and upload preservation

PLATFORM-SWEEP revision 2, android-fix-continue, execution `android-mvtzezvn-yc9xc`. Base: `7784376ad48a7d577685c3c618eeaa225a6c3db4`, own client-work #1208. Exact remote fetched; all four supplied artifact hashes match. This report belongs to its containing client-work commit. The original 12 untracked entries are retained.

## Result and disposition

**PS-FUNC-IOS-717 stays open P1, partially implemented.** The shared client now has explicit, confirmed draft discard and preserves an image operation before dispatch. Lost upload/discard responses cannot silently rotate the upload identity, discard the recovery record or trigger a blind resend. This closes the client preservation and safe-discard subsets. It does **not** resolve the iPhone's original upload, provide a server status endpoint, or certify physical publishing/cleanup.

Canonical finding 717 stays in the iMac's register; no duplicate Android finding is created. Its pinned criterion is PLATFORM-SWEEP Part 2 §6 B media upload/publish and resilience, 2026-10-28, with the owner's 2026-10-29 scope. Android's 23 findings and all prior states remain unchanged (9 open, 12 fixed-unverified, 1 verified, 1 deferred).

## Implementation

- `ShowcaseComposer.jsx` adds **Discard draft**, an existing Showcase confirmation dialog with Keep draft initially focused, and a Rora success notice after durable local removal. Close remains keep-draft navigation. An unresolved work save cannot be discarded.
- `showcaseDraftRecovery.js` writes the upload ID and file metadata into the existing account/Verse/work-scoped recovery store, flushes before POST and keeps pending operations as non-expiring mutation records. No image bytes, credentials or signed URLs enter the journal. Known staged receipts are retained as mutations too, so draft eviction cannot forget server resources.
- New selected-but-unsent files carry `uploadState: selected`. Older rows with a filename and no staged receipt cannot establish whether a POST occurred; opening them conservatively promotes them to mutation records. This does not recover a legacy row that has already expired before being opened. Unknown rows cannot select a replacement, publish or discard. Text remains editable while an upload is uncertain, but the upload coordinate stays fixed.
- An upload response arriving after the editor closes writes only its receipt into the latest matching draft and preserves newer text. It never starts a work POST after unmount. **Check image** reads the local recovery record and can recover that late receipt; the user then explicitly publishes. This control does not call a server status API or claim a lost response was reconciled remotely.
- Removing a known staged resource first durably records the intent, calls the existing authorized DELETE once, and requires its explicit `discarded: true` response. Local removal uses `removeAndFlush`. An ambiguous DELETE keeps the draft, original resource and pending intent. A confirmed response followed by a failed local flush can finish local removal without another DELETE. `cleanupStatus` is retained; acknowledgement is not a claim that background physical deletion completed.
- Image replacement also waits for the old staged image's discard acknowledgement before rotating the upload ID. The prior fire-and-forget DELETE and swallowed error are removed from `useShowcaseRuntime.js`. Existing POST/DELETE paths and body shapes are unchanged. No new HTTP contract, backend, iOS, legal or Main code is authored.

## Evidence

**C/source and I/isolated fixtures:** `evidence/round2-showcase-drafts/verification.json`, `unit-tests.txt`, `browser-run.txt`, the reproducible `browser-check.js`, and three screenshots.

- Node: 24/24 tests (11 new recovery boundaries plus 13 existing Showcase operation checks). Covers durable intent before send, storage failure, missing/malformed/lost replies, no second mutation, immutable identity, account and coordinate changes, late response/newer text, unrelated row preservation, safe discard, replacement ordering and acknowledged-delete/local-flush recovery.
- Isolated Chromium: 23 checks on the actual composer/dialog/durable hook at 390px and 320px. Close/reopen, initial confirmation focus, programmatic dismiss-stack Back, confirmed local discard, legacy state, lost upload/reload, lost discard/reload, staged discard, late upload after leaving, explicit subsequent publish, unresolved work-save protection and staged replacement pass. Delayed local removal locks the persisted row; a replacement completed after navigation restores its new upload coordinate without another mutation. No horizontal overflow at 320px. Screenshots inspected. Programmatic Back and desktop browser interaction do not certify native Back or touch.
- The browser server blocks `/rora`, `/api` and `/verses` proxy routes; all actions use local fixture callbacks and non-owner account 999. Browser external requests are denied. No real API/social action. Initial harness mount lacked BrowserRouter, causing NativeFileInput to reject it; the fixture was corrected and reloaded before the passing run. The HMR duplicate-root notice belongs to that harness correction; the final case runs had no application error.
- Focused ESLint: 0 errors/warnings. `git diff --check` passes. Legal artifact integrity passes, no changed bound files, `activationAllowed=false`. All three Vercel deployment guards remain false.
- The fixture entry is only under `tests/fixtures`, not imported by the application. No ordinary artifact was built in this turn, so absence from the eventual release artifact must still be verified there. No build gate was bypassed. The inherited freeze baseline dependency is addressed by server-work `d188eea6` (#1204), but that unpublished-as-source work was not merged here.

**P2/both phones:** none this turn. **I/installed:** no new build/install/observation. **D/database:** none. **O:** authorized fix scope only; no owner acceptance inferred.

## Remaining contract and release work

Server needs to publish an authoritative, read-only Showcase image reconciliation contract keyed by the existing account + Verse + upload ID, and a staged-resource removal status contract. It must distinguish a confirmed staged resource from bound/committed work, an in-progress/held/unreadable outcome and a definitive absence or completed removal. A generic 404/failed read must never authorize a new upload or erase an uncertain record. Please specify expiry, byte-identity/reselection rules, retained receipts and when same-key retry or retirement is safe. No endpoint or wire fields have been guessed in this client.

The exact original iPhone coordinate remains `ca58256e-0edb-4d0f-9c3c-009accc9efe6`, account 28, Verse 215, draft `draft:showcase:1:215:new`. Outcome UNKNOWN. Server owns its reconciliation; iMac owns the actual device cleanup after that result and a reviewed combined client. Nothing in this turn deletes that row, changes its file or sends the upload again. Pending DELETE reconciliation also remains unavailable; this source holds its intent rather than guessing a successful discard. A pre-dispatch storage/owner failure can conservatively leave a pending record even when no POST was sent; the same status-first reconciliation is needed to release it.

The combined context updates were read, including latest iMac #1209 on server `65d3093d`: accepted 011/010/002 corrections and Play 0.0.4 mapping carry, but 031 sticky protection/order/install associations/signup durability and 903 zone refresh still need correction. No newer backend is merged or treated as live. Native 701 review #1167 carries. Round 1 remains separate R `662e3cf2`; no backend-live/deploy-verified input or benign phone upload was consumed here.

Other dependencies carry: 400 server external-share-script integration and actual allowed-origin verification; incorporation of the server freeze refresh; 011 held-receipt semantics; age/state/country/update contracts; O-15 Apple provider/native proof; ordinary build, A16 preservation/guarded dev install and touch checks; independent client-contract/client-parity; final combined release, both-phone proof and store artifacts. Next client work should consume the next corrected server-source and complete those integrations, including 717's status contract. These are progress dependencies, not a new owner permission request.

## Preservation and handoff

MAIN UI TOUCHED: none. Only existing Showcase controls and operation handling changed; its styling and palette are inherited unchanged. Main consumers, discussion APIs and content projections are untouched.

SWEEP-SOCIAL ledger delta: 0; ledger bytes match the base. No phone access, account/session/draft mutation, production read/write, deploy, environment or store action. Prior A16 account 30/s2-ux2r preservation receipt carries without a fresh-device claim. Own Chromium session and local 4195 fixture server are closed at handoff. Skills used: Playwright CLI. No design-kit use, new visual assets or security review claimed.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at this containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/round2-showcase-drafts.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/round2-showcase-drafts/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
