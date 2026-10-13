# Feed Batch 1 — Friends successor independent review

**IR-FB1-04's source correction and required WebKit regressions pass. Scoped client clearance for server assembly is issued with the additional session-probe limitation below.** Carry accepted IR-FB1-01/02/03 and the scoped backend implementation review. Both installed phones remain R7. No owner retry is needed now.

## Exact source

| Identity | Verified value |
| --- | --- |
| Complete successor C | `3e4fb601cef7b55cd6be137a24e5f5ecf870a325` |
| Frontend tree | `0dd4646e7d51d75fcaa22e845b24425600a2c92c` |
| Root tree | `e4091025a347cc642be2f7a6eb6f2b7643c175d2` |
| Branch | `android/feed-repair-batch1` |
| Final server B, carried | `ad5159af8b7157ff8a38319a364ca6b833403191` |
| Accepted preceding review | `195c68f0a1dbecc545cbfe2a23f94eb04e3aa20a` |

Verified all31 changed blobs relative to C6f92e43e, reconstructed the exact original commit bytes and full trees, and checked clean tracked source in `/Users/josh/Projects/rora-ios-feed1-c3e4`. Parent352571bd is the earlier documentation receipt. The historical publication.md inside this successor still describes C6f92; it does not override the actual Git identities above. The Feed SHA-256 binding in shared/legal/release.json matches. Source receipt: adjacent `source.json`.

Only five frontend runtime/test files and the Feed source binding change outside reports: friendsScrollRestore.js and its test, MobileOverlayPrimitives.jsx, useModalFocus.js, and FeedSection.jsx. Backend and native implementation are unchanged. Android authored the correction; iMac authored no competing runtime/native fix.

## IR-FB1-04 and shared lifecycle review

The portal now resolves from a committed hidden anchor in its own shell, avoiding the outgoing global-query shell. Content waits for that host; focus ignores detached containers and rebinds on host identity changes. Inline fallback remains available outside a phone shell. The anchor is hidden and not a focus target.

Friends restoration belongs to a connected, measurable current list with sufficient scroll range and an accepted scrollTop assignment. Ref replacement cannot consume the saved target; observer/frame callbacks reject stale nodes. Completion is node-specific, and later pointer/touch/wheel/scroll-key intent cancels restoration. Profile opening captures a fresh target. Explicit dismissal cancels at its start, before exit; session reset cancels the target and observer/frame work. The captured session predicate supplies a second stale-session guard. Cleanup removes listeners and stale callbacks.

Independent WebKit results:

- **6/6 repeated Friends cases pass:** three unchanged settled-entry/real-route-Back cases restore120 and retain five-row height535; three bounded diagnostics restore the actual saved120/120/219 respectively. No detached scrollTop write was observed; returned focus is in the live sheet. Explicit-close/reload retirement passes. Earlier failing evidence stays intact in review195c68f0.
- **Zero-layout/later-scroll/dismissal probe passes:** actual route Back is held in a connected zero-height list, then restores120 when revealed. Focus and isolation bind to the live shell. User scroll310 survives resize; dismissal of another pending return retires its target, reopening starts at0, and reload stays closed. Modal locks are restored.
- **6/6 affected modal checks pass:** Search scroll isolation/cancellation/upward handle/focus; comments height and keyboard-offset proxy/reduced-motion cleanup; Reader nested comments Escape; Share X/scrim/downward handle focus; nested comments/Share Escape and repeated shared Back ownership through exit; Inbox visible-entry focus/isolation, interrupted exit, prior inert-state preservation, unmount cleanup and non-modal desktop behavior.
- **12/12 focused state tests pass**, including detached/hidden/short/rejected layouts, node replacement during assignment, user/dismissal cancellation and stale-session retirement.

The documented Friends harness adjustment is valid and does not weaken assertions. It waits for entry animation before the original measurement; the actual saved position, five-row viewport, Back restoration and explicit-close checks remain mandatory. Android's subsequent adaptation changes paths only. Both diffs and supplied evidence are archived here. The bounded diagnostic intentionally retains its entering-click movement:219 is accepted only when219 was the actual captured snapshot, never to excuse a reset to0.

## Additional session probe — explicit limitation

iMac added a browser fixture that calls the actual session-boundary reset while the actual returned Friends list is held at zero height. Its first execution failed a combined assertion, `clientHeight > 0 && scrollTop === 0`, after reveal. That first result did not capture which term failed. It is retained in `webkit-lifecycle.txt/json` and `friends-session.initial.cjs`; its cause is **not isolated and is not labelled a fixed product defect or a confirmed harness defect**.

One diagnostic execution and four instrumented repeats then passed. The recorded repeats invalidate the old120 snapshot, retain scroll0 after reveal/resize, and observe **no application scrollTop writes**, with connected list height382. Three further repeats without the scroll interception or its extra pre-Back evaluation pass the original desired assertion. Only diagnostic return/error detail changed; no runtime, target, wait or assertion requirement changed. These eight follow-ups support the scoped cancellation disposition alongside the controller tests and source guards, but do not erase the initial observation or establish failure-free behavior under every timing.

This is a residual review limitation, carried into the brief combined-device verification. The fixture holds old UI alive while changing the boundary; it is not proof of a real account switch or native document lifecycle. No live account/session was manipulated. Exact raw runs, probe versions, observation diff and compact observations are adjacent.

## Carried proof and delivery boundary

IR-FB1-01's action reconciliation is unchanged and its accepted proof carries. IR-FB1-02/03 remain accepted, with the affected shared lifecycle checks rerun above. Unaffected Search/comment submission, composition, draft/recovery and truthful clipboard proof carries from the earlier reviews. This run does not repeat the historical matrix.

Final B's accepted scoped implementation review carries:44 service checks,19 disposable PostgreSQL checks and the earlier14 Saved checks. This includes inspected native-comment transaction/idempotence/account/persona/permission behavior, not merely API compatibility. Its minimal PostgreSQL18.4 fixture versus production Supabase17.6, actual runtime/PostgREST/catalog verification and notification-parity limits remain explicit in the accepted separate backend review. No backend source changed in this client successor.

Android's exact-source build and Chromium evidence are inspected and carried, not represented as independently authored iMac proof. The four existing Feed lint errors remain. Independently executed here: desktop WebKit via Playwright1.58.2/webkit2248, Node22.23.3, isolated mocked traffic. Synthetic touch/pointer events, CSS keyboard viewport proxy and calls to the shared Back stack are not physical WKWebView gestures, software Return/IME, hardware keyboard, OS clipboard/share, safe-area or enlarged-text certification. Broader recorded accessibility/store obligations remain open.

Coordinator may relay this matching scoped disposition for immediate server assembly and the already-authorized additive RPC/API rollout. Owner authority was recorded at `aa51c95e08d0eb3082c2433fa096d15ddc6857fd`; no repeat approval is requested. Successful operator rollout/runtime verification and an exact combined R receipt remain prerequisites for device delivery. Server retains execution ownership; no migration, deployment or production environment change occurred here.

Both phones remain R7 R `6da463d5717148160dd05c243ae3f38c6b3d2b39`, C `b4ebb0e42bbcc9f11955b65dedf21989d805a4e6`. At the safe coordinated replacement point, preserve account28, signing/session and fresh legitimate drafts/pending state; historical three-draft counts are not that inspection. No intermediate client was installed, no phone was polled and no diagnostic was put on a device. Browser/server processes stopped. Website W/design, protected media/recovery proof and excluded logs remain untouched.

This separate run report and evidence are published on `ios/feed-batch1-review`, with matching copies in `/Users/josh/Downloads/roraDev/rora-main refinement/`. The adjacent publication receipt records the immutable review commit/tree and copied-file hashes.
