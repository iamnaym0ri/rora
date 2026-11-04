# Release 2.2.5 — W-23 Showcase full-screen exit

W-23 is implemented on source and verified in isolated browser fixtures for all three Showcase layouts. Physical Android/iPhone parity, independent review and owner acceptance remain pending. This is a client-work checkpoint, not the completed fix package.

Task `android-fix-continue`, execution `android-mw1csoru-7ddn8`, input #1884. Exact base: `5ad07210595f3da63042d0977419ff92272d7320`; source: the commit containing this report. The remote commit was fetched, all six input hashes matched, and the tracked tree was clean before work. The 12 existing untracked paths were preserved. Group updates #1880–#1883 were read together; they remain incomplete provider-GIF server checkpoints, with no new contract needed for W-23. No server source was merged and the provider-GIF source gate stays false.

Criteria: owner walkthrough W-23 dated 3 November 2026; shared keyboard behavior W-02 from the same walkthrough; WCAG 2.2 AA modal focus and dismissal checks. W-23 is source-implemented/fixture-verified, not installed-verified. PS-3.11 remains `in_progress` because the release package and physical validation remain open.

## Reproduction and correction

Before the change, the actual Home Rail, Promenade and Cabinet roots all mounted `.sw-fullview` inside `.sw-work`. The viewer was a fixed div, not in the browser's modal top layer. Its focus isolation acted on nearby work siblings, leaving outside page chrome interactive; the body was not scroll-locked. The close control measured 44 × 44 pixels. The zoom hook had no swipe-right dismissal. These are browser reproductions of the structural gaps, not a claim to have reproduced the owner's exact phone gesture.

`ShowcaseWorkView.jsx` now renders Full through a body portal as a native modal dialog. `showModal()` puts it above transformed/contained recipe roots and page chrome. The existing `useModalFocus` receives the actual outer layer, so it also holds the rest of the page inert and returns focus to the Full trigger. The existing body scroll lock and native dismissal stack are reused. There is one 48 × 48 X at the top right, with the originating Verse's safe top inset. Escape, X and native Back close only Full and return to the same work.

`useShowcaseFullZoom.js` adds dismissal to its existing pointer stream rather than installing a competing touch handler. A deliberate single-pointer right swipe at the fitted 1× view closes Full. Short, left, initially vertical, cancelled and multi-pointer gestures do not. Pinch zoom, double-tap zoom/reset and zoomed panning retain their behavior. A finger left after a pinch cannot become a new dismissal gesture. Motion preference handling is preserved.

`verse-showcase-phone.css` scopes the full viewer directly because its portal no longer sits below `.sw.sw-phone`. It fills the viewport, keeps the work's natural aspect ratio centred on black, and no longer needs ancestor z-index escalation for Full. Discussion sheets keep their existing styles and the shared W-02 keyboard implementation.

One additional confirmed bug was fixed while tracing the viewer: the shared `ShowcaseStageGate` reused a work view's local Full/discussion state when the active work identity changed. It now keys the work view by canonical work ID, retiring the old overlay on replacement. Removal of the image and route unmount also release the dialog, inert state, scroll lock and Back registration. Persistent submission/draft journals and all media authorization paths are unchanged.

## Verification

I/C — source and isolated fixtures:

- **49/49 focused Node tests passed** across Showcase zoom, operations, share and draft recovery; no skips or weakened tests. The new gesture predicate test covers right, left, vertical, short and cancelled gestures. Existing operation/recovery tests cover ambiguous outcomes and authority-sensitive replay boundaries.
- **Focused lint: 0 errors, 1 warning**, limited to the dev fixture's Fast Refresh export convention. Product files have no lint warnings.
- **26 browser cases passed.** Eighteen exercise the actual three layout roots: top-layer containment and high-priority chrome, single X, focus trap/return, Escape/native dismissal, swipe negatives, zoom/pan, work replacement and image removal. Five additional cases cover actual native discussion sheets in all three layouts, pinch/cancel/remaining-finger boundaries through Chromium touch events, and route-unmount cleanup. Three viewport cases cover 360 × 780, 430 × 932 and 844 × 390 with 200% root text size and reduced motion. No page errors were observed in the main and boundary suites.
- Full measured exactly 390 × 844 at that fixture viewport, with a 48 × 48 close button at top 32 using the supplied 24-pixel safe inset. The 800 × 600 generated image displayed at 390 × 292.5, preserving aspect ratio. A high-z-index outside control could not cover or receive interaction through Full. A screenshot of this benign shape fixture is included.
- The actual Showcase discussion sheet kept its **410-pixel height** as the synthetic visible viewport changed to 510 pixels. The composer bottom became 502 pixels and the underlying scroller's position/geometry stayed unchanged in all three layouts. This checks the existing shared W-02 implementation; no separate keyboard mechanism was added. Synthetic viewport and Chromium input checks do not certify a physical IME or phone gesture.
- **Guarded ordinary build: exit 0.** Command Panel isolation 17 clean files; operations 18/18; freeze 9813/9813. Private-data-plane guard: 94 text assets, 0 forbidden findings. Entry asset `index-BwdLNla4.js`. Unique fixture markers absent. The renderer shutdown diagnostic carried from #1884 did not recur in this build; its underlying source was not changed or declared fixed.
- All **357 legal bindings match**, `activationAllowed=false`, and the lockfile SHA-256 remains `2105a67b1c584477e8b25bf16dfb16fb092015c6ab4ee78d0340e17a37be631e`. All three Vercel deployment guards remain false. `git diff --check` passed. No exact-head CI claim.

Focused test command:

```powershell
node --test rora-frontend/tests/verse-b6-showcase-fullzoom.test.mjs rora-frontend/tests/verse-b6-showcase-operations.test.mjs rora-frontend/tests/verse-b6-showcase-share.test.mjs rora-frontend/tests/showcase-draft-recovery.test.mjs
```

Browser fixture: `rora-frontend/tests/fixtures/sweep225-showcase.html`. It mounts actual roots with a synthetic account boundary and mocked transport, uses only a generated circle/rectangle image, and forbids API mutations. Browser scripts, results, logs, input hashes and screenshot are in `evidence/release225-showcase/`. The named browser and this turn's Vite server on port 5192 were stopped; other sessions were not touched.

## Handoff and remaining work

MAIN UI TOUCHED: none. The shared behavior helpers are reused without modification; product edits are confined to Showcase.

SWEEP-SOCIAL delta: zero. No phone access, APK build, installation, live request, upload, social action, user email, migration or environment change. The historical A16 receipt remains unchanged: installed R2.2.4, account 30, six drafts, session/push preserved and lock released. A fresh preservation read is required before the next device step.

Skills used: Playwright, `C:/Users/Joshua/.codex/skills/playwright/SKILL.md`.

BOUND FILES FINAL: no for the whole package. This delta touches no bound source file; the cumulative request is current and no intermediate fold is requested. The incomplete server provider-GIF checkpoints do not enable the client route.

Next: coordinator delta review, W-20 chat jump-to-bottom/own-send navigation, then the remaining walkthrough and carried items, reviewed server incorporation and the complete fix client-source. Keep one iPhone parity on that completed source. W-18 call UI stays last. W-23 physical parity must check native X/Back/right swipe, zoom/pinch, route replacement and discussion keyboard behavior across the three layouts. The full Showcase create/edit/share/moderation matrix is not recertified by these targeted browser fixtures; unchanged source evidence carries.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-showcase.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-showcase/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
