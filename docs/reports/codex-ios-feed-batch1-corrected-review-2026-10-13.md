# Feed Batch 1 — corrected client and scoped native-comment review

**Client disposition: changes requested for IR-FB1-04, an independently confirmed Friends return race. IR-FB1-01, IR-FB1-02 and IR-FB1-03 pass on corrected C.** The scoped native-comment backend implementation review finds no blocking defect in the inspected proposal; its production authorization and live rollout receipt remain outstanding. Both phones remain R7.

## Exact reviewed sources

| Identity | Verified value |
| --- | --- |
| Complete corrected C | `6f92e43e3b5f703d8e726baa83a579eb84454ae2` |
| Frontend tree | `9c9689710c1edf2d2449b132795d74adc63ee2ba` |
| Root tree | `4b87fd33650c21198a7359f31d8b73c90ef20911` |
| Later Android documentation receipt | `352571bdb4ee17dc183732a1d93d322a5a0ae9fd` |
| Final server B | `ad5159af8b7157ff8a38319a364ca6b833403191` |
| Backend tree | `c465ff15d117db7ffdea2b479044f6c2019c3a27` |

All 48 changed blobs from C6587ccc7 were verified, and the full root/frontend trees and original commit bytes reconstructed exactly. `/Users/josh/Projects/rora-ios-feed1-c6f92` is detached at actual C and has clean tracked source. The later receipt changes only two documentation files; its corrected source IDs supersede the historical `publication.md` inside C. The Feed source binding in `shared/legal/release.json` matches. No runtime, CSS, native or backend implementation was authored by iMac.

## Corrected findings and affected consumers

| Finding | Independent disposition |
| --- | --- |
| IR-FB1-01 | **Fixed in proposed source.** Original held like-read/later save-acknowledgment regression passes in WebKit. Action-specific versions and validated projections protect unrelated acknowledged state and uncertainty. Concurrent save/like/two-comment ordering and no-blind-toggle probes also pass. |
| IR-FB1-02 | **Fixed in proposed source.** Original Reader-comments Escape regression passes. Nested comments and Share retain preview/focus through Escape and repeated Back during exit; comments retain the draft. Share X, outside click and downward mouse-pointer handle independently preserve the preview and restore focus. Final inert/body-lock cleanup passes. |
| IR-FB1-03 | **Fixed in proposed source.** Original Inbox isolation regression passes. The actual component lifecycle probe confirms named modal semantics, focus after visible entry, live scrim, isolation through exit, interrupted close/reopen, opener restoration, preservation of existing inert state and clean unmount while open/exiting. Desktop remains non-modal. |

All three original desired assertions were retained. Eleven focused client Node checks pass, including the four new action-reconciliation cases. Shared focus-hook/BottomSheet/Drawer consumers were traced: layers supplying Escape consume it; covered inert layers defer; no-Escape-hook consumers retain their own handler. Busy/non-dismissible callbacks remain their owners' decision. Physical hardware Back is not claimed by a browser call to the shared Back stack.

The affected comments reduced-motion/keyboard-offset/focus-cleanup check and Share clipboard truthfulness/focus check pass again. This is desktop WebKit with mocked application traffic, not physical keyboard, WKWebView finger or OS clipboard/share proof. Android's exact-source build and four existing lint errors remain carried evidence.

## IR-FB1-04 — P2: Friends Back can consume restoration on a detached list

Scope: F2 profile Back must restore the open Friends overlay and list position. Android retains implementation ownership.

Source: `rora-frontend/src/main/sections/FeedSection.jsx:1451`–1466, especially the unconditional `friendsScrollRestored.current = true` at 1460. The open/save/restore region is byte-identical between the previous and corrected client, so this is a newly discovered remaining Batch 1 defect, not evidence that the correction introduced it. Also inspect the shared overlay portal's root lifetime at `rora-frontend/src/main/mobile/MobileOverlayPrimitives.jsx:16`–24 when resolving the related detached-container lifecycle.

Independent WebKit observation:

1. Open ten Friends, set scroll to 120, open a profile and navigate real route Back.
2. A diagnostic captured click/saved snapshot **120**, followed by return **0** despite the final list having height535/scrollHeight1090.
3. A bounded repeat captured click/snapshot **219**, then the application's restore assignment attempted `scrollTop=219` on a node with **isConnected:false, clientHeight:0, scrollHeight:0**. The actual value remained0. Its ancestor shell was detached. The restored live sheet still ended at0.
4. The restore flag is consumed immediately after the assignment, so later layout/observer work does not retry that saved position. A successful timing path retains120; this is intermittent.

This does not rely only on diagnostic instrumentation: repeating the **uninstrumented**, entry-settled Friends case three times produced two passes and one failure, expected120/actual0. The original assertions, five-row measurement and explicit-close/reload checks were not weakened. Evidence: `friends-bounded-repeat.txt/json`, `modal-friends-final.txt/json`, and the compact `friends-observations.json` with connection/layout observations. The exact desired failure remains in `review.spec.ts`.

Android's documented entry-animation wait is a reasonable harness correction: the unadjusted click can scroll the entering list after its initial measurement (120 to219 here). Waiting before measuring avoids conflating that automation movement with restoration. **It does not resolve the separate detached-list return race**: the settled case itself fails at120→0. A single passing settled run cannot close F2.

Requested correction: bind restoration to the current attached, measurable sheet/list and mark it complete only once the saved position can be applied. Preserve the saved position across portal/ref/layout transitions and cancel stale restoration on explicit dismissal/session change. Verify modal focus/isolation also bind to the live returned sheet. Recheck the retained failing settled journey and bounded detached-list observation, then the adjacent modal ownership checks only if that shared lifecycle changes. Do not replace the expected position with the observed reset or add a test-only delay that hides it.

## Separate backend implementation disposition

The adjacent [native-comment implementation review](codex-ios-feed-batch1-corrected-review-2026-10-13-evidence/native-comment-implementation-review.md) records a scoped independent review of final B's actual routes, runtime callers, operation adapter, fingerprint/recovery authority, generic/native boundary, SQL transaction/permissions and rollout/rollback assumptions. This extends the preceding compatibility-only reconciliation.

Independent execution: **44/44** native-operation/generic-boundary service tests, plus **19/19** disposable native-operation PostgreSQL checks. Both recipes demonstrate duplicate prevention, exact account/persona binding, root/reply counters, receipt-failure rollback, service-role execution/read, denied client-role execution, unchanged existing table ACL/RLS and rollback retention. The server authored these tests; iMac inspected and reran them at exact B. SQL forward/rollback blob IDs are recorded in the separate review.

Backend source is acceptable within that reviewed scope. Production/catalog/PostgREST integration remains an explicit gap: the disposable engine here is PostgreSQL18.4 with a minimal fixture, not the recorded Supabase17.6 live catalog. No live-runtime identity or deployment receipt was obtained. Operator authorization must name the immutable scope; installation depends on successful function/API rollout and actual runtime verification. The prior 14/14 Saved result at the same B carries forward. No full-backend or notification-parity certificate is implied.

## Evidence, limits and handoff

Evidence is in `codex-ios-feed-batch1-corrected-review-2026-10-13-evidence/`. `verification.json` distinguishes every run and result. The three original regressions pass3/3; adjacent action/modal checks pass as described; Friends remains intermittent and open. All 21 original report/evidence files remain unchanged. Unaffected Search, composition, accepted-row/draft and typed native-recovery proof carries from publication `519836cc943964c0804a4860855202d79019fe12`. The earlier passing Friends observation is retained historically but no longer closes current F2 coverage.

Two reviewer harness issues are retained separately: a test-module file lookup failed before collection, then an out-of-tree Inbox fixture hit Vite's serving allowlist. Only test paths/allowlist were corrected, after which Inbox passed. These are distinct from the recorded product restoration failure. Android adjacent probes were copied and independently replayed in WebKit; iMac authored the original three regressions, the additional Share-dismissal check and the assertion-bearing Friends diagnostics. No failing assertion was changed to an expected-bug pass.

No broad historical suite, live send/call, destructive inbox action, production fault, phone polling, build/install or deployment occurred. Local browser/server and disposable PostgreSQL processes stopped. No diagnostic was installed on either phone. Both remain accepted R7 R `6da463d5717148160dd05c243ae3f38c6b3d2b39`, C `b4ebb0e42bbcc9f11955b65dedf21989d805a4e6`; iPhone account28 / Android account30. Fresh account/session/draft/pending-state preservation is still required at the eventual replacement boundary. Website W, protected media/recovery proof and excluded Android logs remain untouched.

Coordinator: send IR-FB1-04 to Android for the bounded shared correction. Carry the three accepted fixes and this separate backend disposition. After the Friends correction's exact-source review, server may assemble one matching combined R. Owner-authorized production rollout and its successful receipt remain installation dependencies. **No owner testing or retry is needed now.**

This run is published on `ios/feed-batch1-review` and copied into `/Users/josh/Downloads/roraDev/rora-main refinement/`; its adjacent publication receipt binds the exact review commit/tree and owner-copy hashes.
