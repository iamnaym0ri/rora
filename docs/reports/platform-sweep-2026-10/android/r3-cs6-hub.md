# CS-6: native Channel Hub committed media

Phase 3, PLATFORM-SWEEP r3. Task `android-fix-continue`, execution `android-mvw48zqo-nhno1`, causation `399068cf-152c-4429-8a1b-7b6c6fe230eb`. Base `66510223af0a95aa0c5e0e5562e8bea1c0e83aaf` (#1504). The containing commit is CLIENT-WORK, not the combined client-source candidate.

## Result

PS-SAFE-API-912 / PS-3.26 remains **in progress**. Its native Channel Hub committed normal/held/removal display subset is **fixed-unverified**, supported by source and local fixtures. Criterion: owner's CS-6 item-2 decision of 31 October 2026, `cs6-send-2026-10-31.3`; verification baseline ASVS 5.0.0 L2 and WCAG 2.2 AA. Canonical 912 remains in the coordinator's register. Android's 23 findings are unchanged.

The native Hub stage adapter discarded moderation metadata even after the shared chat runtime retained it. The adapter now derives only safe owner-display booleans from the existing helper. A removed own message drops its text, attachments and reply content before reaching the presentation; private provider/reason strings never enter the stage. The existing tombstone display adds the guidelines link only for public L2 removals. Loaded quotes and the active composer's reply use one safe snippet derivation, retaining the reply ID and newer composer draft.

The canonical attachment loader now retains a content-free `notReady` hint for a 404. Only an own message whose admitted state is checking/awaiting review uses that hint to keep a neutral image frame. A 403 or ordinary missing image keeps the existing unavailable treatment. There is no scanner label or new polling loop. When the owner projection changes from held to released, an unavailable image gets one normal access retry. These reads still use the existing credentialed access/byte endpoints and sanctioned UUID descriptors; no raw URL, object key or hash enters the stage.

Removing an attachment unmounts its view, revokes its local preview, aborts a pending access request, and ignores a late receipt. This also covers file-open requests. It cannot close a separate browser tab already handed to the browser; subsequent byte authorization remains server-owned. An edit layer is active only while its message remains visible. No composer send, retry, payload or permission rule changed.

## Source and tests

Product files:

- `rora-frontend/src/blocks/features/channel-hub/runtime/stageAdapter.js`: safe owner projection, removal stripping, shared reply snippet.
- `rora-frontend/src/blocks/features/channel-hub/runtime/SwitchboardRuntime.jsx`: active reply uses the same snippet function.
- `rora-frontend/src/blocks/features/channel-hub/switchboard/SwitchboardMessageList.jsx`: tombstones, public L2 link, bounded held-image loading, release read, disposal.
- `rora-frontend/src/blocks/features/channel-hub/runtime/send/attachmentAccessController.js`: content-free missing-image hint, cancellation and late-receipt guard, preview revocation.
- `rora-frontend/src/blocks/features/channel-hub/runtime/send/useAttachmentAccess.js`: retain only byte-response HTTP status for the controller's missing-object decision.

Evidence is in `evidence/cs6-hub/verification.json`, with exact source and artifact hashes.

- **P2/source:** Read context first. Fetched the exact own input and verified all three supplied artifact hashes. No new group updates or server merge. The already-incorporated `42359007` source and source-only migrations remain untouched. The contract fixture hash is `f410cdff38199e97111e440674218b0d1306158e12cf8f3f603b312de998609c`.
- **I/C:** 91 actual-component Chromium assertions at 412 and 1280 widths. Uses the real stage adapter, SwitchboardStage, message list, attachment transport/controller/hook, and reliable composer. Synthetic account 999/personas 998 and 997; generated rectangle/circle image only. Verifies normal content/actions, held404 loading geometry, no scanner/private reason copy, ordinary404/held403 errors, generic removal, public L2 link, no preview-request loop on refresh, active/loaded reply scrubbing, preserved newer composer/reply ID, preview revocation, and exactly one read on release. Zero runtime errors, external requests or real API requests. Both screenshots inspected.
- **C:** New `cs6StageMedia.test.mjs`: 11/11. Six existing contract files: 60/60 checks (stage attachments 7, replies 4, runtime controller 21, attachment controller 6, attachment transport 6, isolation 16). Node's outer harness reports 17/17 with no failures. Covered missing/denied distinctions, removal stripping, private reason suppression, descriptor authority, abort/late receipt, independent replacement access and revoked/late blobs.
- **C:** Nine-file ESLint passed with no warnings/errors; diff whitespace check passed. All 349 legal bindings match, including all 13 cumulative request hashes. No bound file changed; `activationAllowed=false`, three Vercel deployment guards false. **BOUND FILES FINAL: no**. No intermediate refresh requested.
- **Build/cleanup:** Relay `check_go(android-build)` allowed fixture serving. Automatic approval review rejected the combined background launch with `blocked by policy`; a controlled foreground fixture process was used successfully. Browser closed and owned fixture stopped; no listener on 4241 remains. The ordinary build was not repeated while `CS-INC-FREEZE` is unresolved. No build guard bypass or release artifact.

The first browser run exposed fixture mount ordering: its synchronous stage mounted before the attachment hook was ready. The fixture now waits for hook readiness, matching the runtime's asynchronously loaded stage. No product readiness rule was changed or claimed tested by that setup. A CLI invocation exceeded Windows' command length; the successful run uses the CLI's file input. Neither attempt is counted as passing evidence.

## Remaining work

1. Main/Verse post-author consumers remain open. Native Hub normal/held/removal now joins the completed Main, Look Into and Verse phone/legacy desktop subsets. Terminal `failed` recovery remains open for Look Into/Verse/Hub until the server's #1500 R4 correction resolves its interaction with a separate text hold.
2. CP inventory found sender scan labels in `commandPanelDesignPending.js`, `commandPanelDesignSection.jsx` (slot lists, notices and checking/review paragraphs), and `commandPanelResourcesSection.jsx:171`. Reconcile their slot/resource contracts in the next chunk; do not relabel a separate human moderation decision as scanner completion. No CP change in this turn.
3. Server returns one narrow source with #1500 R1-R4, `CS-INC-FREEZE`, and `CS-GROOMING-VERSE-LOCAL` restricted routing. Incorporate it once, finish consumers, run the ordinary guarded build on the exact lockfile, and publish one R3C + CS + 719 + grooming client-source delta from `3eef61b3`. Do not merge `42359007` again or publish a candidate with known red checks.
4. Full independent review, physical parity and live verification are outstanding. Scan-on-attach and rolling re-scan remain deferred until after release 2. No new owner action needed for this chunk.

MAIN UI TOUCHED: none. SWEEP-SOCIAL ledger delta: 0. No phone access/install, calls, reports, account mutations, backend edits, migration applications, environment changes or deployments. Skills used: Playwright, CLI local fixture interaction and screenshot inspection. No subagents.

CONTEXT FILE: `docs/reports/platform-sweep-2026-10/android/context.md` at the containing commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-cs6-hub.md

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs6-hub/verification.json
