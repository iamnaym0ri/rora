# CS6 committed Look Into sender projections

31 October 2026. PLATFORM-SWEEP r3, android-fix-continue, execution `android-mvw2qqwa-4uzzi`, input #1491 / `771d3d2d-972b-41f1-a528-d4d7a6f5cf73`.

This containing commit is **client-work**, based on `fc15e432ef3a4b256c247b278535d107ccebb3ff`. It implements the committed normal/held/removal display in Main Look Into's Verse DM and Channel Hub conversations. This subset of PS-SAFE-API-912 is proposed **fixed-unverified on source and fixtures**. The canonical finding and PS-3.26 stay **in progress**. The complete CS6 client and release candidate are not ready.

## Inputs and contract

The start check read context first, confirmed the branch and twelve inherited untracked entries, fetched the exact Android/server refs and verified all three #1491 artifact hashes. The prior checkpoint completed Main older-history retry and staged native L1 removal; it did not cover the committed Look Into projections changed here. Group updates were read together, without waiting or polling for new work.

Fixture `platform-sweep-cs6-send-contract.json` now matches **cs6-send-2026-10-31.3** byte for byte, server `640a1a0f1940807e41cde636599340449eb86043` (#1489), SHA-256 `f410cdff38199e97111e440674218b0d1306158e12cf8f3f603b312de998609c`. Its `_moderation` examples are identical to the previously consumed `.1` examples. G1 owner access and G2 failed state are server-source facts for release 2, not a live claim. Backend/shared/admin remain at the incorporated `1bc24f8a6314faf4b74c81ebaba1ac2b0a70f318`; no server-work was merged.

Acceptance is the owner's 31 October CS6 decision and that pinned contract; canonical criteria and severity carry. No new finding. Selection-time scanning and rolling re-scan are deferred until after release 2 per the owner's decision; neither is built here.

## Implemented

- `toLookIntoMessage` and `normalizeChannelConversation` preserve the server's `_moderation` owner projection. Previously both dropped it, preventing the UI from responding to a later refusal. Ordinary identities, timestamps, cursors and attachment normalization stay unchanged.
- Committed checking/awaiting-review messages retain their ordinary content and actions with no scan label, pending colour or delivery status. Owner image/video URLs use the existing loading fallback; an ID-only channel image whose authorized access request is unavailable retains a normal image frame and an explicit read retry. No new network authority, URL substitution or polling loop was added.
- Refused/removed messages use the existing generic removal display. They render no body, media, reply preview, edit form or copy/save/reply/delete control. Only the public `adult_policy_violation` reason adds the community-guidelines link. A private or unknown reason never renders. Work-discussion rendering and text-review flows retain their separate contracts.
- A later removal closes an already-open image viewer, including native channel blob previews. The owner image viewer carries the message identity and tracks refreshed moderation state. Existing source/attachment lifecycle owns blob revocation.
- Replies to an owner's removed message and an already-selected composer reply show the generic removal text rather than quoting the old content. The saved draft, reply identity and newer composer text remain intact. A removed row cannot start another reply.

**MAIN UI TOUCHED:** approved CS6 Look Into DM/channel sender rendering, ordinary held-media loading frames, removal wording/link, image-viewer closure and reply-preview suppression. No Main navigation, theme or unrelated controls changed.

## Verification

**I — source/Node:** 29/29 focused tests pass in `mediaAdmissionClient`, `nativeAttachmentActions` and `heldLookIntoMessage`. They cover the exact `.3` examples, generic/public removal distinction, status-first recovery, preserved operation identity and separate text-review authority. Eight product/test JS/JSX files pass ESLint; diff checks pass.

**C — actual-component Chromium:** 148 assertions at widths 1280 and 412 on the real MessagesSection and LookIntoNativeConversation, with exact contract examples and HTTP/SDK doubles. Normal, held, released, public refusal, child-safety-generic refusal and deliberately malformed private reason are exercised. Polling transitions a held row to refused while its image viewer and composer reply are open. The viewer closes, controls/media disappear, no removed text remains in the reply preview, and the newer draft stays. No send operation is created. Zero runtime errors, external requests or real API requests. Read-mark and usage-heartbeat hooks are mocked; these are not live read-only observations.

Two phone-width screenshots were inspected. The initial fixture run needed the actual channel label and the phone's existing row-selection/target-selection steps; no forced click or product workaround was used. The fixture assertion also distinguishes the existing mocked usage heartbeat from content mutations. A temporary text-encoding mistake in the test version update caused one Node assertion failure; the file was restored from HEAD bytes with only its version changed, and the full focused Node set passed.

The focused current-source text-review regression passes **76 assertions**, with zero runtime/external/real-API errors, and is recorded in `evidence/cs6-lookinto/verification.json`. The first attempt used the wrong dev-server configuration for its historical negative control; that failure did not test current product behavior. Launching its separate baseline server was then rejected by automatic approval review with **"blocked by policy"**, before a process was created. The current-source regression uses the existing localhost server; the three unchanged historical negative controls carry from prior evidence. No permission or owner action is needed for this fallback.

**P2/D/O:** no physical phone, installation, live delivery or owner-acceptance evidence this turn. Desktop Chromium does not certify native gestures, picker behavior or WebView byte loading.

## Remaining work and preservation

- **Next:** terminal `admission.failed` recovery for committed Look Into/Verse/Hub messages: fresh status, new reliable operation, retained/reselected bytes, durable replacement receipt before the ordinary failed-copy delete, reload and account/conversation fences. This commit preserves that projection but does not implement those controls. Main's completed recovery proof carries.
- The in-Verse phone/desktop DM/room renderers, native Switchboard and post-author consumers remain. Respect `.3`'s exception for posts quarantined by a worker/person. Inventory Command Panel notices against their own contracts; do not replace text-review or moderator workflows as though they were sender scan states.
- The grooming reason is owner-authorized but no published reasons contract was supplied in this dispatch; no enum guessed. Final CS server-source incorporation once, guarded ordinary build on the exact lockfile, one R3C+CS+719 client-source, independent reviews and both-phone/live verification remain.
- **BOUND FILES FINAL: no.** No bound file changed. Thirteen cumulative required hashes remain unchanged; the same seven mismatches remain, 342/349 match. The cumulative request is current. Server folds it only at the final CS source under directive243, with the isolated interim renderer exception unchanged.

No build, install, phone or SWEEP-SOCIAL action; ledger delta zero. No production action, environment change, migration, deploy, store action or other-worktree edit. All twelve inherited untracked entries are preserved. Lock SHA-256 `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`, activationAllowed=false and all three Vercel deployment guards remain unchanged. Owned browser/server cleanup is recorded in verification.json. Skills used: **playwright**. No sub-agents.

Implemented: the normal/held/removal subset above, source/fixtures only. Independently reviewed: no new verdict. Installed/observed: none. Owner accepted: no claim. Outstanding work blocks the combined candidate, not the next client-work turn.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-cs6-lookinto.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs6-lookinto/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
