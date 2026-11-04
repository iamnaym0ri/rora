# Release 2.2.5: W08 Main DM notification island

Source checkpoint for android-fix-continue / android-mw1hd2ie-hapqj. Base cdeac623628dac19c08515efee48a43e37d6860d (#1912); source is the commit containing this report. PS-UX-WEB-427 / W-08 proposed fixed-unverified. PS-3.11 remains in_progress.

## What changed

Main DM arrivals now show a compact black island with the sender's projected profile image/name and text, or a media/shared-content type. Tap uses the existing /main/messages?threadId= route; Close dismisses it. Controls meet 48px minimums, reduced motion disables entrance animation, text wraps at enlarged sizes, and the island does not take focus. Hover and keyboard focus pause expiry independently. An old expiry cannot dismiss a replacement.

The root mounts MainDmIsland inside AuthProvider/NativeAccountScope, with active-account and authenticated-route presentation gates. MessagesSection publishes its existing visible Main conversation through a layout effect, including loading; cleanup releases only its own claim. Look Into and closed phone threads do not claim Main visibility. The existing native push active-thread effect and conversation read/write handlers are unchanged.

The existing messages.unread signal is only a doorbell. The controller reads /rora/main/messages/threads plus /rora/main/settings, and checks /rora/main/settings/blocks/relation/:senderId before displaying. Reads have abort signals and 15s timeouts. Source tracing confirmed projected participantProfiles, filtered lastMessage, full viewerVisibility, restriction flags and notifications.directMessages. No new endpoint or server contract. The island itself only GETs; the existing destination owns any subsequent read marking.

Only unread incoming Main dm/group rows qualify. It never subscribes to Verse/Look Into threads, and never trusts notification-event text or shared-post snapshots. Restricted/blocked senders, private visibility, own/pending/failed/removed rows and unknown sender profiles are excluded. ProtectedImage keeps the existing approved media path. The profile avatar is distinct from any shared post image.

Startup, foreground return, resync and modal return establish a silent baseline. Newly observed preview IDs after that baseline are eligible once; bursts display only the newest candidate and never queue history. A 90s foreground fallback reread complements the existing doorbell. Hidden documents and modals suppress reads/display. No preview persists to disk; memory remembers at most 512 message IDs. Session reset, disabled routes and unmount abort outstanding reads and clear display. Later authority/read-state changes or edited content clear the old preview. Late responses cannot cross the account or active-conversation boundary.

## Verification

- I/C: 24/24 Node tests (17 island boundaries plus 7 existing message-arrival tests), no skipped or weakened assertions. Covers full visibility, types, initial/resumed history, active thread, mute, restrict/failure, old/future rows, latest-only burst, abort, account/stop/active changes, read coalescing, invalid snapshots, owner cleanup and old-expiry replacement.
- I/C: 13 Chromium scenarios on actual MainDmIsland and active-conversation store with mocked HTTP. Text/avatar/direct URL, focus preservation, active-thread/Back, Verse/Look/mute/restrict negatives, media/shared-post labels, keyboard pause/Close, expiry, modal isolation, late unmount, session reset, public-route return, 360px at 200% root text, 768px and 1440px/reduced motion. 0 page errors, 0 external requests, 0 fixture writes. Phone and enlarged screenshots inspected.
- I: focused ESLint 0 errors/0 warnings. Source diff preserves existing message handlers; only import and layout-effect visibility claim added to MessagesSection.
- I: check_go permitted fixture dev server and ordinary build. Ordinary npm run build passed CP17, operations18/18 and freeze9813/9813, then the intact legal guard stopped on exactly seven cumulative source hashes, 0 modules transformed. 350/357 bindings exact. main.jsx is the sole new bound-file edit; existing six mismatches carry. Cumulative legal-binding-request.json updated; no intermediate fold requested. BOUND FILES FINAL:no; activationAllowed=false.

The first browser run exposed a fixture-time expiry overlap while replacing a notice. The final controller scopes expiry to the notice, a regression test proves it, and the corrected chronological fixture check passes. This is correction within the new implementation, not a claim of an inherited product defect.

## Limits and next work

Source/fixture proof only. The browser destination is a route stub; it does not certify full MessagesSection mount, physical touch, hardware Back, safe-area interaction or screen-reader output. The realtime subscription wiring is source-traced; the browser scenarios exercise the fallback read. No phone, APK/AAB, install, release artifact, exact-head CI, independent review or owner acceptance is claimed. Final physical parity must include arrival while reading a different DM, suppression inside the target, tap-to-open, Back, modal/keyboard interaction and enlarged text on both phones.

W07 cold recipe metadata remains requested in entry-loading-contract-request.json; PS425 stays open and PS426 fixed-unverified carries. Server #1910 499aa21f18d4b916d74835b251f91a79a5eca7c7 supplies W04 counts (walkthrough.4), context only here: no W08 dependency and not consumed or merged. Next coherent chunk is W04 client count integration after fetching/verifying that exact source. Remaining walkthrough work continues; W18 call UI stays last, after final fix client-source. Final source needs the cumulative legal fold and guarded build. Provider GIF gate remains false.

## Controls and handoff

Eight #1912 artifact hashes verified against exact remotely fetched base. One inbox read covered combined1908-1911 through1913 (own receipt/start included); no subsequent board polling. No new required contract or production action. Three Vercel branch guards false; package lock unchanged; activationAllowed=false. Shared legal bindings, backend, iOS, production environments and user email untouched. Own sweep225-island browser and Vite5198 closed; 16 pre-existing untracked paths preserved. Only current-turn CLI logs moved into output.

MAIN UI TOUCHED: approved W08 Main DM notification island, root mounting and visible-conversation seam.
SWEEP-SOCIAL ledger delta:0, no live account actions or reversal owed.
Skills used: Playwright, C:/Users/Joshua/.codex/skills/playwright/SKILL.md.
CONTEXT FILE: docs/reports/platform-sweep-2026-10/android/context.md @ containing source commit.

C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/release225-island.md
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/evidence/release225-island/
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/legal-binding-request.json
C:/rw/main-b4/docs/reports/platform-sweep-2026-10/android/context.md
