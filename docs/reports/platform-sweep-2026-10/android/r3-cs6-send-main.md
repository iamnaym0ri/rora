# CS-6 Main DM sender contract checkpoint

31 October 2026. PLATFORM-SWEEP r3, android-owner-input, execution `android-mvw1cd6m-7a33e`; owner input #1483 / `091a0c13-466d-4656-b072-783402520d64`.

This containing commit is **client-work**, based on `5a4006b9cd56dd0e0833a8e49d8e06b0f82f2880`. The Main DM subset of PS-SAFE-API-912 is implemented on source and isolated fixtures. The canonical finding and PS-3.26 remain **in progress**. This is not the complete CS client candidate.

## Inputs and scope

The start check read context first, confirmed HEAD and the twelve inherited untracked entries, fetched the Android/server branches, and consumed the inbox through #1484. The earlier work stopped at the CS6-PRESEND-1 request; none of this sender change was already implemented.

Exact contract: `cs6-send-2026-10-31.1`, server `7152d52edfce540787acc93c25252961d1aeeed8` (#1481), `docs/reports/platform-sweep-2026-10/server/contracts/cs6-send-contract.json`. The committed frontend fixture is byte-identical: SHA-256 `08e98dc0ebb45b92c20ec4d85dcd8862799c3279dd1dc295f0bf3ef9e1880e22`. No server-work tree was merged. Incorporated backend/shared/admin remain `1bc24f8a6314faf4b74c81ebaba1ac2b0a70f318`.

The owner deferred selection-time scanning until after release 2. CS6-PRESEND-1 now records that disposition. No pre-send route or selection-time request was added. Existing Main staging starts at Send. Existing Channel Hub early staging was not changed.

## Implemented

- Removed Main's timed C6 checking/review labels and disabled-media chip branch. A committed checking, awaiting_review or released message has the ordinary sent rendering. A legacy owner under_review_notice alone also has no scan label. Pending upload remains the existing optimistic sending style.
- Kept a bounded local preview cache for the sender while remote media is held: at most eight sends and 64 MiB of original file references. No bytes, object URLs or conversation snapshots enter durable storage. Account retirement/unmount, release and removal revoke previews; retries own separate object URLs. With no local preview, denied owner image/video reads keep their ordinary loading frame and no unavailable/review notice. Ordinary media outside this opt-in keeps its fallback behavior.
- An owner refused/removed projection hides body, attachments, reply preview, shared content and copy/reply/forward/edit actions. The removal uses “This message was removed.” A public `adult_policy_violation` removal gets the guidelines link; child-safety or unknown codes never reveal a reason or link. A removal update closes an open attachment viewer. The sender's delete action remains.
- Exact `400 invalid_media_bytes`, `definite:true`, `operation.state:not_committed` becomes the same generic removal without Retry. The immutable journal/text remains recoverable; its local display stays removed across reload. Other CS1 size/type refusals retain their existing safe copy and no-resend behavior. A malformed/uncertain receipt cannot acquire the removal classification.
- `admission.state:failed` takes precedence over an old visibility flag and says “Couldn't be sent”. Retry creates a **new** reliable send operation after a fresh owner/thread/failure read; Remove uses ordinary owned-message DELETE. After reload, attachment bytes must be explicitly reselected before preparing the replacement. New operation bytes are pinned by the existing staging hash/identity validation. The current composer remains separate.
- A stable replacement scope fences repeated taps and reloads. After the replacement is acknowledged, its receipt is durably saved before deleting the failed copy. A missing send reply is reconciled under the replacement's own operation. A failed DELETE leaves only removal cleanup available; it cannot cause another replacement. An acknowledged text-filter hold follows the existing text-review flow and also fences cleanup from re-sending. Account retirement during file selection prevents writes.
- Removal links and failure actions use readable inherited Main text and 48px targets. No additional Main styling changed.

MAIN UI TOUCHED: approved CS6 Main DM sender rendering, held media loading frames, moderation-removal wording/link and failed-send Retry/Remove controls. CSS is scoped to these status controls. The opt-in ProtectedImage/ProtectedVideo prop currently has Main consumers only.

## Verification

**I — source and Node fixtures:** 54/54 tests pass across admissionRetry, mediaAdmissionClient, reliableSendPolicy, cs1ReliableRefusal and mainAttachmentActions. Coverage includes exact contract projections, malformed/private reasons, durable replacement receipt conflict, persistence failure, account retirement, strict L1 classification, reload display, immutable transport identity, lost receipt recovery, file reselect and CS1 boundaries. Existing C6 sender-label assertions were replaced by the owner's new contract; no unrelated test was retired.

**C — isolated actual-component Chromium fixtures:** 194 assertions pass using the real MessagesSection, journal and queue, HTTP/SDK doubles, synthetic accounts 999/998 and a generated 8px blue PNG. Widths 1280 and 412. Zero runtime errors, external requests or real API requests. Covers:

- optimistic upload before response; one original immutable operation; later draft untouched;
- ordinary committed hold rendering and local preview, bare owner-read failure as a loading frame;
- L1 generic removal/reload without Retry, L2 removal/link, child-safety generic removal;
- terminal failure Retry from retained local bytes and explicitly reselected bytes;
- new operation identity, delayed/lost replacement receipt, no deletion before receipt;
- failed cleanup, reload without another POST, manual cleanup;
- replacement accepted into the existing text-hold flow;
- late file selection after account retirement and 48px retry target.

The fixture intercepts only the native picker-opening gesture in a localhost DEV page; generated files exercise the actual onchange handler. It does not certify a physical file picker. Earlier harness failures were selector assumptions, a CLI-native-picker interruption and a missing fixture delivery cursor; corrected locally, with no production request. Timings in browser.json measure local automation only, not scanning or recipient latency.

Twelve changed JavaScript/JSX fixture/product files pass focused ESLint. Diff checks pass. Three screenshots were inspected; an initially collapsed loading frame and default blue guidelines link were corrected, then the full relevant browser pass was rerun. Evidence: `evidence/cs6-send/{browser.json,node.txt,verification.json,source-map.json,loading.png,removal.png,cleanup.png}`.

Owned browser `sweepcs6send` and Vite4256 were stopped. No build, install, phone interaction, social action, migration, environment change or production action occurred. `check_go` build/install gates were not exercised because none was attempted. Skills used: **playwright**. No sub-agents.

## Remaining and limits

- **Next client-work:** migrate remaining Verse/Look Into, Channel Hub and post-author consumers to this same contract; inventory conflicting CP sender scan labels against their published contracts. Their older projection and recovery code was not certified by this Main fixture pass.
- Consume the grooming-reason contract once published. It was not available in the dispatch/initial inbox; no code guessed the proposed reason.
- Main retry currently revalidates against the newest 200 thread messages. It safely refuses a retry outside that fresh window. Add a bounded history-targeted revalidation in the continuing client work before the full candidate.
- G1/G2 remain fixture contracts here; no live backend behavior, recipient visibility, delivery ordering, true pick-to-recipient latency, native media playback or physical parity is claimed.
- Complete remaining clients, incorporate the final CS server-source once, then run the guarded ordinary build on the exact lockfile and publish one combined R3C+CS+719 client-source. Independent server review, iPhone parity and both-phone proof remain outstanding.
- BOUND FILES FINAL: **no**. Thirteen cumulative required hashes are unchanged; 342/349 current bindings match. The seven inherited mismatches remain in legal-binding-request.json. No new bound-file edit, no intermediate refresh. Server folds the latest request at the final CS source under directive243. The isolated interim renderer `c37dee83c176ed08e030405e1a8b5117cf67bf8a` remains its separate web-only exception.

All twelve inherited untracked entries are preserved. Frontend lock SHA-256 `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e` is unchanged; all three Vercel guards remain false and activationAllowed remains false. Android's 23 finding rows and the social ledger are unchanged; no duplicate canonical912 finding was added.

Implemented: Main subset on source/fixtures. Independently reviewed: no new verdict. Installed and observed: none this turn. Owner accepted: no claim. Unverified: remaining consumers, review, release and physical proof above. No owner action is needed to continue.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/r3-cs6-send-main.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/cs6-send/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
