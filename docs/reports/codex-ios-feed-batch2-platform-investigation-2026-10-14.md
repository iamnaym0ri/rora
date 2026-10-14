# Feed Batch 2 — iPhone platform investigation and Android handoff

Run13. Investigated installed baseline **R9 `fda3262a7a64dbc00c31d2a95097dd8f0ef8313e`**, frontend `4493a003a99c71e7daee9fca2c9f3501614e26f2`. iPhone's accepted installation receipt remains `478210cebbca30442d8f49a748cc949c91718daa`. No app replacement or phone access occurred in this run.

Android owns shared implementation. Read its newly published Batch2 ledger and partial Android tap-highlight report at `197964b4293293c2ad76adcd14c431fbd80a2cac`, branch `android/feed-repair-batch2`. The published ledger and owner's iPhone priorities define this investigation's scope; complete-source acceptance remains pending Android's full successor. The partial tap report is author evidence, not an independent full-client PASS.

## Concrete findings for Android

| Finding | Independent R9 evidence | Disposition |
| --- | --- | --- |
| IR-FB2-01 Friends return focus | Direct open/close restores focus; profile→Back→Close leaves BODY focused while the new opener exists.120px restoration still passes. Reproduces the installed R9 observation. | Reproducible shared app defect; request explicit live return target with stale/nested cleanup protection. |
| IR-FB2-02 Friends≤5 static lists | One and five rows each retain10px overflow; six rows scroll119px. Trailing row margin is excluded from the measured content height. | Shared layout correction; retain adaptive access and R9 restoration protections. |
| IR-FB2-03 Keyboard/detents | Real hook in mocked WebKit viewport keeps34px safe-area padding above the keyboard. Comments remain half height without expandable detent state. Nested Escape/focus cleanup passes. | Shared geometry/detent work; native viewport coordinates and actual keyboard remain an explicit final-device check. |
| IR-FB2-04 Search grip cleanup | Dedicated104×36 hit area; result scroll isolation passes. Cancellation leaves an inline animation override. Slow30px upward release stays open under the shared Search/Inbox threshold. | Shared gesture cleanup/sensitivity input; no trusted finger claim. |
| IR-FB2-05 Native presentation | Three relevant local FontFaces load. Reader omits an explicitly supplied Verse avatar; author11px/body15px. Existing compiled title-font adapter is available. | Renderer/title wiring correction; server owns missing/redacted persona projection decisions. |
| IR-FB2-06 Pending/retry | Muted pending16px Sora changes to acknowledged15px Spectral; retry controls are outside the row. Synthetic IME protection, status-first same-ID/exact-payload retry, single acknowledgment and newer draft retention pass. | Preserve these contracts through inline retry/Cancel redesign. Abort is not server cancellation. |
| IR-FB2-07 Reader footer/X | Footer92px high with two rows/18px gap; action targets33px high; close SVG horizontal offset8.5px. | Shared footer/icon geometry correction with usable targets. |

Detailed causes, files, measured geometry, acceptance protections and coordination requests are in [android-handoff.md](codex-ios-feed-batch2-platform-investigation-2026-10-14-evidence/android-handoff.md). This is the owner/coordinator relay artifact for Android; no direct external message was sent.

## Verification and limits

Eight focused desired-outcome WebKit baseline tests: **one passed, seven failed**. All failures and assertions remain retained; they identify R9 gaps, not defects attributed to unpublished Batch2 code. The additional isolated native-comment IME/uncertain-retry test passed. Accepted unrelated Batch1/backend/R9 proof carries without a historical suite restart.

The local harness uses exact R9 source, Node22.23.3, Playwright1.58.2 and WebKit2248; all API mutations are isolated fixtures. Unmatched external/API traffic is blocked and WebSockets closed. No live social action, account switch, storage mutation on the owner phone, native signing change, migration or deployment occurred. No shared product files were edited. Browser/Vite processes finished; port4201 is released.

One initial harness startup failed because `node` was absent from its subprocess PATH. The retained startup log records it; the config now names the installed executable. The evidence directory was renamed from the initial October13 name to October14 after the first run to match the updated session date. Raw initial results preserve original paths; the relocation/trace manifest maps them to their current local locations. No assertion was weakened or failure overwritten.

Evidence is simulated/desktop WebKit except for explicitly carried earlier installed-iPhone observations. Browser tests do not certify WKWebView software-keyboard coordinate behavior, physical grip sensitivity, edge-Back arbitration, VoiceOver or all enlarged-text layouts. In particular, the earlier native keyboard screenshot and client rectangles use a different visible coordinate frame; `visualViewport.offsetTop` must not be blindly added twice. Exact-source final review and bounded installed verification remain required.

## Current versus next state

Installed iPhone remains exact R9/account28. Previous four-draft/zero-pending counts are historical until freshly inspected at the next authorized replacement boundary. Android's complete Batch2 C and the reviewed server combined R have not been supplied. No intermediate build was installed. The next review will target those exact identities and affected shared lifecycle consumers; safe in-place delivery remains under existing batch authority, without an owner micro-action checklist.

Shared implementation ownership stays with Android; no iOS-native patch was justified by this source/browser evidence. Website/Aesthetic is untouched. Verse activity ownership, missing native notification delivery/Overview integration and pagination findings remain deferred and are not relabelled as passing.

Owner report: `/Users/josh/Downloads/roraDev/rora-main refinement/codex-ios-feed-batch2-platform-investigation-2026-10-14.md`.

Repository report: `/Users/josh/Projects/rora-ios-feed-batch1-review/docs/reports/codex-ios-feed-batch2-platform-investigation-2026-10-14.md`.
