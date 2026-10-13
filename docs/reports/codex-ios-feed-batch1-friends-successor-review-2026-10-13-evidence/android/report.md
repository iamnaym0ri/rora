# Feed Batch 1 — Friends restoration correction

2026-10-13. Android/shared-client owner. Branch `android/feed-repair-batch1`, worktree `C:/rw/feed1`. One complete successor to C `6f92e43e3b5f703d8e726baa83a579eb84454ae2`; exact successor C, frontend and repository trees are in `../publication.md` and `source.json` in the following documentation receipt. This is proposed source, not a combined R or installation.

Consumed review `195c68f0a1dbecc545cbfe2a23f94eb04e3aa20a` on `ios/feed-batch1-review`: `docs/reports/codex-ios-feed-batch1-corrected-review-2026-10-13.md`, supplied settled journey, bounded diagnostic and detached-node observations. That review independently passes IR-FB1-01/02/03; those corrections and the rest of Batch 1 remain included. It contains evidence, not native implementation to merge.

## Finding and correction

**IR-FB1-04: fixed in proposed source; exact-source iMac recheck pending.** The old portal helper queried the global phone shell during render. During route Back that could find the outgoing shell which React detached in the ensuing commit. Feed's layout effect then assigned the saved position to its detached list and unconditionally consumed a component-wide restore flag. Focus/isolation could bind to that same retired sheet. This was a product race, not merely a moving-entry test fixture.

Shared overlays now resolve their host from a hidden anchor in their own committed tree. Content waits for that resolution, so a fresh return cannot portal into the outgoing shell. A guarded layout effect checks each commit, including viewport/host changes without new overlay props; the identity check bounds state updates. Outside a phone shell the existing inline fallback is retained. The focus hook rejects disconnected containers and rebinds when the portal host changes.

Friends keeps its saved target until the current connected list has nonzero width/height, enough scroll range and an observed `scrollTop` matching the target. Completion belongs to the actual list node; a ref/portal replacement can still receive the pending target. Feed observes the list as well as its rows, so a zero/short layout becoming measurable triggers restoration. Stale callbacks check both the wrapper and current list. One post-commit frame and ResizeObserver notifications handle layout, without a timer delay or polling loop.

Once applied, later measurements on the same list do not reassign scroll. Pointer/touch/wheel/scroll-key intent cancels restoration, including across a later ref change. Explicit sheet dismissal retires the target and route snapshots at dismissal start, before the exit timer. Session reset cancels the controller, frame and observer; the existing snapshot session predicate also rejects stale ownership. Unmount/ref cleanup disconnects observers, removes listeners and invalidates stale callbacks. Opening a profile rearms the controller from the position captured at that action.

## Changed files against reviewed C

| File | Change |
| --- | --- |
| `rora-frontend/src/main/mobile/MobileOverlayPrimitives.jsx` | Committed-host resolution for sheet/drawer/layer; wait before content/focus mount; optional immediate `onDismissStart` while retaining existing delayed `onClose` and Back ownership through exit. |
| `rora-frontend/src/main/mobile/useModalFocus.js` | Connected-container guard and portal-host effect dependency. Existing top-layer Escape/Tab and cleanup retained. |
| `rora-frontend/src/main/sections/FeedSection.jsx` | Current-node restore lifecycle; list/row observation; cancellation for user intent, dismiss and session; rearm when opening a profile. |
| `rora-frontend/src/main/feed/friendsScrollRestore.js` | Small node-aware restoration controller. |
| `rora-frontend/src/main/feed/friendsScrollRestore.test.mjs` | Five regressions for detached, hidden/short/rejecting layouts, replacement, no later overwrite, cancellation and session invalidation. |
| `shared/legal/release.json` | Refresh only FeedSection's source hash. No legal text, policy or activation change. |
| `docs/reports/feed-batch1/` | Evidence, replay instructions, current ledger/handoff/publication and historical correction pointers. |

No CSS, backend, API signature, dependency, native project, signing or deployment change. No concurrent iMac shared-file edits were taken over.

## Focused verification

| Check | Result and evidence |
| --- | --- |
| Supplied settled + bounded cases before repair, three runs each | Settled 3/3 passed locally; bounded 3/3 failed. In every bounded failure the saved/clicked 221 was assigned to a disconnected zero-layout node, read back as 0, and the live list returned at 0. `before.txt`, `before.json`, `before-detached-observations.json`. iMac's separately observed 219/settled failure remains valid. |
| Same exact supplied cases after repair, three runs each | 6/6 passed. Settled target 120 retained; diagnostic target at click 221 restored to connected live list with height 539/scroll height 1098. No detached restoration writes; focus inside live sheet. `after.txt`, `after.json`, `after-observations.json`. |
| Actual route Back with connected zero-height list, then revealed layout | Target 120 remains pending and restores on real layout availability. Live sheet is connected under the current shell; focus inside; Feed inert. `friends-live.cjs`, `friends-live.txt`. |
| Later user scrolling and layout change | Wheel intent then scroll 310 and width change preserves 310; no restoration fight. Same CLI probe. |
| Dismiss while return layout remains zero, then reopen/reload | Target retired immediately; reopen starts at 0; reload does not reopen sheet. Focus/body isolation released after exit. Same CLI probe. |
| Affected modal consumers | Supplied Search gesture/focus, comments keyboard/reduced-motion cleanup, Reader nested Escape, Share X/scrim/handle, nested Escape/Back and Inbox exit/interruption/unmount: 6/6 passed. `adjacent.txt`, `adjacent.json`. |
| Focused state tests | 12/12 passed: five new restore regressions plus existing gesture, route-snapshot session scope, resource identity, recovery/IME/thread merge tests. `focused-tests.txt`. |
| Required frontend build | `npm --prefix rora-frontend run build` passes prebuild, Vite and postbuild: 18/18 contract checks, 9526/9526 existing freeze checks, 69 text assets / zero forbidden bundle findings. `build.txt`. This is the required build gate, not a restarted historical audit. |
| Targeted ESLint | Four pre-existing unused declarations in FeedSection only; zero warnings/new findings. Committed-host effect intentionally checks every commit, with a documented narrowly scoped dependency-rule suppression and equality guard. `touched-eslint.txt`. |
| Whitespace/source | `git diff --check`; refreshed FeedSection binding. Executable source was unchanged between successful browser checks and build (one explanatory lint comment added). |

All browser work used isolated Chromium 390×844 touch-capable contexts with mocked accounts/API, blocked unmatched API/external traffic, blocked WebSockets and empty Vite environment. No real account actions. The supplied test names containing “WebKit replay” are retained verbatim, but **these local executions are Chromium**. `supplied-harness-paths.diff` changes only local import/probe paths; the settled case's existing entry-animation wait and every assertion are unchanged. No added wait masks restoration. The new zero-height probe deliberately withholds layout, then requires restoration when it is available. Replay steps are in `replay.md`.

## Preserved evidence, contract and remaining work

IR-FB1-01/02/03 independently pass in review `195c68f0...`; the action-generation helper, reconciliation handlers, Reader dismissal logic, Share implementation and Inbox implementation are unchanged by this delta. Search, IME, acknowledged comment identity, clipboard and no-blind-toggle outcomes are retained from the prior reviews. Adjacent modal checks above cover the shared primitive/focus change without restarting unrelated cases.

Final server B remains `ad5159af8b7157ff8a38319a364ca6b833403191` (backend tree `c465ff15d117db7ffdea2b479044f6c2019c3a27`). The prior final-contract reconciliation and Main Saved removal correction remain applicable because this successor changes no API/action code. iMac's 44 service / 19 disposable SQL results are carried evidence from its exact review, not tests rerun here. This client branch does not merge, apply or deploy that backend. Required operator-owned API/database rollout is still pending.

Audit correction: the prior Friends entry-animation explanation did not close this separate detached-host race. Earlier reports/evidence remain historical; this report and the current ledger supersede their Friends assurance. No native finger, VoiceOver/TalkBack, device Back/keyboard, WebKit-on-successor or cross-client production proof is claimed. Broader accessibility, missing fixtures and store obligations remain recorded.

Next: coordinator relays this exact complete successor to iMac for delta recheck, retaining unaffected passes; then server assembles the reviewed combined candidate and records rollout. Both phones remain R7 (Android pr-18/account30, iPhone/account28). No phone poll/build/install, data clear, migration or production environment/deployment action occurred. Fresh replacement-boundary account/session/draft/pending inspection is still required at a coordinated safe stop before any later installation. Website W `deddcfb937bbd2327cf7d319259a76a187b6f057` and its Aesthetic presentation must remain preserved during assembly. Owner retry: none now.
