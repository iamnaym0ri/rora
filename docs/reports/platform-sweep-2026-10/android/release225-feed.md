# Release 2.2.5 — Main feed refresh and DM Back

W-01, W-03 and W-12 are implemented on source and verified in isolated fixtures. Main Feed keeps its existing scroll owner with a hidden scrollbar and now reuses Profile's pull-to-refresh gesture. Main DM and Look Into headers show a plain Back chevron with a 48-pixel target. Physical phone parity and independent review remain pending. The ordinary build is stopped by one expected legal source-binding mismatch; this is a client-work checkpoint, not a buildable client-source candidate.

Task `android-fix-continue`, execution `android-mw1dxtrw-tdq2h`; input #1892, base `87853222a0f9e8c191b7b56ee385b8592247c46e`. Source is the commit containing this report. Context and directives were read first, the exact base was fetched from the remote and all eight input artifact hashes matched. The prior W-20 handoff was already delivered. The tracked tree was clean; all 15 pre-existing untracked paths are preserved.

Criteria: owner's walkthrough W-01/W-03/W-12, dated 3 November 2026; existing account/read boundaries and 48-pixel control convention. Proposed state: source-implemented and fixture-verified. PS-3.11 remains `in_progress`, with the complete release, binding fold, independent review and physical proof outstanding.

## Changes and evidence

W-01: the existing `.main-packet-list` owns scrolling on phone and desktop. Its scrollbar is hidden in both standard and WebKit styling; overflow remains enabled. No body or second scroll owner was added. The rendered phone fixture measured 734 pixels of viewport and 2015 pixels of content and remained scrollable.

W-03: `FeedSection.jsx` now attaches the existing `useProfilePullRefresh` to that same list. The scroller stays mounted for loading, empty and populated states, so an empty feed can refresh too. The content follows the finger, holds at 52 pixels while the read is pending, and settles after its response using the Profile gesture's existing timing and reduced-motion rules. The spinner is tied to the actual read promise, with the inherited minimum display period, not a fixed request timeout. A long pending response retains both spinner and old cards.

Refresh invokes the existing first-page feed read. Its request/response shape, owner generation, read sequence, packet-action reconciliation and pagination cursor rules remain intact. The local `throwOnError` option exposes failure to the gesture without changing existing callers. A network failure leaves existing cards and an in-place retry instruction; a definitive 403 still removes protected cards and overlays through the existing denial handler. Pull retries are explicit and read-only. No send or mutation path was added.

The shared hook adds a default-compatible `canStart` condition. Feed excludes pulls while another feed read or relevant modal is active without tearing down the current refresh's gesture lifecycle. Short, horizontal, upward, cancelled, multi-touch, control-target and scrolled-list gestures do not trigger refresh. Existing Profile callers retain their default behavior.

Two old-scope lifecycle faults were reproduced against the exact base hook: unmounting after release but before its microtask still dispatched the queued refresh, and settling after unmount could schedule a new old-scope timer. The hook now captures the callback for that scope, checks disposal before dispatch and refuses to schedule disposed timers. Focused regression tests fail on the base and pass on the change. This is a confirmed W-03 reuse fix, not a claim of an observed phone failure.

W-12: Main DMs and Look Into use the same `main-messages-mobile-back` button. A scoped CSS rule removes its circular border/background and increases its target from 40 to 48 pixels. The existing chevron, accessible label and `closePhoneThread` handler are unchanged. The unrelated details button retains its style. Browser checks cover both header variants' rendered CSS and one callback invocation; they do not certify the full MessagesSection navigation flow.

## Verification

I/C — source and isolated fixtures:

- **42/42 focused Node tests passed**, zero failures/skips: seven pull-refresh lifecycle/gesture tests, existing Friends Corner restoration, packet-action reconciliation and Look Into return-validation checks. Both lifecycle regression cases fail against base `87853222a` and pass on the current source. No tests were weakened.
- **Focused lint: 0 errors, 2 warnings**, both dev-fixture Fast Refresh export warnings. Product files have no lint warnings.
- **13 Chromium scenarios passed**, zero page errors. The main suite mounts the actual FeedSection with a synthetic Main/Auth context and mocked reads. It covers pending spinner duration, cached cards, duplicate-pull suppression, refresh success, gesture exclusions, network failure/retry, 403 removal, empty history, response after unmount, desktop scrollbar/no pull, both DM header styles and the shared Profile hook.
- Boundary cases cover 360/430-pixel widths at 200% root text size with reduced motion, and pagination followed by first-page refresh. Append uses the existing `before` cursor; pull omits it. The reduced-motion content transition measured 0.001 seconds; the document stayed at scrollTop 0. DM Back measured 48 × 48, border 0, radius 0 and transparent background.
- The synthetic fixture denies all API writes and browser requests outside localhost. Read responses are local fixtures; the existing Verse-engagement read is denied by the fixture's default read refusal, not sent externally. No live account/content was used. The dark-theme screenshot was inspected. Profile is a shared-hook harness and DM Back is a CSS wrapper; these are not full Profile/Messages app certifications. Touch events are synthetic, with physical Android/iPhone gestures still pending.
- **Ordinary build attempted after relay `check_go`, exit 1.** Prebuild passes: Command Panel isolation 17, operations 18/18 and freeze 9813/9813. The intact coordinated legal guard then refuses exactly `source_mismatch:rora-frontend/src/main/sections/FeedSection.jsx` before module transformation. No new ordinary artifact or bundle-absence proof is claimed.
- **356/357 legal bindings match.** The cumulative `legal-binding-request.json` records FeedSection's required SHA-256 `a41e52ffbc37518c2b0adca33702475fc2721970ddf40a19ed952317ec12617b`; server-owned `shared/legal/release.json` is unchanged. Per cadence, carry this to the final client-source fold; no intermediate fold request. `activationAllowed=false`.
- Lockfile SHA-256 remains `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`. All three Vercel deployment guards remain false. Diff whitespace checks pass. No exact-head CI claim.

Commands:

```powershell
node --test rora-frontend/tests/pull-refresh.test.mjs rora-frontend/src/main/feed/friendsScrollRestore.test.mjs rora-frontend/src/main/feed/packetReconciliation.test.mjs rora-frontend/src/main/contracts/lookIntoReturnRefresh.test.mjs
# from rora-frontend:
node node_modules/eslint/bin/eslint.js src/main/sections/FeedSection.jsx src/main/mobile/useProfilePullRefresh.js tests/fixtures/sweep225-feed.jsx tests/pull-refresh.test.mjs
npm run build
```

The fixture lives at `rora-frontend/tests/fixtures/sweep225-feed.html`; it uses synthetic account 900001, text-only synthetic packets and deferred read promises. Evidence scripts/results, input hashes, baseline failures, logs and screenshot are in `evidence/release225-feed/`. The own browser `sweep225-feed` and Vite port 5194 were stopped. Existing sessions were not touched.

## Handoff and remaining work

MAIN UI TOUCHED: approved W-01/W-03 Feed scrollbar, pull gesture/spinner/error and W-12 plain DM/Look Into Back. The shared Profile hook's disposal fix preserves its gesture styling and default behavior.

SWEEP-SOCIAL delta: zero. No phone access, APK build/install, live request, social action, upload, email, migration or production/environment change. No reversal owed. Historical A16 installed R2.2.4/account 30 preservation remains unchanged; require a fresh read before future device work.

Skills used: Playwright, `C:/Users/Joshua/.codex/skills/playwright/SKILL.md`.

Grouped updates were read once through #1893. Server #1890 at `0fab51d259588406b52d12af10b7585466f6ff63` carries partial GIF worker changes, no new response/receipt contract needed by this chunk. No server merge. The provider-GIF source gate stays false pending reviewed incorporation. Earlier W-17 rejection catch was already delivered; no new coordinator review correction arrived.

BOUND FILES FINAL: no for the package. Exactly one current bound-file delta is carried, as above. Do not bypass the guard or request an intermediate fold. Remaining work: coordinator review; physical refresh/scroll/Back parity on the completed fix source; W-06 approved shared/native link handling and remaining walkthrough/carried items, reviewed server incorporation and final buildable client-source. Keep one iPhone parity on that completed source. W-18 call UI remains last. No installed or owner-accepted claim.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-feed.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-feed/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
